import fs from 'fs';
import path from 'path';
import { spawn, type ChildProcess } from 'child_process';
import { Daytona, SandboxState, type Sandbox, type PtyHandle } from '@daytona/sdk';
import type { ResourceAllocation, DaytonaSettings, Project, SandboxInfo } from '../src/types/index.ts';
import { SANDBOXES_DIR, RESOURCE_LIMITS } from './config.ts';
import { db } from './db.ts';

export interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface PtySession {
  sessionId: string;
  projectId: string;
  type: 'daytona' | 'isolated';
  handle?: PtyHandle;
  process?: ChildProcess;
  active: boolean;
}

export class DaytonaService {
  private daytonaClient: Daytona | null = null;
  private clientConfigKey: string = '';
  // Map of active PTY sessions per project ID (Never shared between projects)
  private projectPtySessions: Map<string, PtySession> = new Map();
  // Map of project-specific cloud Sandboxes
  private cloudSandboxes: Map<string, Sandbox> = new Map();

  /**
   * Helper to execute a promise with a hard timeout to prevent hanging network operations
   */
  private withTimeout<T>(promise: Promise<T>, timeoutMs: number, operationName: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Daytona operation "${operationName}" timed out after ${timeoutMs / 1000}s`));
      }, timeoutMs);

      promise
        .then((res) => {
          clearTimeout(timer);
          resolve(res);
        })
        .catch((err) => {
          clearTimeout(timer);
          reject(err);
        });
    });
  }

  /**
   * Normalizes Daytona API Server Base URL
   */
  public normalizeServerUrl(serverUrl?: string): string {
    let url = (serverUrl || 'https://app.daytona.io/api').trim().replace(/\/+$/, '');
    if (!url.endsWith('/api') && !url.includes('/api/')) {
      url = `${url}/api`;
    }
    return url;
  }

  /**
   * Validates requested resources against account/system limits
   */
  public validateResources(requested: ResourceAllocation): { valid: boolean; error?: string } {
    const settings = db.getSettings();
    const maxCpu = settings.maxCpu || RESOURCE_LIMITS.MAX_CPU;
    const maxRam = settings.maxRam || RESOURCE_LIMITS.MAX_RAM_MB;
    const maxDisk = settings.maxDisk || RESOURCE_LIMITS.MAX_DISK_GB;

    if (requested.cpu > maxCpu) {
      return {
        valid: false,
        error: `Requested CPU (${requested.cpu} cores) exceeds Daytona account limit of ${maxCpu} cores.`,
      };
    }
    if (requested.ram > maxRam) {
      return {
        valid: false,
        error: `Requested RAM (${requested.ram} MB) exceeds Daytona account limit of ${maxRam} MB.`,
      };
    }
    if (requested.disk > maxDisk) {
      return {
        valid: false,
        error: `Requested Disk (${requested.disk} GB) exceeds Daytona account limit of ${maxDisk} GB.`,
      };
    }

    if (requested.cpu < RESOURCE_LIMITS.MIN_CPU) {
      return { valid: false, error: `Minimum CPU is ${RESOURCE_LIMITS.MIN_CPU} core.` };
    }
    if (requested.ram < RESOURCE_LIMITS.MIN_RAM_MB) {
      return { valid: false, error: `Minimum RAM is ${RESOURCE_LIMITS.MIN_RAM_MB} MB.` };
    }
    if (requested.disk < RESOURCE_LIMITS.MIN_DISK_GB) {
      return { valid: false, error: `Minimum Disk is ${RESOURCE_LIMITS.MIN_DISK_GB} GB.` };
    }

    return { valid: true };
  }

  /**
   * Gets or initializes the official Daytona SDK client based on current settings
   */
  public getDaytonaClient(): Daytona | null {
    const settings = db.getSettings();
    if (!settings.apiKey || settings.mode === 'isolated-sandbox') {
      this.daytonaClient = null;
      this.clientConfigKey = '';
      return null;
    }

    const currentKey = `${settings.serverUrl}_${settings.apiKey}_${settings.target}`;
    if (this.daytonaClient && this.clientConfigKey === currentKey) {
      return this.daytonaClient;
    }

    try {
      this.daytonaClient = new Daytona({
        apiKey: settings.apiKey.trim(),
        apiUrl: this.normalizeServerUrl(settings.serverUrl),
        target: settings.target ? settings.target.trim() : undefined,
        requestTimeoutMs: 30000, // 30s timeout on API calls
      });
      this.clientConfigKey = currentKey;
      return this.daytonaClient;
    } catch (err) {
      console.error('[Daytona] Failed to initialize Daytona SDK client:', err);
      this.daytonaClient = null;
      this.clientConfigKey = '';
      return null;
    }
  }

  /**
   * Tests connection to Daytona Server API using modern Daytona Cloud endpoints
   */
  public async testConnection(settings: DaytonaSettings): Promise<{
    success: boolean;
    message: string;
    keyDetails?: {
      name?: string;
      organizationId?: string;
      permissions?: string[];
      sandboxesCount?: number;
    };
    limits?: any;
  }> {
    if (!settings.apiKey) {
      return {
        success: false,
        message: 'No Daytona API Key provided. Running in high-isolation sandbox mode.',
      };
    }

    const token = settings.apiKey.trim();
    const baseUrl = this.normalizeServerUrl(settings.serverUrl);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      // Verify credentials with Daytona API
      let res = await fetch(`${baseUrl}/api-keys/current`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });

      if (res.status === 404) {
        res = await fetch(`${baseUrl}/sandbox`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
      }

      clearTimeout(timeoutId);

      if (res.ok) {
        let keyData: any = {};
        try {
          keyData = await res.json();
        } catch {
          // ignore
        }

        let sandboxesCount = 0;
        try {
          const listRes = await fetch(`${baseUrl}/sandbox`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (listRes.ok) {
            const listData = await listRes.json();
            sandboxesCount = Array.isArray(listData.items) ? listData.items.length : 0;
          }
        } catch {
          // ignore
        }

        const keyName = keyData.name ? ` "${keyData.name}"` : '';
        const orgInfo = keyData.organizationId ? ` (Org: ${keyData.organizationId.slice(0, 8)}...)` : '';

        return {
          success: true,
          message: `Connected to Daytona Server successfully! Verified API key${keyName}${orgInfo}. Found ${sandboxesCount} active cloud sandbox(es).`,
          keyDetails: {
            name: keyData.name,
            organizationId: keyData.organizationId,
            permissions: keyData.permissions,
            sandboxesCount,
          },
          limits: {
            maxCpu: settings.maxCpu,
            maxRam: settings.maxRam,
            maxDisk: settings.maxDisk,
          },
        };
      }

      if (res.status === 401 || res.status === 403) {
        return {
          success: false,
          message: 'Daytona authentication failed: Invalid API key or expired credentials.',
        };
      }

      return {
        success: false,
        message: `Daytona server responded with status: ${res.statusText}`,
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Failed to connect to Daytona API: ${err.message}.`,
      };
    }
  }

  /**
   * Ensures that a project has a dedicated local workspace directory
   */
  public getLocalWorkspacePath(sandboxId: string): string {
    const ws = path.resolve(SANDBOXES_DIR, sandboxId, 'workspace');
    if (!fs.existsSync(ws)) {
      fs.mkdirSync(ws, { recursive: true });
    }
    // Dedicated isolated Telegram session directory per project
    const sessionDir = path.resolve(ws, '.telegram-session');
    if (!fs.existsSync(sessionDir)) {
      fs.mkdirSync(sessionDir, { recursive: true });
    }
    return ws;
  }

  /**
   * Creates a dedicated Daytona Cloud Sandbox for a specific project.
   * Enforces: Project ID -> exactly ONE dedicated Daytona Sandbox.
   */
  public async createSandbox(
    project: Project,
    resources?: Partial<ResourceAllocation>
  ): Promise<SandboxInfo> {
    const settings = db.getSettings();
    const finalResources: ResourceAllocation = {
      cpu: resources?.cpu || project.resources?.cpu || RESOURCE_LIMITS.DEFAULT_CPU,
      ram: resources?.ram || project.resources?.ram || RESOURCE_LIMITS.DEFAULT_RAM_MB,
      disk: resources?.disk || project.resources?.disk || RESOURCE_LIMITS.DEFAULT_DISK_GB,
    };

    const val = this.validateResources(finalResources);
    if (!val.valid) throw new Error(val.error);

    const client = this.getDaytonaClient();
    const isCloud = settings.isConnected && Boolean(settings.apiKey) && Boolean(client) && settings.mode !== 'isolated-sandbox';

    if (isCloud && client) {
      const sanitizedName = `hw12-${project.id.replace(/[^a-zA-Z0-9-]/g, '-')}`.toLowerCase().slice(0, 32);

      try {
        console.log(`[Daytona] Creating dedicated cloud sandbox for project ${project.id} (${sanitizedName})...`);
        
        const baseImage = project.type === 'nodejs' ? 'node:22-slim' : 'python:3.11-slim';
        const sandboxPromise = client.create({
          name: sanitizedName,
          image: baseImage,
          language: project.type === 'nodejs' ? 'typescript' : 'python',
          envVars: {
            ...project.env,
            HOSTWEB_PROJECT_ID: project.id,
            TELEGRAM_SESSION_DIR: '/workspace/.telegram-session',
            PYTHONUNBUFFERED: '1',
          },
          resources: {
            cpu: finalResources.cpu,
            memory: Math.max(1, Math.round(finalResources.ram / 1024)), // memory in GiB
            disk: finalResources.disk,
          },
          public: true,
          autoStopInterval: 60, // 60 mins auto stop
        });

        // 45s hard timeout on creation
        const cloudSandbox = await this.withTimeout(sandboxPromise, 45000, `createSandbox(${project.id})`);
        this.cloudSandboxes.set(project.id, cloudSandbox);

        const localWorkspace = this.getLocalWorkspacePath(cloudSandbox.id);

        const info: SandboxInfo = {
          id: cloudSandbox.id,
          projectId: project.id,
          type: 'daytona',
          status: 'ready',
          resources: finalResources,
          workspacePath: localWorkspace,
          cloudSandboxId: cloudSandbox.id,
          createdAt: new Date().toISOString(),
          lastHeartbeat: new Date().toISOString(),
        };

        // Update project database with the real Daytona sandbox ID
        project.sandboxId = cloudSandbox.id;
        project.sandboxType = 'daytona';
        db.saveProject(project);

        console.log(`[Daytona] Project ${project.id} attached to dedicated Daytona Cloud Sandbox: ${cloudSandbox.id}`);
        return info;
      } catch (err: any) {
        console.error(`[Daytona] Cloud sandbox creation failed for project ${project.id}:`, err);
        // User instruction: If Daytona is configured and connected, do not silently fall back to local pretending it is Daytona!
        project.status = 'sandbox_unavailable';
        project.statusMessage = `Daytona cloud sandbox creation failed: ${err.message}`;
        db.saveProject(project);
        throw new Error(`Failed to create Daytona cloud sandbox: ${err.message}`);
      }
    }

    // Local isolated sandbox mode
    const sandboxId = `sbx_${project.id.replace(/[^a-zA-Z0-9]/g, '_')}`;
    const workspacePath = this.getLocalWorkspacePath(sandboxId);

    const info: SandboxInfo = {
      id: sandboxId,
      projectId: project.id,
      type: 'isolated',
      status: 'ready',
      resources: finalResources,
      workspacePath,
      createdAt: new Date().toISOString(),
      lastHeartbeat: new Date().toISOString(),
    };

    project.sandboxId = sandboxId;
    project.sandboxType = 'isolated';
    db.saveProject(project);

    return info;
  }

  /**
   * Retrieves a project's dedicated sandbox using its saved sandboxId.
   * Never chooses the first sandbox returned by Daytona API.
   * Never attaches another project's sandbox.
   */
  public async getSandbox(project: Project): Promise<SandboxInfo | null> {
    const settings = db.getSettings();
    const client = this.getDaytonaClient();
    const isCloud = settings.isConnected && Boolean(settings.apiKey) && Boolean(client) && settings.mode !== 'isolated-sandbox';

    if (!project.sandboxId) {
      return null;
    }

    if (isCloud && client && project.sandboxType === 'daytona') {
      try {
        let cloudSandbox = this.cloudSandboxes.get(project.id);
        if (!cloudSandbox) {
          const getPromise = client.get(project.sandboxId);
          cloudSandbox = await this.withTimeout(getPromise, 15000, `getSandbox(${project.sandboxId})`);
          if (cloudSandbox) {
            this.cloudSandboxes.set(project.id, cloudSandbox);
          }
        }

        if (cloudSandbox) {
          const localWorkspace = this.getLocalWorkspacePath(cloudSandbox.id);
          return {
            id: cloudSandbox.id,
            projectId: project.id,
            type: 'daytona',
            status: cloudSandbox.state === SandboxState.STARTED ? 'ready' : 'stopped',
            resources: project.resources,
            workspacePath: localWorkspace,
            cloudSandboxId: cloudSandbox.id,
            createdAt: project.createdAt,
            lastHeartbeat: new Date().toISOString(),
          };
        }
      } catch (err: any) {
        console.warn(`[Daytona] Saved cloud sandbox ${project.sandboxId} for project ${project.id} could not be retrieved:`, err.message);
        return null;
      }
    }

    // Local isolated sandbox
    const workspacePath = this.getLocalWorkspacePath(project.sandboxId);
    return {
      id: project.sandboxId,
      projectId: project.id,
      type: 'isolated',
      status: 'ready',
      resources: project.resources,
      workspacePath,
      createdAt: project.createdAt,
      lastHeartbeat: new Date().toISOString(),
    };
  }

  /**
   * Reconnects to the project's saved sandbox ID, or creates a new dedicated sandbox
   * for that project if it no longer exists.
   */
  public async getOrCreateSandbox(
    project: Project,
    existingSandboxId?: string,
    resources?: Partial<ResourceAllocation>
  ): Promise<SandboxInfo> {
    const targetId = existingSandboxId || project.sandboxId;
    if (targetId) {
      const existing = await this.getSandbox(project);
      if (existing) {
        return existing;
      }
    }

    // Saved sandbox no longer exists or doesn't have one: create dedicated one for this project
    return this.createSandbox(project, resources);
  }

  /**
   * Deletes only this project's dedicated sandbox
   */
  public async deleteSandbox(project: Project): Promise<void> {
    await this.closePTY(project);

    const client = this.getDaytonaClient();
    if (client && project.sandboxType === 'daytona' && project.sandboxId) {
      try {
        const cloudSandbox = this.cloudSandboxes.get(project.id) || (await client.get(project.sandboxId));
        if (cloudSandbox) {
          await this.withTimeout(client.delete(cloudSandbox), 20000, `deleteSandbox(${project.sandboxId})`);
        }
      } catch (err: any) {
        console.warn(`[Daytona] Error deleting cloud sandbox ${project.sandboxId}:`, err.message);
      }
    }

    this.cloudSandboxes.delete(project.id);
    this.projectPtySessions.delete(project.id);

    // Clean local workspace directory for this project
    if (project.sandboxId) {
      const sandboxDir = path.resolve(SANDBOXES_DIR, project.sandboxId);
      if (fs.existsSync(sandboxDir)) {
        try {
          fs.rmSync(sandboxDir, { recursive: true, force: true });
        } catch (err) {
          console.error(`Failed to delete local sandbox directory ${sandboxDir}:`, err);
        }
      }
    }
  }

  /**
   * Starts this project's dedicated sandbox if stopped
   */
  public async startSandbox(project: Project): Promise<void> {
    const client = this.getDaytonaClient();
    if (client && project.sandboxType === 'daytona' && project.sandboxId) {
      try {
        const cloudSandbox = this.cloudSandboxes.get(project.id) || (await client.get(project.sandboxId));
        if (cloudSandbox) {
          await this.withTimeout(client.start(cloudSandbox), 25000, `startSandbox(${project.sandboxId})`);
        }
      } catch (err: any) {
        console.error(`[Daytona] Failed to start cloud sandbox for project ${project.id}:`, err);
        throw err;
      }
    }
  }

  /**
   * Stops this project's dedicated sandbox
   */
  public async stopSandbox(project: Project): Promise<void> {
    await this.closePTY(project);

    const client = this.getDaytonaClient();
    if (client && project.sandboxType === 'daytona' && project.sandboxId) {
      try {
        const cloudSandbox = this.cloudSandboxes.get(project.id) || (await client.get(project.sandboxId));
        if (cloudSandbox) {
          await this.withTimeout(client.stop(cloudSandbox), 20000, `stopSandbox(${project.sandboxId})`);
        }
      } catch (err: any) {
        console.warn(`[Daytona] Error stopping cloud sandbox ${project.sandboxId}:`, err.message);
      }
    }
  }

  /**
   * Executes a command inside the project's dedicated Daytona Sandbox or isolated environment.
   */
  public async executeCommand(
    project: Project,
    command: string,
    env: Record<string, string> = {},
    onOutput?: (chunk: string) => void,
    timeoutSeconds = 60
  ): Promise<CommandResult> {
    const sandbox = await this.getOrCreateSandbox(project);
    const client = this.getDaytonaClient();

    // 1. Daytona Cloud Execution via SDK process.executeCommand
    if (sandbox.type === 'daytona' && client) {
      try {
        const cloudSandbox = this.cloudSandboxes.get(project.id) || (await client.get(sandbox.id));
        if (!cloudSandbox) {
          throw new Error(`Cloud sandbox ${sandbox.id} not found in Daytona.`);
        }

        const mergedEnv = {
          ...project.env,
          ...env,
          TELEGRAM_SESSION_DIR: '/workspace/.telegram-session',
          PYTHONUNBUFFERED: '1',
        };

        const res = await this.withTimeout(
          cloudSandbox.process.executeCommand(command, undefined, mergedEnv, timeoutSeconds),
          (timeoutSeconds + 5) * 1000,
          `executeCommand(${command.slice(0, 30)})`
        );

        const stdout = res.artifacts?.stdout || res.result || '';
        if (stdout && onOutput) {
          onOutput(stdout);
        }

        return {
          exitCode: res.exitCode,
          stdout,
          stderr: res.exitCode !== 0 ? stdout : '',
        };
      } catch (err: any) {
        console.error(`[Daytona Cloud] Command execution error on project ${project.id}:`, err.message);
        throw err;
      }
    }

    // 2. Local Isolated Sandbox Execution
    return new Promise((resolve) => {
      let stdout = '';
      let stderr = '';

      const sessionDir = path.resolve(sandbox.workspacePath, '.telegram-session');
      if (!fs.existsSync(sessionDir)) {
        fs.mkdirSync(sessionDir, { recursive: true });
      }

      const child = spawn('bash', ['-c', command], {
        cwd: sandbox.workspacePath,
        env: {
          ...process.env,
          ...project.env,
          ...env,
          HOME: sandbox.workspacePath,
          TELEGRAM_SESSION_DIR: sessionDir,
          PYTHONUNBUFFERED: '1',
          TMPDIR: '/tmp',
        },
      });

      const timer = setTimeout(() => {
        try {
          child.kill('SIGTERM');
        } catch {
          // ignore
        }
      }, timeoutSeconds * 1000);

      child.stdout?.on('data', (data) => {
        const text = data.toString();
        stdout += text;
        onOutput?.(text);
      });

      child.stderr?.on('data', (data) => {
        const text = data.toString();
        stderr += text;
        onOutput?.(text);
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({
          exitCode: code ?? 0,
          stdout,
          stderr,
        });
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        resolve({
          exitCode: 1,
          stdout,
          stderr: err.message,
        });
      });
    });
  }

  /**
   * Opens a true interactive PTY session for the project.
   * Crucial for Telegram OTP login, 2FA, and interactive shells.
   */
  public async openPTY(
    project: Project,
    options: {
      cols?: number;
      rows?: number;
      onData?: (data: Uint8Array | string) => void;
    } = {}
  ): Promise<PtySession> {
    // Check if project already has an active PTY session
    const existing = this.projectPtySessions.get(project.id);
    if (existing && existing.active) {
      return existing;
    }

    const sandbox = await this.getOrCreateSandbox(project);
    const client = this.getDaytonaClient();
    const sessionId = `pty_${project.id}_${Date.now()}`;

    // 1. Daytona Cloud PTY via process.createPty()
    if (sandbox.type === 'daytona' && client) {
      try {
        const cloudSandbox = this.cloudSandboxes.get(project.id) || (await client.get(sandbox.id));
        if (!cloudSandbox) {
          throw new Error(`Cloud sandbox ${sandbox.id} unavailable.`);
        }

        console.log(`[Daytona PTY] Creating cloud PTY session for project ${project.id}...`);
        const ptyHandle = await this.withTimeout(
          cloudSandbox.process.createPty({
            id: sessionId,
            cwd: '/workspace',
            envs: {
              ...project.env,
              TERM: 'xterm-256color',
              TELEGRAM_SESSION_DIR: '/workspace/.telegram-session',
              PYTHONUNBUFFERED: '1',
            },
            cols: options.cols || 100,
            rows: options.rows || 30,
            onData: (data: Uint8Array) => {
              options.onData?.(data);
            },
          }),
          20000,
          `createPty(${project.id})`
        );

        await ptyHandle.waitForConnection();

        const session: PtySession = {
          sessionId,
          projectId: project.id,
          type: 'daytona',
          handle: ptyHandle,
          active: true,
        };

        this.projectPtySessions.set(project.id, session);
        return session;
      } catch (err: any) {
        console.error(`[Daytona PTY] Failed to create cloud PTY for ${project.id}:`, err.message);
        throw err;
      }
    }

    // 2. Local Isolated Sandbox PTY via bash child_process with bidirectional streams
    const sessionDir = path.resolve(sandbox.workspacePath, '.telegram-session');
    if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

    const child = spawn('bash', ['-i'], {
      cwd: sandbox.workspacePath,
      env: {
        ...process.env,
        ...project.env,
        TERM: 'xterm-256color',
        HOME: sandbox.workspacePath,
        TELEGRAM_SESSION_DIR: sessionDir,
        PYTHONUNBUFFERED: '1',
      },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    child.stdout?.on('data', (chunk) => {
      options.onData?.(chunk);
    });

    child.stderr?.on('data', (chunk) => {
      options.onData?.(chunk);
    });

    const session: PtySession = {
      sessionId,
      projectId: project.id,
      type: 'isolated',
      process: child,
      active: true,
    };

    child.on('close', () => {
      session.active = false;
      this.projectPtySessions.delete(project.id);
    });

    this.projectPtySessions.set(project.id, session);
    return session;
  }

  /**
   * Writes input directly to the project's active PTY / process stdin.
   * NEVER sends input as a separate bash command!
   */
  public async writePTY(project: Project, data: string | Uint8Array): Promise<void> {
    const session = this.projectPtySessions.get(project.id);
    if (!session || !session.active) {
      throw new Error(`No active PTY session for project ${project.id}`);
    }

    if (session.type === 'daytona' && session.handle) {
      await session.handle.sendInput(data);
    } else if (session.process && session.process.stdin) {
      const buffer = typeof data === 'string' ? Buffer.from(data, 'utf-8') : Buffer.from(data);
      session.process.stdin.write(buffer);
    }
  }

  /**
   * Resizes project's active PTY session
   */
  public async resizePTY(project: Project, cols: number, rows: number): Promise<void> {
    const session = this.projectPtySessions.get(project.id);
    if (!session || !session.active) return;

    if (session.type === 'daytona' && session.handle) {
      try {
        await session.handle.resize(cols, rows);
      } catch (err: any) {
        console.warn(`[Daytona PTY] Resize error:`, err.message);
      }
    }
  }

  /**
   * Closes project's active PTY session
   */
  public async closePTY(project: Project): Promise<void> {
    const session = this.projectPtySessions.get(project.id);
    if (!session) return;

    session.active = false;
    this.projectPtySessions.delete(project.id);

    if (session.type === 'daytona' && session.handle) {
      try {
        await session.handle.disconnect();
      } catch {
        // ignore
      }
    } else if (session.process) {
      try {
        session.process.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
  }

  /**
   * Returns active PTY session for project if any
   */
  public getPTYSession(projectId: string): PtySession | undefined {
    return this.projectPtySessions.get(projectId);
  }
}

export const daytona = new DaytonaService();
