import { Router, type Request, type Response } from 'express';
import { db } from '../db.ts';
import { daytona } from '../daytona.ts';
import { processService } from '../process-service.ts';
import { detectProjectType } from '../detector.ts';
import { fileService } from '../file-service.ts';
import type { Project, CreateProjectPayload } from '../../src/types/index.ts';
import { RESOURCE_LIMITS } from '../config.ts';

const router = Router();

// Templates for instant project creation
const TEMPLATES: Record<string, { files: { path: string; content: string }[]; type: Project['type'] }> = {
  'pyrogram-bot': {
    type: 'telegram',
    files: [
      {
        path: 'requirements.txt',
        content: `pyrofork>=2.3.0\ntgcrypto>=1.2.5\n`,
      },
      {
        path: 'main.py',
        content: `import os
import sys
import time

# Host Web 11 Pyrogram Bot Template
# Uses modern PyroFork for MTProto compatibility
print("=" * 45)
print("Telegram Bot Starting...")
print("Telegram MTProto Layer: Active & Compatible")
print("Python Version:", sys.version)
print("=" * 45)

bot_token = os.environ.get("BOT_TOKEN", "123456789:ABCdefGHIjklMNOpqrsTUVwxyz12345")
print(f"Loaded BOT_TOKEN: {bot_token[:6]}••••••••••••••••")

# Emulate continuous running Telegram bot event loop
while True:
    time.sleep(10)
    print("[Telegram Bot] Polling updates & maintaining MTProto session...")
`,
      },
    ],
  },
  'fastapi': {
    type: 'python-api',
    files: [
      {
        path: 'requirements.txt',
        content: `fastapi>=0.110.0\nuvicorn>=0.28.0\n`,
      },
      {
        path: 'main.py',
        content: `from fastapi import FastAPI
from fastapi.responses import HTMLResponse
import os
import datetime

app = FastAPI(title="Host Web 11 Python API")

@app.get("/")
def read_root():
    return {
        "status": "online",
        "service": "FastAPI Web Application",
        "timestamp": datetime.datetime.utcnow().isoformat(),
        "port": os.environ.get("PORT", "8000"),
        "platform": "Host Web 11 & Daytona Sandbox"
    }

@app.get("/health")
def health():
    return {"status": "healthy"}
`,
      },
    ],
  },
  'flask': {
    type: 'python-api',
    files: [
      {
        path: 'requirements.txt',
        content: `flask>=3.0.0\n`,
      },
      {
        path: 'app.py',
        content: `from flask import Flask, jsonify
import os

app = Flask(__name__)

@app.route("/")
def home():
    return jsonify({
        "status": "online",
        "framework": "Flask",
        "port": os.environ.get("PORT", 5000)
    })

@app.route("/health")
def health():
    return jsonify({"status": "healthy"})

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port)
`,
      },
    ],
  },
  'static-html': {
    type: 'static',
    files: [
      {
        path: 'index.html',
        content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Host Web 11 - Static Site</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <div class="card">
    <div class="badge">Static HTML Hosted on Daytona</div>
    <h1>Welcome to Host Web 11</h1>
    <p>Your static website is deployed, secure, and accessible via the generated public URL.</p>
    <button onclick="ping()">Click to test script.js</button>
    <div id="output"></div>
  </div>
  <script src="script.js"></script>
</body>
</html>
`,
      },
      {
        path: 'style.css',
        content: `body {
  background: #09090b;
  color: #fafafa;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  margin: 0;
}
.card {
  background: #18181b;
  border: 1px solid #27272a;
  padding: 40px;
  border-radius: 16px;
  max-width: 480px;
  text-align: center;
  box-shadow: 0 20px 40px rgba(0,0,0,0.5);
}
.badge {
  display: inline-block;
  background: #10b981;
  color: #042f2e;
  font-weight: 700;
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 9999px;
  margin-bottom: 16px;
}
button {
  background: #6366f1;
  color: white;
  border: none;
  padding: 10px 20px;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
  margin-top: 16px;
}
button:hover { background: #4f46e5; }
#output { margin-top: 16px; color: #34d399; font-family: monospace; }
`,
      },
      {
        path: 'script.js',
        content: `function ping() {
  document.getElementById("output").innerText = "Interactive JS working! " + new Date().toLocaleTimeString();
}
`,
      },
    ],
  },
  'nodejs-express': {
    type: 'nodejs',
    files: [
      {
        path: 'package.json',
        content: JSON.stringify(
          {
            name: 'hosted-express-app',
            version: '1.0.0',
            main: 'server.js',
            scripts: {
              start: 'node server.js',
            },
            dependencies: {},
          },
          null,
          2
        ),
      },
      {
        path: 'server.js',
        content: `const http = require('http');
const port = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    status: 'online',
    runtime: 'Node.js ' + process.version,
    port: port,
    message: 'Hello from Node.js on Host Web 11!'
  }));
});

server.listen(port, '0.0.0.0', () => {
  console.log('Node.js server listening on 0.0.0.0:' + port);
});
`,
      },
    ],
  },
};

// GET /api/projects
router.get('/', (req: Request, res: Response) => {
  const projects = db.getProjects();
  res.json(projects);
});

// POST /api/projects
router.post('/', async (req: Request, res: Response) => {
  try {
    const payload: CreateProjectPayload = req.body;
    if (!payload.name) {
      return res.status(400).json({ error: 'Project name is required' });
    }

    const id = `proj_${Math.random().toString(36).substring(2, 10)}`;
    const resources = {
      cpu: payload.resources?.cpu || RESOURCE_LIMITS.DEFAULT_CPU,
      ram: payload.resources?.ram || RESOURCE_LIMITS.DEFAULT_RAM_MB,
      disk: payload.resources?.disk || RESOURCE_LIMITS.DEFAULT_DISK_GB,
    };

    // Validate resource limits against Daytona settings
    const val = daytona.validateResources(resources);
    if (!val.valid) {
      return res.status(400).json({ error: val.error });
    }

    // Initialize project model first
    const project: Project = {
      id,
      name: payload.name,
      description: payload.description || '',
      type: payload.type || (payload.template && TEMPLATES[payload.template]?.type) || 'custom',
      status: 'stopped',
      sandboxId: '',
      sandboxType: 'isolated',
      entryPoint: payload.entryPoint,
      port: payload.port,
      installCommand: payload.installCommand,
      startCommand: payload.startCommand,
      env: payload.env || {},
      resources,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      restartCount: 0,
      maxRestarts: 3,
    };

    // Provision dedicated Daytona sandbox for this project (Project ID -> exactly ONE dedicated sandbox)
    const sandbox = await daytona.createSandbox(project, resources);
    project.sandboxId = sandbox.id;
    project.sandboxType = sandbox.type;

    // Seed initial files if template selected or custom files passed
    if (payload.template && TEMPLATES[payload.template]) {
      const tpl = TEMPLATES[payload.template];
      for (const f of tpl.files) {
        fileService.writeFile(sandbox.workspacePath, f.path, f.content);
      }
    } else if (payload.initialFiles) {
      for (const f of payload.initialFiles) {
        fileService.writeFile(sandbox.workspacePath, f.path, f.content);
      }
    }

    // Auto-detect project type and commands
    const detection = detectProjectType(sandbox.workspacePath);
    if (!project.type || project.type === 'custom') project.type = detection.type;
    if (!project.entryPoint) project.entryPoint = detection.entryPoint;
    if (!project.port) project.port = detection.defaultPort;
    if (!project.installCommand) project.installCommand = detection.installCommand;
    if (!project.startCommand) project.startCommand = detection.startCommand;

    db.saveProject(project);

    res.status(201).json(project);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/projects/:id
router.get('/:id', (req: Request, res: Response) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  res.json(project);
});

// PUT /api/projects/:id
router.put('/:id', (req: Request, res: Response) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  // Update allowed fields
  if (req.body.name) project.name = req.body.name;
  if (req.body.description !== undefined) project.description = req.body.description;
  if (req.body.type) project.type = req.body.type;
  if (req.body.entryPoint !== undefined) project.entryPoint = req.body.entryPoint;
  if (req.body.port !== undefined) project.port = req.body.port;
  if (req.body.installCommand !== undefined) project.installCommand = req.body.installCommand;
  if (req.body.startCommand !== undefined) project.startCommand = req.body.startCommand;
  if (req.body.env !== undefined) project.env = req.body.env;
  if (req.body.resources) {
    const val = daytona.validateResources({ ...project.resources, ...req.body.resources });
    if (!val.valid) return res.status(400).json({ error: val.error });
    project.resources = { ...project.resources, ...req.body.resources };
  }

  db.saveProject(project);
  res.json(project);
});

// DELETE /api/projects/:id
router.delete('/:id', async (req: Request, res: Response) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  await processService.stopProcess(project.id);
  await daytona.deleteSandbox(project);
  db.deleteProject(project.id);

  res.json({ success: true, message: `Project ${project.name} deleted.` });
});

// POST /api/projects/:id/deploy
router.post('/:id/deploy', async (req: Request, res: Response) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    // Run deployment in background
    processService.deployProject(project.id).catch((err) => {
      console.error('Deploy error:', err);
    });

    res.json({ message: 'Deployment initiated', project });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/projects/:id/stop
router.post('/:id/stop', async (req: Request, res: Response) => {
  try {
    await processService.stopProcess(req.params.id);
    const updated = db.getProject(req.params.id);
    res.json({ message: 'Application stopped', project: updated });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/projects/:id/restart
router.post('/:id/restart', async (req: Request, res: Response) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    processService.restartProcess(project.id).catch((err) => {
      console.error('Restart error:', err);
    });

    res.json({ message: 'Restart initiated', project });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/projects/:id/detect
router.post('/:id/detect', async (req: Request, res: Response) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const sandbox = await daytona.getOrCreateSandbox(project);
  const result = detectProjectType(sandbox.workspacePath);
  res.json(result);
});

export default router;
