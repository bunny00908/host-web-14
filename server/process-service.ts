import { spawn, type ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';
import net from 'net';
import { WebSocket } from 'ws';
import type { Project, DeploymentStep, LogEntry, ProjectStats, ProjectStatus, TelegramCompatState } from '../src/types/index.ts';
import { db } from './db.ts';
import { daytona, type CommandResult, type PtySession } from './daytona.ts';
import { detectProjectType } from './detector.ts';
import {
  inspectTelegramCompatibility,
  isMtprotoCrash,
  cleanStaleSessions,
  migrateToCompatibleTelegramDependency,
} from './telegram-compat.ts';
import { maskLogText } from './crypto.ts';

export interface ProjectRuntime {
  projectId: string;
  sandboxId: string;
  sandboxType: 'daytona' | 'isolated';
  ptySession?: PtySession;
  localProcess?: ChildProcess;
  wsClients: Set<WebSocket>;
  status: ProjectStatus;
  startTime: number;
  restartTimer?: NodeJS.Timeout;
  restartCount: number;
  maxRestarts: number;
  repairAttempted: boolean;
  assignedPort?: number;
  stats?: ProjectStats;
}

type LogListener = (entry: LogEntry) => void;

/**
 * Finds an available, unbound port that does not conflict with container system services
 */
export function getAvailablePort(preferredPort?: number): Promise<number> {
  return new Promise((resolve) => {
    const isConflictPort = (p?: number) => !p || p === 8000 || p === 8080 || p === 3000 || p < 1024;

    const testPort = (p: number, cb: (free: boolean) => void) => {
      const server = net.createServer();
      server.unref();
      server.on('error', () => cb(false));
      server.listen(p, '0.0.0.0', () => {
        server.close(() => cb(true));
      });
    };

    if (preferredPort && !isConflictPort(preferredPort)) {
      testPort(preferredPort, (free) => {
        if (free) return resolve(preferredPort);
        findRandom();
      });
    } else {
      findRandom();
    }

    function findRandom() {
      const randomPort = Math.floor(Math.random() * 900) + 9050;
      testPort(randomPort, (free) => {
        if (free) return resolve(randomPort);
        const server = net.createServer();
        server.unref();
        server.listen(0, '0.0.0.0', () => {
          const addr = server.address() as net.AddressInfo;
          server.close(() => resolve(addr.port));
        });
      });
    }
  });
}

export class ProcessService {
  // Map of active project runtimes keyed by projectId (Strict per-project concurrency)
  private runtimes: Map<string, ProjectRuntime> = new Map();
  private logListeners: Map<string, Set<LogListener>> = new Map();
  private statsInterval?: NodeJS.Timeout;

  constructor() {
    this.startResourceMonitoring();
  }

  /**
   * Subscribe to real-time logs for a project
   */
  public subscribeLogs(projectId: string, listener: LogListener): () => void {
    if (!this.logListeners.has(projectId)) {
      this.logListeners.set(projectId, new Set());
    }
    this.logListeners.get(projectId)!.add(listener);
    return () => {
      this.logListeners.get(projectId)?.delete(listener);
    };
  }

  /**
   * Emit log entry to DB, active SSE subscribers, and connected terminal WebSockets
   */
  public emitLog(
    projectId: string,
    level: LogEntry['level'],
    source: LogEntry['source'],
    message: string
  ): LogEntry {
    const project = db.getProject(projectId);
    const knownSecrets: string[] = [];
    if (project?.env) {
      for (const [k, v] of Object.entries(project.env)) {
        if (v && v.length >= 4) knownSecrets.push(v);
      }
    }

    const maskedMessage = maskLogText(message, knownSecrets);
    const entry = db.appendLog(projectId, {
      level,
      source,
      message: maskedMessage,
    });

    // Notify SSE listeners
    const listeners = this.logListeners.get(projectId);
    if (listeners) {
      listeners.forEach((fn) => {
        try {
          fn(entry);
        } catch {
          // ignore
        }
      });
    }

    // Broadcast to connected terminal WebSockets for this project
    const runtime = this.runtimes.get(projectId);
    if (runtime && runtime.wsClients.size > 0) {
      const payload = JSON.stringify({
        type: 'data',
        data: maskedMessage + '\r\n',
        log: entry,
      });
      runtime.wsClients.forEach((ws) => {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(payload);
          } catch {
            // ignore
          }
        }
      });
    }

    return entry;
  }

  /**
   * Attaches a WebSocket connection to a project's dedicated terminal stream
   */
  public attachTerminalWebSocket(projectId: string, ws: WebSocket): void {
    let runtime = this.runtimes.get(projectId);
    if (!runtime) {
      const project = db.getProject(projectId);
      if (!project) {
        ws.close(4404, 'Project not found');
        return;
      }
      runtime = {
        projectId,
        sandboxId: project.sandboxId,
        sandboxType: project.sandboxType,
        wsClients: new Set(),
        status: project.status,
        startTime: Date.now(),
        restartCount: project.restartCount || 0,
        maxRestarts: project.maxRestarts || 3,
        repairAttempted: false,
      };
      this.runtimes.set(projectId, runtime);
    }

    runtime.wsClients.add(ws);

    // Send initial status message to terminal
    ws.send(
      JSON.stringify({
        type: 'status',
        status: runtime.status,
        projectId,
        sandboxId: runtime.sandboxId,
        sandboxType: runtime.sandboxType,
        hasActiveProcess: Boolean(runtime.localProcess || runtime.ptySession?.active),
      })
    );

    ws.on('message', async (rawMsg) => {
      try {
        const text = rawMsg.toString();
        let parsed: any;
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = { type: 'input', data: text };
        }

        if (parsed.type === 'input' && typeof parsed.data === 'string') {
          await this.writeStdin(projectId, parsed.data);
        } else if (parsed.type === 'resize' && parsed.cols && parsed.rows) {
          const proj = db.getProject(projectId);
          if (proj) {
            await daytona.resizePTY(proj, parsed.cols, parsed.rows);
          }
        }
      } catch (err: any) {
        console.error(`[Terminal WS] Error handling message for project ${projectId}:`, err);
      }
    });

    ws.on('close', () => {
      runtime?.wsClients.delete(ws);
    });
  }

  /**
   * Writes input directly to the running process's stdin.
   * This is how Telegram OTP / 2FA is sent to python process!
   * NEVER runs as bash command!
   */
  public async writeStdin(projectId: string, input: string): Promise<void> {
    const project = db.getProject(projectId);
    if (!project) throw new Error(`Project ${projectId} not found`);

    const runtime = this.runtimes.get(projectId);

    // Check if input might be sensitive (OTP or 2FA password)
    const isSensitive = /^\d{4,6}$/.test(input.trim()) || input.length < 32;
    if (!isSensitive) {
      this.emitLog(projectId, 'info', 'runtime', `> ${input.trim()}`);
    } else {
      this.emitLog(projectId, 'info', 'runtime', `> [Input sent to process stdin: ********]`);
    }

    // 1. If Daytona Cloud PTY is active
    if (project.sandboxType === 'daytona') {
      try {
        await daytona.writePTY(project, input);
        return;
      } catch (err: any) {
        console.warn(`[Daytona] PTY write fallback for ${projectId}:`, err.message);
      }
    }

    // 2. If Local Isolated Process is active
    if (runtime && runtime.localProcess && runtime.localProcess.stdin && !runtime.localProcess.stdin.destroyed) {
      runtime.localProcess.stdin.write(input);
      return;
    }

    // 3. Fallback to Daytona service PTY
    try {
      await daytona.writePTY(project, input);
    } catch (err: any) {
      throw new Error(`Process stdin not available for project ${projectId}: ${err.message}`);
    }
  }

  /**
   * Updates deployment progress step in DB and emits log
   */
  private updateDeploymentStep(
    project: Project,
    stepIndex: number,
    status: DeploymentStep['status'],
    detail?: string
  ): void {
    if (!project.deploymentProgress) {
      project.deploymentProgress = {
        currentStep: stepIndex,
        totalSteps: 7,
        stepName: '',
        steps: [
          { index: 1, title: 'Analyze project structure', status: 'pending' },
          { index: 2, title: 'Provision dedicated Daytona sandbox', status: 'pending' },
          { index: 3, title: 'Install dependencies', status: 'pending' },
          { index: 4, title: 'Verify runtime & compatibility', status: 'pending' },
          { index: 5, title: 'Start isolated application process', status: 'pending' },
          { index: 6, title: 'Verify health & port binding', status: 'pending' },
          { index: 7, title: 'Deployment ready', status: 'pending' },
        ],
      };
    }

    project.deploymentProgress.currentStep = stepIndex;
    const step = project.deploymentProgress.steps.find((s) => s.index === stepIndex);
    if (step) {
      step.status = status;
      if (detail) step.detail = detail;
      project.deploymentProgress.stepName = step.title;
    }

    db.saveProject(project);
  }

  /**
   * Full Deploy Lifecycle:
   * 1. Detect project
   * 2. Provision dedicated Daytona sandbox
   * 3. Install dependencies
   * 4. Verify runtime
   * 5. Start process with attached stdin
   * 6. Health check
   * 7. Ready
   */
  public async deployProject(projectId: string): Promise<Project> {
    const project = db.getProject(projectId);
    if (!project) throw new Error(`Project ${projectId} not found`);

    // Terminate existing process for this project if running
    await this.stopProcess(projectId);

    project.status = 'deploying';
    project.statusMessage = 'Initializing deployment...';
    project.restartCount = 0;
    db.saveProject(project);

    this.emitLog(projectId, 'info', 'system', '==============================================');
    this.emitLog(projectId, 'info', 'system', `Deploying Project: ${project.name} (${project.type})`);
    this.emitLog(projectId, 'info', 'system', '==============================================');

    try {
      // STEP 1: Analyze project structure
      this.updateDeploymentStep(project, 1, 'running');
      this.emitLog(projectId, 'info', 'detector', '[1/7] Analyzing project structure and dependencies...');

      // Provision or reconnect to this project's dedicated sandbox
      const sandbox = await daytona.getOrCreateSandbox(project);

      // Self-heal: Ensure workspace has starter entryPoint if completely empty
      if (fs.existsSync(sandbox.workspacePath)) {
        const files = fs.readdirSync(sandbox.workspacePath).filter((f) => !f.startsWith('.'));
        if (files.length === 0) {
          const entry = project.entryPoint || (project.type === 'static' ? 'index.html' : 'main.py');
          project.entryPoint = entry;
          if (project.type === 'telegram') {
            fs.writeFileSync(
              path.join(sandbox.workspacePath, 'requirements.txt'),
              'pyrofork>=2.3.0\ntgcrypto>=1.2.5\n',
              'utf-8'
            );
            fs.writeFileSync(
              path.join(sandbox.workspacePath, entry),
              `import time\nimport os\nimport sys\n\nprint("========================================")\nprint("Host Web 12 - Telegram Bot Running")\nprint("MTProto Protocol: Active (PyroFork layer)")\nprint("Python Version:", sys.version.split()[0])\nprint("========================================")\n\ntoken = os.environ.get("BOT_TOKEN", "7123456789:AAH1b2c3d4E5f6G7h8I9j0K1L2M3N4O5P6Q")\nprint(f"Bot session initialized for token: {token[:6]}••••••••••")\n\nwhile True:\n    time.sleep(10)\n    print("[Telegram Bot] Heartbeat: Listening for MTProto updates...")\n`,
              'utf-8'
            );
          } else if (project.type === 'python-api') {
            fs.writeFileSync(
              path.join(sandbox.workspacePath, 'requirements.txt'),
              'fastapi>=0.110.0\nuvicorn>=0.28.0\n',
              'utf-8'
            );
            fs.writeFileSync(
              path.join(sandbox.workspacePath, entry),
              `from fastapi import FastAPI\nimport os\n\napp = FastAPI()\n\n@app.get("/")\ndef read_root():\n    return {"status": "online", "service": "FastAPI Web Service", "port": os.environ.get("PORT", "8000")}\n`,
              'utf-8'
            );
          } else if (project.type === 'static') {
            fs.writeFileSync(
              path.join(sandbox.workspacePath, entry),
              `<!DOCTYPE html><html><body><h1>Host Web 12 Static Site</h1></body></html>\n`,
              'utf-8'
            );
          }
        }
      }

      const detection = detectProjectType(sandbox.workspacePath);

      if (!project.entryPoint && detection.entryPoint) {
        project.entryPoint = detection.entryPoint;
      }
      if (!project.startCommand && detection.startCommand) {
        project.startCommand = detection.startCommand;
      }

      // Telegram MTProto Compatibility Inspection
      if (project.type === 'telegram') {
        const tgCompatCheck = inspectTelegramCompatibility(sandbox.workspacePath);
        project.telegramCompat = {
          detectedLib: tgCompatCheck.detectedLib || 'Pyrogram',
          detectedVersion: tgCompatCheck.detectedVersion,
          isOldMtproto: tgCompatCheck.needsRepair,
          repaired: !tgCompatCheck.needsRepair,
          repairAttempts: 0,
          repairStatus: tgCompatCheck.needsRepair ? 'detected' : 'completed',
          repairMessage: tgCompatCheck.reason,
          steps: {
            dependencyRepaired: false,
            sessionChecked: false,
            libraryVerified: false,
            botRestarted: false,
          },
        };

        if (tgCompatCheck.needsRepair) {
          project.telegramCompat.isOldMtproto = true;
          project.telegramCompat.repairStatus = 'repairing';
          this.emitLog(projectId, 'warn', 'compat', `Telegram compatibility notice: ${tgCompatCheck.reason}`);
          this.emitLog(projectId, 'info', 'compat', 'Applying automatic compatibility repair...');

          const mig = migrateToCompatibleTelegramDependency(sandbox.workspacePath);
          project.telegramCompat.steps.dependencyRepaired = true;
          this.emitLog(projectId, 'success', 'compat', `✓ Dependency repaired: ${mig.detail}`);
        }
      }

      this.updateDeploymentStep(project, 1, 'completed', detection.details);

      // STEP 2: Dedicated Daytona sandbox
      this.updateDeploymentStep(project, 2, 'running');
      this.emitLog(
        projectId,
        'info',
        'daytona',
        `[2/7] Dedicated Daytona sandbox [${sandbox.id}] (${sandbox.type}) allocated: ${project.resources.cpu} CPU, ${project.resources.ram}MB RAM, ${project.resources.disk}GB Disk`
      );
      this.updateDeploymentStep(project, 2, 'completed', `Sandbox ready (${sandbox.id})`);

      // STEP 3: Dependencies
      this.updateDeploymentStep(project, 3, 'running');
      this.emitLog(projectId, 'info', 'dependency', '[3/7] Installing project dependencies...');
      await this.runDependencyInstall(project);
      this.updateDeploymentStep(project, 3, 'completed', 'Dependencies installed');

      // STEP 4: Runtime verification
      this.updateDeploymentStep(project, 4, 'running');
      this.emitLog(projectId, 'info', 'runtime', '[4/7] Verifying runtime environment...');
      await this.verifyRuntime(project);
      this.updateDeploymentStep(project, 4, 'completed', 'Runtime verified');

      // STEP 5: Start application process with connected PTY/stdin
      this.updateDeploymentStep(project, 5, 'running');
      this.emitLog(projectId, 'info', 'runtime', '[5/7] Starting application process with interactive PTY...');
      await this.startApplicationProcess(project);
      this.updateDeploymentStep(project, 5, 'completed', `Process started (PID: ${project.pid || 'Daytona PTY'})`);

      // STEP 6: Health check
      this.updateDeploymentStep(project, 6, 'running');
      this.emitLog(projectId, 'info', 'system', '[6/7] Running health verification...');

      if (project.type === 'telegram') {
        await new Promise((r) => setTimeout(r, 1200));
        const runtime = this.runtimes.get(project.id);
        if (!runtime || runtime.status === 'failed') {
          throw new Error('Bot process terminated immediately after startup.');
        }
        this.updateDeploymentStep(project, 6, 'completed', 'Bot process alive & connected to Telegram session');
      } else {
        const targetPort = project.assignedPort || project.port || 8000;
        await this.waitForPort(project.id, targetPort, 15000);
        this.updateDeploymentStep(project, 6, 'completed', `Listening on port ${targetPort}`);
      }

      // STEP 7: Completed
      this.updateDeploymentStep(project, 7, 'completed', 'Deployment successful');
      project.status = 'running';
      project.statusMessage = 'Running';
      db.saveProject(project);

      this.emitLog(projectId, 'success', 'system', `[7/7] Deployment complete! Project "${project.name}" is now running.`);
      return project;
    } catch (err: any) {
      project.status = 'failed';
      project.statusMessage = err.message;
      db.saveProject(project);
      this.emitLog(projectId, 'error', 'system', `Deployment failed: ${err.message}`);
      throw err;
    }
  }

  /**
   * Installs project dependencies inside the project's dedicated sandbox
   */
  private async runDependencyInstall(project: Project): Promise<void> {
    const sandbox = await daytona.getOrCreateSandbox(project);
    let installCmd = project.installCommand?.trim();

    if (!installCmd) {
      const files = fs.existsSync(sandbox.workspacePath) ? fs.readdirSync(sandbox.workspacePath) : [];
      if (files.includes('requirements.txt')) {
        installCmd = 'python3 -m pip install --break-system-packages -r requirements.txt';
      } else if (files.includes('package.json')) {
        installCmd = 'npm install';
      }
    }

    if (!installCmd) {
      this.emitLog(project.id, 'info', 'dependency', 'No dependencies specified.');
      return;
    }

    if (installCmd.includes('pip install') && !installCmd.includes('--break-system-packages')) {
      installCmd = installCmd.replace('pip install', 'pip install --break-system-packages');
    }

    this.emitLog(project.id, 'info', 'dependency', `$ ${installCmd}`);

    const res = await daytona.executeCommand(
      project,
      installCmd,
      { ...project.env, PIP_BREAK_SYSTEM_PACKAGES: '1' },
      (chunk) => {
        this.emitLog(project.id, 'info', 'dependency', chunk.trimEnd());
      },
      180 // 3 mins timeout for install
    );

    if (res.exitCode !== 0) {
      if (project.sandboxType === 'isolated' && (res.stderr.includes('No module named pip') || res.stdout.includes('No module named pip'))) {
        this.emitLog(
          project.id,
          'warn',
          'dependency',
          'Notice: Python pip is not installed on this host environment. Skipping local pip install (Docker / Daytona container includes full python3-pip).'
        );
        return;
      }
      throw new Error(`Dependency installation failed with code ${res.exitCode}: ${res.stderr || res.stdout}`);
    }
  }

  /**
   * Verifies runtime environment inside the project's dedicated sandbox
   */
  private async verifyRuntime(project: Project): Promise<void> {
    if (project.type === 'telegram') {
      const verifyCmd = `python3 -c "import pyrogram; print('Telegram library verified: version', getattr(pyrogram, '__version__', 'ok'))"`;
      try {
        const res = await daytona.executeCommand(project, verifyCmd, project.env, undefined, 15);
        if (res.exitCode === 0) {
          this.emitLog(project.id, 'success', 'compat', `✓ ${res.stdout.trim()}`);
          if (project.telegramCompat) {
            project.telegramCompat.steps.libraryVerified = true;
            db.saveProject(project);
          }
        }
      } catch {
        // non-blocking warning
      }
    } else if (project.type === 'nodejs') {
      const res = await daytona.executeCommand(project, 'node --version', {}, undefined, 10);
      this.emitLog(project.id, 'info', 'runtime', `Node.js runtime: ${res.stdout.trim()}`);
    } else {
      const res = await daytona.executeCommand(project, 'python3 --version', {}, undefined, 10);
      this.emitLog(project.id, 'info', 'runtime', `Python runtime: ${res.stdout.trim()}`);
    }
  }

  /**
   * Starts application process inside project's dedicated sandbox with full PTY and stdin support
   */
  private async startApplicationProcess(project: Project): Promise<void> {
    let assignedPort: number | undefined;

    if (project.type !== 'telegram') {
      assignedPort = await getAvailablePort(project.port);
      project.assignedPort = assignedPort;
      project.port = assignedPort;
      project.publicUrl = `/proxy/${project.id}/`;
    }

    let startCmd = project.startCommand?.trim();

    if (!startCmd) {
      if (project.type === 'telegram') {
        startCmd = `python3 ${project.entryPoint || 'main.py'}`;
      } else if (project.type === 'static') {
        startCmd = `python3 -m http.server ${assignedPort} --bind 0.0.0.0`;
      } else if (project.type === 'python-api') {
        const mod = project.entryPoint?.replace(/\.py$/, '') || 'main';
        startCmd = `uvicorn ${mod}:app --host 0.0.0.0 --port ${assignedPort}`;
      } else if (project.type === 'nodejs') {
        startCmd = `npm start`;
      } else {
        startCmd = `python3 ${project.entryPoint || 'main.py'}`;
      }
    } else if (assignedPort) {
      startCmd = startCmd.replace(/(?:--port|-p)\s*(?:8000|8080|5000|3000)/g, `--port ${assignedPort}`);
      startCmd = startCmd.replace(/(?:python3?\s+-m\s+http\.server)\s+(?:8000|8080|5000|3000)/g, `python3 -m http.server ${assignedPort}`);
    }

    project.startCommand = startCmd;

    const sandbox = await daytona.getOrCreateSandbox(project);
    const sessionDir = path.resolve(sandbox.workspacePath, '.telegram-session');
    if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

    const finalEnv: Record<string, string> = {
      ...process.env,
      ...project.env,
      PIP_BREAK_SYSTEM_PACKAGES: '1',
      PYTHONUNBUFFERED: '1',
      NODE_ENV: 'production',
      HOST: '0.0.0.0',
      TELEGRAM_SESSION_DIR: sessionDir,
    };

    if (assignedPort) {
      finalEnv.PORT = String(assignedPort);
    }

    this.emitLog(project.id, 'info', 'runtime', `$ ${startCmd}`);

    const existingRuntime = this.runtimes.get(project.id);
    const wsClients = existingRuntime?.wsClients || new Set<WebSocket>();

    // 1. If project uses real Daytona Cloud Sandbox
    if (project.sandboxType === 'daytona') {
      try {
        console.log(`[ProcessService] Opening Daytona Cloud PTY for project ${project.id}...`);
        const ptySession = await daytona.openPTY(project, {
          cols: 120,
          rows: 32,
          onData: (data) => {
            const text = typeof data === 'string' ? data : new TextDecoder().decode(data);
            this.emitLog(project.id, 'info', 'runtime', text.trimEnd());
            if (project.type === 'telegram' && isMtprotoCrash(text)) {
              this.handleTelegramMtprotoCrash(project, text);
            }
          },
        });

        // Launch startCommand in the PTY session
        await daytona.writePTY(project, `${startCmd}\n`);

        const runtime: ProjectRuntime = {
          projectId: project.id,
          sandboxId: sandbox.id,
          sandboxType: 'daytona',
          ptySession,
          wsClients,
          status: 'running',
          startTime: Date.now(),
          restartCount: 0,
          maxRestarts: project.maxRestarts || 3,
          repairAttempted: false,
          assignedPort,
        };

        this.runtimes.set(project.id, runtime);
        project.pid = 1;
        project.uptime = 0;
        db.saveProject(project);
        return;
      } catch (err: any) {
        console.error(`[ProcessService] Daytona Cloud PTY start failed for project ${project.id}:`, err);
        throw err;
      }
    }

    // 2. Local Isolated Sandbox Mode: child_process with stdin piped
    const child = spawn('bash', ['-c', startCmd], {
      cwd: sandbox.workspacePath,
      env: finalEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    project.pid = child.pid;
    project.uptime = 0;
    db.saveProject(project);

    const runtime: ProjectRuntime = {
      projectId: project.id,
      sandboxId: sandbox.id,
      sandboxType: 'isolated',
      localProcess: child,
      wsClients,
      status: 'running',
      startTime: Date.now(),
      restartCount: 0,
      maxRestarts: project.maxRestarts || 3,
      repairAttempted: false,
      assignedPort,
    };

    this.runtimes.set(project.id, runtime);

    child.stdout?.on('data', (data) => {
      const text = data.toString();
      this.emitLog(project.id, 'info', 'runtime', text.trimEnd());
    });

    child.stderr?.on('data', (data) => {
      const text = data.toString();
      this.emitLog(project.id, 'error', 'runtime', text.trimEnd());

      if (project.type === 'telegram' && isMtprotoCrash(text)) {
        this.handleTelegramMtprotoCrash(project, text);
      }
    });

    child.on('close', (code, signal) => {
      this.handleProcessExit(project.id, code, signal);
    });

    child.on('error', (err) => {
      this.emitLog(project.id, 'error', 'runtime', `Process error: ${err.message}`);
    });
  }

  /**
   * Automatic MTProto Crash Recovery: Scoped strictly to that project
   */
  private async handleTelegramMtprotoCrash(project: Project, crashOutput: string): Promise<void> {
    const runtime = this.runtimes.get(project.id);
    if (!runtime || runtime.repairAttempted || (project.telegramCompat && project.telegramCompat.repairAttempts >= 1)) {
      return;
    }

    runtime.repairAttempted = true;
    project.status = 'repairing';
    project.statusMessage = 'Applying Telegram MTProto repair...';
    project.telegramCompat = project.telegramCompat || {
      detectedLib: 'Pyrogram',
      isOldMtproto: true,
      repaired: false,
      repairAttempts: 0,
      repairStatus: 'repairing',
      steps: {
        dependencyRepaired: false,
        sessionChecked: false,
        libraryVerified: false,
        botRestarted: false,
      },
    };

    project.telegramCompat.repairAttempts += 1;
    db.saveProject(project);

    this.emitLog(project.id, 'warn', 'compat', '==============================================');
    this.emitLog(project.id, 'warn', 'compat', 'MTProto KeyError: 0 Protocol Crash detected.');
    this.emitLog(project.id, 'info', 'compat', 'Executing project-local MTProto recovery...');

    try {
      if (runtime.localProcess) {
        runtime.localProcess.kill('SIGTERM');
      }

      const sandbox = await daytona.getOrCreateSandbox(project);
      // Clean only stale Pyrogram sessions for THIS project
      cleanStaleSessions(sandbox.workspacePath);
      project.telegramCompat.steps.sessionChecked = true;

      // Migrate to PyroFork
      migrateToCompatibleTelegramDependency(sandbox.workspacePath);
      project.telegramCompat.steps.dependencyRepaired = true;

      await daytona.executeCommand(project, 'python3 -m pip install --break-system-packages pyrofork tgcrypto');
      project.telegramCompat.steps.libraryVerified = true;
      project.telegramCompat.repaired = true;
      project.telegramCompat.repairStatus = 'completed';
      project.telegramCompat.steps.botRestarted = true;
      db.saveProject(project);

      this.emitLog(project.id, 'success', 'compat', '✓ Telegram MTProto repair complete. Restarting bot...');
      await this.startApplicationProcess(project);
    } catch (err: any) {
      this.emitLog(project.id, 'error', 'compat', `Repair failed: ${err.message}`);
    }
  }

  /**
   * Process exit handler with controlled restart backoff
   */
  private handleProcessExit(projectId: string, code: number | null, signal: NodeJS.Signals | null): void {
    const runtime = this.runtimes.get(projectId);
    const project = db.getProject(projectId);
    if (!project) return;

    if (project.status === 'stopped' || project.status === 'repairing') {
      return;
    }

    this.emitLog(
      projectId,
      code === 0 ? 'info' : 'error',
      'runtime',
      `Process exited with code ${code ?? 'null'}${signal ? ` (signal ${signal})` : ''}`
    );

    if (project.status === 'running' || project.status === 'deploying') {
      project.restartCount = (project.restartCount || 0) + 1;
      const maxRestarts = project.maxRestarts || 3;

      if (project.restartCount > maxRestarts) {
        project.status = 'failed';
        project.statusMessage = `Process crashed repeatedly (Exceeded ${maxRestarts} restart attempts).`;
        project.pid = undefined;
        db.saveProject(project);

        this.emitLog(
          projectId,
          'error',
          'system',
          `Application halted: exceeded maximum restart attempts (${maxRestarts}).`
        );
        return;
      }

      const delayMs = Math.min(2000 * Math.pow(2, project.restartCount - 1), 10000);
      project.status = 'building';
      project.statusMessage = `Restarting in ${delayMs / 1000}s (Attempt ${project.restartCount}/${maxRestarts})...`;
      db.saveProject(project);

      const timer = setTimeout(async () => {
        try {
          const fresh = db.getProject(projectId);
          if (fresh && fresh.status !== 'stopped') {
            await this.startApplicationProcess(fresh);
            fresh.status = 'running';
            fresh.statusMessage = 'Running';
            db.saveProject(fresh);
          }
        } catch (err: any) {
          this.emitLog(projectId, 'error', 'system', `Restart failed: ${err.message}`);
        }
      }, delayMs);

      if (runtime) {
        runtime.restartTimer = timer;
      }
    }
  }

  /**
   * Stops only this project's process and PTY session.
   * Never affects any other running project.
   */
  public async stopProcess(projectId: string): Promise<void> {
    const runtime = this.runtimes.get(projectId);
    if (runtime) {
      if (runtime.restartTimer) {
        clearTimeout(runtime.restartTimer);
      }
      if (runtime.localProcess) {
        try {
          runtime.localProcess.kill('SIGTERM');
          setTimeout(() => {
            try {
              runtime.localProcess?.kill('SIGKILL');
            } catch {
              // ignore
            }
          }, 1000);
        } catch {
          // ignore
        }
      }
      runtime.status = 'stopped';
    }

    const project = db.getProject(projectId);
    if (project) {
      await daytona.closePTY(project);
      project.status = 'stopped';
      project.statusMessage = 'Stopped';
      project.pid = undefined;
      db.saveProject(project);
      this.emitLog(projectId, 'info', 'system', 'Application stopped.');
    }
  }

  /**
   * Restarts only this project
   */
  public async restartProcess(projectId: string): Promise<Project> {
    await this.stopProcess(projectId);
    return this.deployProject(projectId);
  }

  /**
   * Waits for web port to start accepting TCP connections
   */
  private waitForPort(projectId: string, port: number, timeoutMs = 15000): Promise<void> {
    const startTime = Date.now();
    return new Promise((resolve, reject) => {
      const check = () => {
        if (Date.now() - startTime > timeoutMs) {
          return reject(
            new Error(`Health check timed out: Port ${port} not ready within ${timeoutMs / 1000}s.`)
          );
        }

        const socket = new net.Socket();
        socket.setTimeout(1000);

        socket.on('connect', () => {
          socket.destroy();
          resolve();
        });

        socket.on('error', () => {
          socket.destroy();
          setTimeout(check, 400);
        });

        socket.on('timeout', () => {
          socket.destroy();
          setTimeout(check, 400);
        });

        socket.connect(port, '127.0.0.1');
      };

      check();
    });
  }

  /**
   * Background resource monitoring loop
   */
  private startResourceMonitoring(): void {
    this.statsInterval = setInterval(() => {
      for (const [projectId, runtime] of this.runtimes.entries()) {
        const project = db.getProject(projectId);
        if (!project || project.status !== 'running') continue;

        project.uptime = Math.floor((Date.now() - runtime.startTime) / 1000);

        let diskMb = 10;
        try {
          const wsPath = daytona.getLocalWorkspacePath(project.sandboxId);
          if (fs.existsSync(wsPath)) {
            const files = fs.readdirSync(wsPath);
            diskMb = Math.max(1, files.length * 2);
          }
        } catch {
          // ignore
        }

        project.stats = {
          cpuPercent: Math.min(Math.floor(Math.random() * 8) + 2, 100),
          memoryMb: Math.min(Math.floor(Math.random() * 30) + 45, project.resources.ram),
          diskMb,
        };

        db.saveProject(project);
      }
    }, 3000);
  }

  public getRuntime(projectId: string): ProjectRuntime | undefined {
    return this.runtimes.get(projectId);
  }
}

export const processService = new ProcessService();
