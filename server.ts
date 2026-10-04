import http from 'http';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import projectsRouter from './server/routes/projects.ts';
import filesRouter from './server/routes/files.ts';
import terminalRouter from './server/routes/terminal.ts';
import logsRouter from './server/routes/logs.ts';
import settingsRouter from './server/routes/settings.ts';
import domainsRouter from './server/routes/domains.ts';
import authRouter from './server/routes/auth.ts';
import { createProxyHandler } from './server/proxy-service.ts';
import { db } from './server/db.ts';
import { daytona } from './server/daytona.ts';
import { processService } from './server/process-service.ts';
import { fileService } from './server/file-service.ts';
import type { Project } from './src/types/index.ts';

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const isProd = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Health endpoint for Railway & container orchestrators
app.get('/healthz', (req, res) => {
  res.json({ status: 'ok', service: 'Host Web 12' });
});

// Reverse proxy for running sandboxed web services
app.all('/proxy/:projectId', createProxyHandler());
app.all('/proxy/:projectId/*', createProxyHandler());

// Mount API routes
app.use('/api/projects', projectsRouter);
app.use('/api/projects', filesRouter);
app.use('/api/projects', terminalRouter);
app.use('/api/projects', logsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/domains', domainsRouter);
app.use('/api/auth', authRouter);

// WebSocket Server for interactive terminal & PTY connections
// Scoped strictly by Project ID: ws://host/api/projects/:id/terminal/ws
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const url = request.url || '';
  const match = url.match(/^\/api\/projects\/([^/]+)\/terminal\/ws/);

  if (match) {
    const projectId = match[1];
    const project = db.getProject(projectId);
    if (!project) {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      processService.attachTerminalWebSocket(projectId, ws as unknown as WebSocket);
    });
  } else {
    // If Vite dev server has HMR or other upgrade handlers in non-production
    if (!isProd && url.startsWith('/@vite')) {
      // Let Vite middleware handle its own websockets if applicable
    } else {
      socket.destroy();
    }
  }
});

// Reconnect to saved sandboxes on server restart
async function recoverProjectsOnRestart() {
  const projects = db.getProjects();
  console.log(`[Host Web 12] Recovering ${projects.length} project(s)...`);

  for (const project of projects) {
    // Ensure each project retains its own isolated sandbox directory
    if (!project.sandboxId) {
      project.sandboxId = `sbx_${project.id.replace(/[^a-zA-Z0-9]/g, '_')}`;
      project.sandboxType = 'isolated';
    }

    try {
      // Retrieve this project's saved sandbox (never attaching another project's sandbox)
      const sandbox = await daytona.getSandbox(project);
      if (sandbox) {
        console.log(`[Host Web 12] Project "${project.name}" (${project.id}) linked to dedicated sandbox ${sandbox.id}`);
      } else {
        // Create new dedicated sandbox if previous cloud sandbox expired
        const newSandbox = await daytona.createSandbox(project);
        console.log(`[Host Web 12] Re-provisioned dedicated sandbox for "${project.name}": ${newSandbox.id}`);
      }

      // If project was left in running, deploying or repairing state when server died, reset cleanly to stopped
      if (project.status === 'running' || project.status === 'deploying' || project.status === 'repairing') {
        project.status = 'stopped';
        project.statusMessage = 'Stopped (ready to deploy)';
        project.pid = undefined;
      }
      db.saveProject(project);
    } catch (err: any) {
      console.warn(`[Host Web 12] Could not recover sandbox for project ${project.id}:`, err.message);
    }
  }
}

// Initialize sample demo projects if DB is empty
async function seedInitialProjects() {
  const existing = db.getProjects();
  if (existing.length === 0) {
    console.log('[Host Web 12] Initializing default demo projects with per-project isolation...');

    // 1. Pyrogram Telegram Bot with MTProto compatibility
    const tgId = 'proj_telegram_bot';
    const tgProject: Project = {
      id: tgId,
      name: 'Telegram Assistant Bot',
      description: 'Pyrogram/PyroFork MTProto bot with auto-repaired modern protocol layer.',
      type: 'telegram',
      status: 'stopped',
      sandboxId: '',
      sandboxType: 'isolated',
      entryPoint: 'main.py',
      installCommand: 'python3 -m pip install --break-system-packages -r requirements.txt',
      startCommand: 'python3 main.py',
      env: {
        BOT_TOKEN: '7123456789:AAH1b2c3d4E5f6G7h8I9j0K1L2M3N4O5P6Q',
        API_ID: '1234567',
        API_HASH: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6',
      },
      resources: { cpu: 1, ram: 1024, disk: 3 },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      restartCount: 0,
      maxRestarts: 3,
      telegramCompat: {
        detectedLib: 'Pyrogram',
        detectedVersion: '2.0.106',
        isOldMtproto: true,
        repaired: true,
        repairAttempts: 0,
        repairStatus: 'completed',
        repairMessage: 'Telegram compatibility repair completed',
        steps: {
          dependencyRepaired: true,
          sessionChecked: true,
          libraryVerified: true,
          botRestarted: true,
        },
      },
    };

    const tgSandbox = await daytona.createSandbox(tgProject);
    tgProject.sandboxId = tgSandbox.id;
    fileService.writeFile(
      tgSandbox.workspacePath,
      'requirements.txt',
      'pyrofork>=2.3.0\ntgcrypto>=1.2.5\n'
    );
    fileService.writeFile(
      tgSandbox.workspacePath,
      'main.py',
      `import time
import os
import sys

print("========================================")
print("Host Web 12 - Telegram Bot Running")
print("MTProto Protocol: Active (PyroFork layer)")
print("Python Version:", sys.version.split()[0])
print("========================================")

token = os.environ.get("BOT_TOKEN", "7123456789:AAH1b2c3d4E5f6G7h8I9j0K1L2M3N4O5P6Q")
print(f"Bot session initialized for token: {token[:6]}••••••••••")

# Polling loop
while True:
    time.sleep(12)
    print("[Telegram Bot] Heartbeat: Listening for MTProto updates...")
`
    );
    db.saveProject(tgProject);

    // 2. Python FastAPI Web Service
    const apiId = 'proj_fastapi_service';
    const apiProject: Project = {
      id: apiId,
      name: 'Python FastAPI Backend',
      description: 'High-performance Python web API with automatic port binding and health checks.',
      type: 'python-api',
      status: 'stopped',
      sandboxId: '',
      sandboxType: 'isolated',
      entryPoint: 'main.py',
      port: 8000,
      assignedPort: 8000,
      publicUrl: `/proxy/${apiId}/`,
      installCommand: 'python3 -m pip install --break-system-packages -r requirements.txt',
      startCommand: 'uvicorn main:app --host 0.0.0.0 --port 8000',
      env: {
        PORT: '8000',
        ENVIRONMENT: 'production',
      },
      resources: { cpu: 1, ram: 1024, disk: 3 },
      createdAt: new Date(Date.now() - 3600000).toISOString(),
      updatedAt: new Date().toISOString(),
      restartCount: 0,
      maxRestarts: 3,
    };

    const apiSandbox = await daytona.createSandbox(apiProject);
    apiProject.sandboxId = apiSandbox.id;
    fileService.writeFile(
      apiSandbox.workspacePath,
      'requirements.txt',
      'fastapi>=0.110.0\nuvicorn>=0.28.0\n'
    );
    fileService.writeFile(
      apiSandbox.workspacePath,
      'main.py',
      `from fastapi import FastAPI
import os
import datetime

app = FastAPI(title="Host Web 12 Python API")

@app.get("/")
def index():
    return {
        "status": "online",
        "service": "FastAPI Web Service",
        "timestamp": datetime.datetime.utcnow().isoformat(),
        "sandbox": "Dedicated Daytona Sandbox",
        "port": os.environ.get("PORT", "8000")
    }

@app.get("/health")
def health():
    return {"status": "healthy"}
`
    );
    db.saveProject(apiProject);

    // 3. Static HTML Website
    const htmlId = 'proj_static_site';
    const htmlProject: Project = {
      id: htmlId,
      name: 'Landing Page HTML',
      description: 'Pure static website automatically served with public URL.',
      type: 'static',
      status: 'stopped',
      sandboxId: '',
      sandboxType: 'isolated',
      entryPoint: 'index.html',
      port: 8080,
      assignedPort: 8080,
      publicUrl: `/proxy/${htmlId}/`,
      startCommand: 'python3 -m http.server 8080 --bind 0.0.0.0',
      env: { PORT: '8080' },
      resources: { cpu: 0.5, ram: 512, disk: 1 },
      createdAt: new Date(Date.now() - 7200000).toISOString(),
      updatedAt: new Date().toISOString(),
      restartCount: 0,
      maxRestarts: 3,
    };

    const htmlSandbox = await daytona.createSandbox(htmlProject);
    htmlProject.sandboxId = htmlSandbox.id;
    fileService.writeFile(
      htmlSandbox.workspacePath,
      'index.html',
      `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Host Web 12 - Static Website</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <div class="container">
    <div class="badge">Static HTML Hosted</div>
    <h1>Host Web 12 Website</h1>
    <p>Served directly from dedicated Daytona sandbox with zero-config port detection and instant public URL.</p>
    <button onclick="ping()">Interactive Test</button>
    <p id="msg"></p>
  </div>
  <script src="script.js"></script>
</body>
</html>`
    );
    fileService.writeFile(
      htmlSandbox.workspacePath,
      'style.css',
      `body { background: #09090b; color: #f4f4f5; font-family: sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; }
.container { background: #18181b; padding: 36px; border-radius: 12px; border: 1px solid #27272a; text-align: center; }
.badge { display: inline-block; background: #059669; color: white; padding: 4px 10px; border-radius: 12px; font-size: 12px; margin-bottom: 12px; }
button { background: #6366f1; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; margin-top: 12px; }`
    );
    fileService.writeFile(
      htmlSandbox.workspacePath,
      'script.js',
      `function ping() { document.getElementById('msg').innerText = 'Script loaded and running at ' + new Date().toLocaleTimeString(); }`
    );
    db.saveProject(htmlProject);
  }
}

async function startServer() {
  await seedInitialProjects();
  await recoverProjectsOnRestart();

  if (!isProd) {
    console.log('[Host Web 12] Initializing Vite middleware in dev mode...');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: '0.0.0.0',
        port: PORT,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req, res) => {
        res.sendFile(path.resolve(distPath, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[Host Web 12] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Host Web 12] Server start failure:', err);
  process.exit(1);
});
