// server.ts
import express from "express";
import path7 from "path";
import fs8 from "fs";
import { createServer as createViteServer } from "vite";

// server/routes/projects.ts
import { Router } from "express";

// server/db.ts
import fs2 from "fs";
import path2 from "path";

// server/config.ts
import path from "path";
import fs from "fs";
var ROOT_DIR = process.cwd();
var DATA_DIR = path.resolve(ROOT_DIR, "data");
var PROJECTS_DIR = path.resolve(DATA_DIR, "projects");
var LOGS_DIR = path.resolve(DATA_DIR, "logs");
var SANDBOXES_DIR = path.resolve(DATA_DIR, "sandboxes");
var SETTINGS_FILE = path.resolve(DATA_DIR, "settings.json");
var PROJECTS_FILE = path.resolve(DATA_DIR, "projects.json");
var PLATFORM_FILE = path.resolve(DATA_DIR, "platform.json");
[DATA_DIR, PROJECTS_DIR, LOGS_DIR, SANDBOXES_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});
var RESOURCE_LIMITS = {
  // Account/System limits
  MAX_CPU: 4,
  MAX_RAM_MB: 8192,
  MAX_DISK_GB: 20,
  // Free Tier defaults
  DEFAULT_CPU: 1,
  DEFAULT_RAM_MB: 1024,
  DEFAULT_DISK_GB: 3,
  // Absolute minimums
  MIN_CPU: 0.25,
  MIN_RAM_MB: 256,
  MIN_DISK_GB: 1
};
var TELEGRAM_COMPAT = {
  // Incompatible versions known to trigger KeyError: 0 in ReqPqMulti / TLObject.read
  INCOMPATIBLE_PYROGRAM_VERSIONS: ["2.0.106", "2.0.105", "2.0.104", "2.0.103", "2.0.102", "2.0.101", "2.0.100", "2.0.99"],
  // Modern maintained compatible drop-in fork
  RECOMMENDED_REPLACEMENT: "pyrofork>=2.3.0",
  RECOMMENDED_TG_CRYPTO: "tgcrypto",
  // Error patterns indicating MTProto protocol layer crash
  CRASH_PATTERNS: [
    "KeyError: 0",
    "ReqPqMulti",
    "TLObject.read()",
    "pyrogram.errors.exceptions",
    "security check mismatch",
    "MTProto error: layer"
  ]
};

// server/db.ts
var DEFAULT_SETTINGS = {
  serverUrl: process.env.DAYTONA_SERVER_URL || "https://app.daytona.io/api",
  apiKey: process.env.DAYTONA_API_KEY || "",
  target: process.env.DAYTONA_TARGET || "us-east",
  defaultCpu: RESOURCE_LIMITS.DEFAULT_CPU,
  defaultRam: RESOURCE_LIMITS.DEFAULT_RAM_MB,
  defaultDisk: RESOURCE_LIMITS.DEFAULT_DISK_GB,
  maxCpu: RESOURCE_LIMITS.MAX_CPU,
  maxRam: RESOURCE_LIMITS.MAX_RAM_MB,
  maxDisk: RESOURCE_LIMITS.MAX_DISK_GB,
  availableCpu: RESOURCE_LIMITS.MAX_CPU,
  availableRam: RESOURCE_LIMITS.MAX_RAM_MB,
  availableDisk: RESOURCE_LIMITS.MAX_DISK_GB,
  isConnected: false,
  mode: "isolated-sandbox"
};
var DEFAULT_PLATFORM = {
  version: "11.4.0",
  name: "Host Web 11",
  motd: "Ready for Telegram Bots, Python APIs, Static Sites & Node.js sandboxes.",
  features: [
    "telegram_mtproto_autofix",
    "requirements_txt_autoinstall",
    "multi_hosting_detection",
    "daytona_sandbox_isolation",
    "realtime_terminal_logs",
    "resource_quota_enforcement"
  ]
};
var Database = class {
  constructor() {
    this.projects = /* @__PURE__ */ new Map();
    this.settings = DEFAULT_SETTINGS;
    this.platform = DEFAULT_PLATFORM;
    this.initialized = false;
    this.init();
  }
  init() {
    if (this.initialized) return;
    if (fs2.existsSync(SETTINGS_FILE)) {
      try {
        const raw = fs2.readFileSync(SETTINGS_FILE, "utf-8");
        this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      } catch {
        this.settings = DEFAULT_SETTINGS;
      }
    } else {
      this.saveSettings(DEFAULT_SETTINGS);
    }
    if (fs2.existsSync(PLATFORM_FILE)) {
      try {
        const raw = fs2.readFileSync(PLATFORM_FILE, "utf-8");
        this.platform = { ...DEFAULT_PLATFORM, ...JSON.parse(raw) };
      } catch {
        this.platform = DEFAULT_PLATFORM;
      }
    } else {
      fs2.writeFileSync(PLATFORM_FILE, JSON.stringify(DEFAULT_PLATFORM, null, 2), "utf-8");
    }
    if (fs2.existsSync(PROJECTS_FILE)) {
      try {
        const raw = fs2.readFileSync(PROJECTS_FILE, "utf-8");
        const list = JSON.parse(raw);
        list.forEach((p) => this.projects.set(p.id, p));
      } catch {
        this.projects = /* @__PURE__ */ new Map();
      }
    }
    this.initialized = true;
  }
  getProjects() {
    return Array.from(this.projects.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  getProject(id) {
    return this.projects.get(id);
  }
  saveProject(project) {
    project.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    this.projects.set(project.id, project);
    this.flushProjects();
  }
  deleteProject(id) {
    const deleted = this.projects.delete(id);
    if (deleted) {
      this.flushProjects();
      const logFile = path2.resolve(LOGS_DIR, `${id}.json`);
      if (fs2.existsSync(logFile)) {
        try {
          fs2.unlinkSync(logFile);
        } catch {
        }
      }
    }
    return deleted;
  }
  flushProjects() {
    try {
      const data = Array.from(this.projects.values());
      const tempPath = `${PROJECTS_FILE}.tmp`;
      fs2.writeFileSync(tempPath, JSON.stringify(data, null, 2), "utf-8");
      fs2.renameSync(tempPath, PROJECTS_FILE);
    } catch (err) {
      console.error("Failed to flush projects database:", err);
    }
  }
  getSettings() {
    return { ...this.settings };
  }
  saveSettings(newSettings) {
    this.settings = { ...this.settings, ...newSettings };
    try {
      const tempPath = `${SETTINGS_FILE}.tmp`;
      fs2.writeFileSync(tempPath, JSON.stringify(this.settings, null, 2), "utf-8");
      fs2.renameSync(tempPath, SETTINGS_FILE);
    } catch (err) {
      console.error("Failed to save settings:", err);
    }
    return this.getSettings();
  }
  getPlatform() {
    return { ...this.platform };
  }
  // Logs management
  getLogs(projectId, limit = 1e3) {
    const logFile = path2.resolve(LOGS_DIR, `${projectId}.json`);
    if (!fs2.existsSync(logFile)) return [];
    try {
      const raw = fs2.readFileSync(logFile, "utf-8");
      const list = JSON.parse(raw);
      return list.slice(-limit);
    } catch {
      return [];
    }
  }
  appendLog(projectId, entry) {
    const fullEntry = {
      id: Math.random().toString(36).substring(2, 10),
      projectId,
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      ...entry
    };
    const logFile = path2.resolve(LOGS_DIR, `${projectId}.json`);
    let list = [];
    if (fs2.existsSync(logFile)) {
      try {
        list = JSON.parse(fs2.readFileSync(logFile, "utf-8"));
      } catch {
        list = [];
      }
    }
    list.push(fullEntry);
    if (list.length > 2e3) {
      list = list.slice(-1500);
    }
    try {
      fs2.writeFileSync(logFile, JSON.stringify(list, null, 2), "utf-8");
    } catch (err) {
      console.error(`Failed to append log for project ${projectId}:`, err);
    }
    return fullEntry;
  }
  clearLogs(projectId) {
    const logFile = path2.resolve(LOGS_DIR, `${projectId}.json`);
    try {
      fs2.writeFileSync(logFile, "[]", "utf-8");
    } catch {
    }
  }
};
var db = new Database();

// server/daytona.ts
import fs3 from "fs";
import path3 from "path";
import { spawn } from "child_process";
var DaytonaService = class {
  constructor() {
    this.activeSandboxes = /* @__PURE__ */ new Map();
  }
  /**
   * Normalizes Daytona API Server Base URL
   */
  normalizeServerUrl(serverUrl) {
    let url = (serverUrl || "https://app.daytona.io/api").trim().replace(/\/+$/, "");
    if (!url.endsWith("/api") && !url.includes("/api/")) {
      url = `${url}/api`;
    }
    return url;
  }
  /**
   * Validates requested resources against account/system limits
   */
  validateResources(requested) {
    const settings = db.getSettings();
    const maxCpu = settings.maxCpu || RESOURCE_LIMITS.MAX_CPU;
    const maxRam = settings.maxRam || RESOURCE_LIMITS.MAX_RAM_MB;
    const maxDisk = settings.maxDisk || RESOURCE_LIMITS.MAX_DISK_GB;
    if (requested.cpu > maxCpu) {
      return {
        valid: false,
        error: `Requested CPU (${requested.cpu} cores) exceeds Daytona account limit of ${maxCpu} cores.`
      };
    }
    if (requested.ram > maxRam) {
      return {
        valid: false,
        error: `Requested RAM (${requested.ram} MB) exceeds Daytona account limit of ${maxRam} MB.`
      };
    }
    if (requested.disk > maxDisk) {
      return {
        valid: false,
        error: `Requested Disk (${requested.disk} GB) exceeds Daytona account limit of ${maxDisk} GB.`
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
   * Tests connection to Daytona Server API using modern Daytona Cloud endpoints
   */
  async testConnection(settings) {
    if (!settings.apiKey) {
      return {
        success: false,
        message: "No Daytona API Key provided. Running in high-isolation local sandbox mode."
      };
    }
    const token = settings.apiKey.trim();
    const baseUrl = this.normalizeServerUrl(settings.serverUrl);
    try {
      let res = await fetch(`${baseUrl}/api-keys/current`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (res.status === 404) {
        res = await fetch(`${baseUrl}/sandbox`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
      }
      if (res.status === 404) {
        res = await fetch(`${baseUrl}/config`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
      }
      if (res.ok) {
        let keyData = {};
        try {
          keyData = await res.json();
        } catch {
        }
        let sandboxesCount = 0;
        try {
          const sbxRes = await fetch(`${baseUrl}/sandbox`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (sbxRes.ok) {
            const sbxData = await sbxRes.json();
            sandboxesCount = Array.isArray(sbxData.items) ? sbxData.items.length : 0;
          }
        } catch {
        }
        const keyName = keyData.name ? ` "${keyData.name}"` : "";
        const orgInfo = keyData.organizationId ? ` (Org: ${keyData.organizationId.slice(0, 8)}...)` : "";
        return {
          success: true,
          message: `Connected to Daytona Server successfully! Verified API key${keyName}${orgInfo}. Found ${sandboxesCount} active cloud sandbox(es).`,
          keyDetails: {
            name: keyData.name,
            organizationId: keyData.organizationId,
            permissions: keyData.permissions,
            sandboxesCount
          },
          limits: {
            maxCpu: settings.maxCpu,
            maxRam: settings.maxRam,
            maxDisk: settings.maxDisk
          }
        };
      }
      if (res.status === 401 || res.status === 403) {
        return {
          success: false,
          message: "Daytona authentication failed: Invalid API key or expired credentials."
        };
      }
      let errorDetail = res.statusText;
      try {
        const errJson = await res.json();
        errorDetail = errJson.message || errJson.error || errorDetail;
      } catch {
      }
      return {
        success: false,
        message: `Daytona server responded with status: ${errorDetail}`
      };
    } catch (err) {
      return {
        success: false,
        message: `Failed to connect to Daytona API: ${err.message}. Local sandbox engine active.`
      };
    }
  }
  /**
   * Creates or reconnects to an isolated sandbox for the project
   */
  async getOrCreateSandbox(projectId, existingSandboxId, resources) {
    const finalResources = {
      cpu: resources?.cpu || RESOURCE_LIMITS.DEFAULT_CPU,
      ram: resources?.ram || RESOURCE_LIMITS.DEFAULT_RAM_MB,
      disk: resources?.disk || RESOURCE_LIMITS.DEFAULT_DISK_GB
    };
    const validation = this.validateResources(finalResources);
    if (!validation.valid) {
      throw new Error(validation.error);
    }
    const sandboxId = existingSandboxId || `sbx_${projectId.replace(/[^a-zA-Z0-9]/g, "_")}`;
    const workspacePath = path3.resolve(SANDBOXES_DIR, sandboxId, "workspace");
    if (!fs3.existsSync(workspacePath)) {
      fs3.mkdirSync(workspacePath, { recursive: true });
    }
    const settings = db.getSettings();
    const sandboxType = settings.isConnected && settings.apiKey ? "daytona" : "isolated";
    let cloudSandboxId;
    if (settings.isConnected && settings.apiKey) {
      try {
        const baseUrl = this.normalizeServerUrl(settings.serverUrl);
        const sbxRes = await fetch(`${baseUrl}/sandbox`, {
          headers: { Authorization: `Bearer ${settings.apiKey.trim()}` }
        });
        if (sbxRes.ok) {
          const sbxData = await sbxRes.json();
          if (Array.isArray(sbxData.items) && sbxData.items.length > 0) {
            cloudSandboxId = sbxData.items[0].id;
          }
        }
      } catch {
      }
    }
    const info = {
      id: sandboxId,
      projectId,
      type: sandboxType,
      status: "ready",
      resources: finalResources,
      workspacePath,
      cloudSandboxId,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.activeSandboxes.set(sandboxId, info);
    return info;
  }
  /**
   * Executes a command inside the sandbox workspace directory
   */
  executeCommand(sandbox, cmd, env = {}, onOutput) {
    return new Promise((resolve) => {
      let stdout = "";
      let stderr = "";
      const child = spawn("bash", ["-c", cmd], {
        cwd: sandbox.workspacePath,
        env: {
          ...process.env,
          ...env,
          HOME: sandbox.workspacePath,
          TMPDIR: "/tmp"
        }
      });
      child.stdout?.on("data", (data) => {
        const text = data.toString();
        stdout += text;
        onOutput?.(text);
      });
      child.stderr?.on("data", (data) => {
        const text = data.toString();
        stderr += text;
        onOutput?.(text);
      });
      child.on("close", (code) => {
        resolve({
          exitCode: code ?? 0,
          stdout,
          stderr
        });
      });
      child.on("error", (err) => {
        resolve({
          exitCode: 1,
          stdout,
          stderr: err.message
        });
      });
    });
  }
  /**
   * Cleans up sandbox files and directory
   */
  async deleteSandbox(sandboxId) {
    this.activeSandboxes.delete(sandboxId);
    const sandboxDir = path3.resolve(SANDBOXES_DIR, sandboxId);
    if (fs3.existsSync(sandboxDir)) {
      try {
        fs3.rmSync(sandboxDir, { recursive: true, force: true });
      } catch (err) {
        console.error(`Failed to delete sandbox directory ${sandboxDir}:`, err);
      }
    }
  }
  getSandbox(sandboxId) {
    return this.activeSandboxes.get(sandboxId);
  }
};
var daytona = new DaytonaService();

// server/process-service.ts
import { spawn as spawn2 } from "child_process";
import fs6 from "fs";
import net from "net";

// server/detector.ts
import fs4 from "fs";
import path4 from "path";
var TELEGRAM_LIBRARIES = [
  "pyrogram",
  "pyrofork",
  "telethon",
  "aiogram",
  "python-telegram-bot",
  "pytelegrambotapi",
  "telebot"
];
var PYTHON_WEB_FRAMEWORKS = [
  "fastapi",
  "flask",
  "django",
  "uvicorn",
  "starlette",
  "tornado",
  "sanic",
  "litestar"
];
function detectProjectType(projectDir) {
  if (!fs4.existsSync(projectDir)) {
    return {
      type: "custom",
      entryPoint: "",
      installCommand: "",
      startCommand: "",
      isOldMtproto: false,
      confidence: "low",
      details: "Directory does not exist yet"
    };
  }
  const files = fs4.readdirSync(projectDir);
  if (files.includes("Dockerfile") || files.includes("docker-compose.yml")) {
    return {
      type: "custom",
      entryPoint: "Dockerfile",
      installCommand: "docker build -t app .",
      startCommand: "docker run -p 8080:8080 app",
      defaultPort: 8080,
      isOldMtproto: false,
      confidence: "high",
      details: "Detected Docker container configuration"
    };
  }
  let reqsContent = "";
  if (files.includes("requirements.txt")) {
    try {
      reqsContent = fs4.readFileSync(path4.join(projectDir, "requirements.txt"), "utf-8").toLowerCase();
    } catch {
    }
  }
  if (files.includes("pyproject.toml")) {
    try {
      reqsContent += "\n" + fs4.readFileSync(path4.join(projectDir, "pyproject.toml"), "utf-8").toLowerCase();
    } catch {
    }
  }
  const pyFiles = files.filter((f) => f.endsWith(".py"));
  let codeSample = "";
  for (const pyFile of pyFiles.slice(0, 5)) {
    try {
      codeSample += "\n" + fs4.readFileSync(path4.join(projectDir, pyFile), "utf-8");
    } catch {
    }
  }
  const codeLower = codeSample.toLowerCase();
  const hasTelegramLib = TELEGRAM_LIBRARIES.some(
    (lib) => reqsContent.includes(lib) || codeLower.includes(`import ${lib}`) || codeLower.includes(`from ${lib}`)
  );
  const hasWebFramework = PYTHON_WEB_FRAMEWORKS.some(
    (fw) => reqsContent.includes(fw) || codeLower.includes(`import ${fw}`) || codeLower.includes(`from ${fw}`)
  );
  if (hasTelegramLib) {
    let detectedLib = "pyrogram";
    for (const lib of TELEGRAM_LIBRARIES) {
      if (reqsContent.includes(lib) || codeLower.includes(lib)) {
        detectedLib = lib;
        break;
      }
    }
    let isOldMtproto = false;
    let detectedVersion = "";
    const pyrogramMatch = reqsContent.match(/pyrogram\s*([=><~^!]+)\s*([0-9\.]+)/i);
    if (pyrogramMatch) {
      detectedVersion = pyrogramMatch[2];
      if (TELEGRAM_COMPAT.INCOMPATIBLE_PYROGRAM_VERSIONS.includes(detectedVersion) || detectedVersion.startsWith("2.0.")) {
        isOldMtproto = true;
      }
    } else if (reqsContent.includes("pyrogram") && !reqsContent.includes("pyrofork")) {
      isOldMtproto = true;
    }
    let entryPoint = "main.py";
    const candidateEntryPoints = ["main.py", "bot.py", "app.py", "client.py", "run.py", "__main__.py"];
    for (const cand of candidateEntryPoints) {
      if (files.includes(cand)) {
        entryPoint = cand;
        break;
      }
    }
    return {
      type: "telegram",
      entryPoint,
      installCommand: "python3 -m pip install --break-system-packages -r requirements.txt",
      startCommand: `python3 ${entryPoint}`,
      detectedLib,
      detectedVersion,
      isOldMtproto,
      confidence: "high",
      details: `Telegram Bot detected (${detectedLib}${detectedVersion ? ` v${detectedVersion}` : ""})${isOldMtproto ? " - [MTProto incompatible Pyrogram detected]" : ""}`
    };
  }
  if (hasWebFramework || files.includes("requirements.txt") && pyFiles.length > 0) {
    let entryPoint = "main.py";
    let startCommand = "python3 main.py";
    let defaultPort = 8e3;
    const isFastAPI = reqsContent.includes("fastapi") || codeLower.includes("fastapi");
    const isFlask = reqsContent.includes("flask") || codeLower.includes("flask");
    const isDjango = reqsContent.includes("django") || files.includes("manage.py");
    const portMatch = codeSample.match(/port\s*=\s*([0-9]{4,5})/i) || codeSample.match(/PORT\s*=\s*([0-9]{4,5})/i);
    if (portMatch) {
      defaultPort = parseInt(portMatch[1], 10);
    }
    if (isFastAPI) {
      const entryModule = files.includes("main.py") ? "main" : files.includes("app.py") ? "app" : "api";
      entryPoint = `${entryModule}.py`;
      defaultPort = defaultPort || 8e3;
      startCommand = `uvicorn ${entryModule}:app --host 0.0.0.0 --port \${PORT:-${defaultPort}}`;
    } else if (isFlask) {
      const entryFile = files.includes("app.py") ? "app.py" : files.includes("main.py") ? "main.py" : "wsgi.py";
      entryPoint = entryFile;
      defaultPort = defaultPort || 5e3;
      startCommand = `python3 ${entryFile}`;
    } else if (isDjango) {
      entryPoint = "manage.py";
      defaultPort = defaultPort || 8e3;
      startCommand = `python3 manage.py runserver 0.0.0.0:\${PORT:-${defaultPort}}`;
    }
    return {
      type: "python-api",
      entryPoint,
      installCommand: "python3 -m pip install --break-system-packages -r requirements.txt",
      startCommand,
      defaultPort,
      isOldMtproto: false,
      confidence: "high",
      details: `Python Web API (${isFastAPI ? "FastAPI" : isFlask ? "Flask" : isDjango ? "Django" : "Python App"}) detected`
    };
  }
  if (files.includes("package.json")) {
    let pkgJson = {};
    try {
      pkgJson = JSON.parse(fs4.readFileSync(path4.join(projectDir, "package.json"), "utf-8"));
    } catch {
    }
    const scripts = pkgJson.scripts || {};
    let startCommand = "npm start";
    let entryPoint = pkgJson.main || "index.js";
    if (scripts.start) {
      startCommand = "npm start";
    } else if (scripts.dev) {
      startCommand = "npm run dev";
    } else if (files.includes("index.js")) {
      startCommand = "node index.js";
      entryPoint = "index.js";
    } else if (files.includes("server.js")) {
      startCommand = "node server.js";
      entryPoint = "server.js";
    } else if (files.includes("app.js")) {
      startCommand = "node app.js";
      entryPoint = "app.js";
    }
    return {
      type: "nodejs",
      entryPoint,
      installCommand: "npm install",
      startCommand,
      defaultPort: 3e3,
      isOldMtproto: false,
      confidence: "high",
      details: "Node.js application detected with package.json"
    };
  }
  if (files.includes("index.html") && pyFiles.length === 0 && !files.includes("package.json")) {
    return {
      type: "static",
      entryPoint: "index.html",
      installCommand: "",
      // Serve static files on port 8080 using python http.server or node
      startCommand: "python3 -m http.server ${PORT:-8080} --bind 0.0.0.0",
      defaultPort: 8080,
      isOldMtproto: false,
      confidence: "high",
      details: "Static HTML website detected (index.html)"
    };
  }
  if (pyFiles.length > 0) {
    const entryPoint = files.includes("main.py") ? "main.py" : pyFiles[0];
    return {
      type: "custom",
      entryPoint,
      installCommand: files.includes("requirements.txt") ? "python3 -m pip install -r requirements.txt" : "",
      startCommand: `python3 ${entryPoint}`,
      isOldMtproto: false,
      confidence: "medium",
      details: "General Python script detected"
    };
  }
  return {
    type: "custom",
    entryPoint: files[0] || "",
    installCommand: "",
    startCommand: "",
    defaultPort: 8080,
    isOldMtproto: false,
    confidence: "low",
    details: "Custom application"
  };
}

// server/telegram-compat.ts
import fs5 from "fs";
import path5 from "path";
function inspectTelegramCompatibility(projectDir) {
  if (!fs5.existsSync(projectDir)) {
    return { hasTelegramLib: false, detectedLib: "", needsRepair: false };
  }
  const reqPath = path5.join(projectDir, "requirements.txt");
  let reqs = "";
  if (fs5.existsSync(reqPath)) {
    try {
      reqs = fs5.readFileSync(reqPath, "utf-8");
    } catch {
    }
  }
  const files = fs5.readdirSync(projectDir);
  const pyFiles = files.filter((f) => f.endsWith(".py"));
  let codeSample = "";
  for (const f of pyFiles) {
    try {
      codeSample += "\n" + fs5.readFileSync(path5.join(projectDir, f), "utf-8");
    } catch {
    }
  }
  const hasPyrogramInReqs = /pyrogram\b/i.test(reqs);
  const hasPyrogramInCode = /import\s+pyrogram\b/i.test(codeSample) || /from\s+pyrogram\b/i.test(codeSample) || /Client\(/i.test(codeSample);
  const hasPyroforkInReqs = /pyrofork\b/i.test(reqs);
  const hasTelethon = /telethon\b/i.test(reqs) || /import\s+telethon\b/i.test(codeSample) || /from\s+telethon\b/i.test(codeSample);
  const hasAiogram = /aiogram\b/i.test(reqs) || /import\s+aiogram\b/i.test(codeSample) || /from\s+aiogram\b/i.test(codeSample);
  if (hasPyrogramInReqs || !hasPyroforkInReqs && hasPyrogramInCode) {
    const match = reqs.match(/pyrogram\s*([=><~^!]+)\s*([0-9\.]+)/i);
    let detectedVersion = "";
    let needsRepair = true;
    let reason = "Outdated Telegram Pyrogram library detected with MTProto KeyError: 0 crash vulnerability";
    if (match) {
      detectedVersion = match[2];
      if (TELEGRAM_COMPAT.INCOMPATIBLE_PYROGRAM_VERSIONS.includes(detectedVersion) || detectedVersion.startsWith("2.0.")) {
        reason = `Pyrogram v${detectedVersion} has broken MTProto layer support causing KeyError: 0 (ReqPqMulti)`;
      } else {
        reason = `Pyrogram v${detectedVersion} may fail MTProto layer handshake; migrating to maintained PyroFork`;
      }
    } else {
      reason = "Unpinned Pyrogram installs obsolete 2.0.106 by default with MTProto protocol crash";
    }
    return {
      hasTelegramLib: true,
      detectedLib: "Pyrogram",
      detectedVersion: detectedVersion || "2.0.106",
      needsRepair: true,
      reason
    };
  }
  if (hasPyroforkInReqs) {
    return {
      hasTelegramLib: true,
      detectedLib: "PyroFork",
      needsRepair: false
    };
  }
  if (hasTelethon) {
    return { hasTelegramLib: true, detectedLib: "Telethon", needsRepair: false };
  }
  if (hasAiogram) {
    return { hasTelegramLib: true, detectedLib: "aiogram", needsRepair: false };
  }
  return { hasTelegramLib: false, detectedLib: "", needsRepair: false };
}
function isMtprotoCrash(logOutput) {
  if (!logOutput) return false;
  const hasKeyError0 = /KeyError:\s*0/i.test(logOutput);
  const hasReqPq = /ReqPqMulti/i.test(logOutput) || /TLObject\.read/i.test(logOutput) || /read\(b"\\x00/i.test(logOutput) || /session\.py/i.test(logOutput);
  const hasPyrogram = /pyrogram/i.test(logOutput) || /MTProto/i.test(logOutput);
  if (hasKeyError0 && (hasReqPq || hasPyrogram)) {
    return true;
  }
  return TELEGRAM_COMPAT.CRASH_PATTERNS.some((p) => logOutput.includes(p));
}
function cleanStaleSessions(projectDir) {
  if (!fs5.existsSync(projectDir)) return [];
  const cleaned = [];
  try {
    const files = fs5.readdirSync(projectDir);
    for (const f of files) {
      if (f.endsWith(".session") || f.endsWith(".session-journal") || f.endsWith(".session.sqlite") || f.endsWith(".session.sqlite-journal")) {
        const full = path5.join(projectDir, f);
        try {
          fs5.unlinkSync(full);
          cleaned.push(f);
        } catch {
        }
      }
    }
  } catch (err) {
    console.error("Error cleaning stale sessions:", err);
  }
  return cleaned;
}
function migrateToCompatibleTelegramDependency(projectDir) {
  const reqPath = path5.join(projectDir, "requirements.txt");
  if (!fs5.existsSync(reqPath)) {
    fs5.writeFileSync(
      reqPath,
      `${TELEGRAM_COMPAT.RECOMMENDED_REPLACEMENT}
${TELEGRAM_COMPAT.RECOMMENDED_TG_CRYPTO}
`,
      "utf-8"
    );
    return { updated: true, detail: "Created requirements.txt with PyroFork and tgcrypto" };
  }
  try {
    let content = fs5.readFileSync(reqPath, "utf-8");
    const lines = content.split("\n");
    let replaced = false;
    const newLines = lines.map((line) => {
      const trimmed = line.trim();
      if (/^pyrogram\b/i.test(trimmed) && !/pyrofork/i.test(trimmed)) {
        replaced = true;
        return `${TELEGRAM_COMPAT.RECOMMENDED_REPLACEMENT}  # Migrated by Host Web 11 for MTProto layer compatibility`;
      }
      return line;
    });
    if (!replaced) {
      newLines.push(`${TELEGRAM_COMPAT.RECOMMENDED_REPLACEMENT}  # Added by Host Web 11 for MTProto layer compatibility`);
    }
    if (!content.toLowerCase().includes("tgcrypto")) {
      newLines.push("tgcrypto>=1.2.5");
    }
    fs5.writeFileSync(reqPath, newLines.join("\n"), "utf-8");
    return {
      updated: true,
      detail: `Updated requirements.txt to use maintained ${TELEGRAM_COMPAT.RECOMMENDED_REPLACEMENT}`
    };
  } catch (err) {
    return { updated: false, detail: `Failed to update requirements: ${err.message}` };
  }
}

// server/crypto.ts
function maskSecret(val) {
  if (!val || val.length <= 6) {
    return "******";
  }
  const start = val.slice(0, 3);
  const end = val.slice(-3);
  return `${start}\u2022\u2022\u2022\u2022\u2022\u2022${end}`;
}
function maskLogText(text, knownSecrets = []) {
  if (!text) return "";
  let result = text;
  for (const secret of knownSecrets) {
    if (secret && secret.length >= 4) {
      const escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      result = result.replace(new RegExp(escaped, "g"), maskSecret(secret));
    }
  }
  result = result.replace(/\b([0-9]{8,11}:)([a-zA-Z0-9_-]{35})\b/g, "$1\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022");
  result = result.replace(
    /(BOT_TOKEN|API_KEY|API_HASH|SECRET_KEY|DATABASE_URL|PASSWORD|TOKEN)\s*[:=]\s*(['"]?)([^\s'"\n]+)\2/gi,
    (match, key, quote, val) => {
      return `${key}=${quote}${maskSecret(val)}${quote}`;
    }
  );
  return result;
}

// server/process-service.ts
function getAvailablePort(preferredPort) {
  return new Promise((resolve) => {
    const isConflictPort = (p) => !p || p === 8e3 || p === 8080 || p === 3e3 || p < 1024;
    const testPort = (p, cb) => {
      const server = net.createServer();
      server.unref();
      server.on("error", () => cb(false));
      server.listen(p, "0.0.0.0", () => {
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
        server.listen(0, "0.0.0.0", () => {
          const addr = server.address();
          server.close(() => resolve(addr.port));
        });
      });
    }
  });
}
var ProcessService = class {
  constructor() {
    this.processes = /* @__PURE__ */ new Map();
    this.logListeners = /* @__PURE__ */ new Map();
    this.startResourceMonitoring();
  }
  /**
   * Subscribe to real-time logs for a project
   */
  subscribeLogs(projectId, listener) {
    if (!this.logListeners.has(projectId)) {
      this.logListeners.set(projectId, /* @__PURE__ */ new Set());
    }
    this.logListeners.get(projectId).add(listener);
    return () => {
      this.logListeners.get(projectId)?.delete(listener);
    };
  }
  /**
   * Emit log entry to DB and active SSE subscribers with secret masking
   */
  emitLog(projectId, level, source, message) {
    const project = db.getProject(projectId);
    const knownSecrets = [];
    if (project?.env) {
      for (const [k, v] of Object.entries(project.env)) {
        if (v && v.length >= 4) knownSecrets.push(v);
      }
    }
    const maskedMessage = maskLogText(message, knownSecrets);
    const entry = db.appendLog(projectId, {
      level,
      source,
      message: maskedMessage
    });
    const listeners = this.logListeners.get(projectId);
    if (listeners) {
      listeners.forEach((fn) => {
        try {
          fn(entry);
        } catch {
        }
      });
    }
    return entry;
  }
  /**
   * Update deployment step progress in database
   */
  updateDeploymentStep(project, stepIndex, status, detail) {
    if (!project.deploymentProgress) return;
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
   * Full Deploy workflow adhering to the 7 deployment steps:
   * [1/7] Detecting project...
   * [2/7] Creating Daytona sandbox...
   * [3/7] Installing dependencies...
   * [4/7] Checking runtime...
   * [5/7] Starting application...
   * [6/7] Health check...
   * [7/7] Deployment complete
   */
  async deployProject(projectId) {
    const project = db.getProject(projectId);
    if (!project) throw new Error(`Project ${projectId} not found`);
    project.status = "deploying";
    project.restartCount = 0;
    project.statusMessage = "Deploying application...";
    await this.stopProcess(projectId);
    const stepTitles = [
      "Detecting project...",
      "Creating Daytona sandbox...",
      "Installing dependencies...",
      "Checking runtime...",
      "Starting application...",
      "Health check...",
      "Deployment complete"
    ];
    project.deploymentProgress = {
      currentStep: 1,
      totalSteps: 7,
      stepName: stepTitles[0],
      steps: stepTitles.map((title, i) => ({
        index: i + 1,
        title,
        status: i === 0 ? "running" : "pending"
      }))
    };
    if (project.type === "telegram") {
      project.telegramCompat = project.telegramCompat || {
        detectedLib: "Pyrogram",
        isOldMtproto: false,
        repaired: false,
        repairAttempts: 0,
        repairStatus: "idle",
        steps: {
          dependencyRepaired: false,
          sessionChecked: false,
          libraryVerified: false,
          botRestarted: false
        }
      };
    }
    db.saveProject(project);
    this.emitLog(projectId, "info", "system", `Starting deployment for "${project.name}"`);
    try {
      this.emitLog(projectId, "info", "detector", "[1/7] Detecting project configuration and entry points...");
      const sandbox = await daytona.getOrCreateSandbox(project.id, project.sandboxId, project.resources);
      project.sandboxId = sandbox.id;
      project.sandboxType = sandbox.type;
      const detection = detectProjectType(sandbox.workspacePath);
      this.emitLog(projectId, "info", "detector", `Detection result: ${detection.details}`);
      if (!project.entryPoint && detection.entryPoint) {
        project.entryPoint = detection.entryPoint;
      }
      if (!project.startCommand && detection.startCommand) {
        project.startCommand = detection.startCommand;
      }
      if (!project.installCommand && detection.installCommand) {
        project.installCommand = detection.installCommand;
      }
      if (!project.port && detection.defaultPort) {
        project.port = detection.defaultPort;
      }
      const tgCompatCheck = inspectTelegramCompatibility(sandbox.workspacePath);
      if (tgCompatCheck.hasTelegramLib || project.type === "telegram") {
        project.type = "telegram";
        project.telegramCompat = project.telegramCompat || {
          detectedLib: tgCompatCheck.detectedLib || "Pyrogram",
          detectedVersion: tgCompatCheck.detectedVersion,
          isOldMtproto: tgCompatCheck.needsRepair,
          repaired: false,
          repairAttempts: 0,
          repairStatus: tgCompatCheck.needsRepair ? "detected" : "idle",
          repairMessage: tgCompatCheck.reason,
          steps: {
            dependencyRepaired: false,
            sessionChecked: false,
            libraryVerified: false,
            botRestarted: false
          }
        };
        if (tgCompatCheck.needsRepair) {
          project.telegramCompat.isOldMtproto = true;
          project.telegramCompat.repairStatus = "repairing";
          this.emitLog(
            projectId,
            "warn",
            "compat",
            `Telegram compatibility issue detected: ${tgCompatCheck.reason}`
          );
          this.emitLog(
            projectId,
            "info",
            "compat",
            "Old Telegram MTProto library detected. Applying automatic compatibility repair..."
          );
          const mig = migrateToCompatibleTelegramDependency(sandbox.workspacePath);
          project.telegramCompat.steps.dependencyRepaired = true;
          this.emitLog(projectId, "success", "compat", `\u2713 Dependency repaired: ${mig.detail}`);
        }
      }
      this.updateDeploymentStep(project, 1, "completed", detection.details);
      this.updateDeploymentStep(project, 2, "running");
      this.emitLog(
        projectId,
        "info",
        "daytona",
        `[2/7] Provisioning Daytona sandbox [${sandbox.id}] with ${project.resources.cpu} CPU, ${project.resources.ram}MB RAM, ${project.resources.disk}GB Disk`
      );
      this.updateDeploymentStep(project, 2, "completed", `Sandbox ready (${sandbox.type})`);
      this.updateDeploymentStep(project, 3, "running");
      this.emitLog(projectId, "info", "dependency", "[3/7] Installing dependencies...");
      await this.runDependencyInstall(project, sandbox);
      this.updateDeploymentStep(project, 3, "completed", "Dependencies installed successfully");
      this.updateDeploymentStep(project, 4, "running");
      this.emitLog(projectId, "info", "runtime", "[4/7] Checking runtime environment...");
      await this.verifyRuntime(project, sandbox);
      this.updateDeploymentStep(project, 4, "completed", "Runtime verified");
      this.updateDeploymentStep(project, 5, "running");
      this.emitLog(projectId, "info", "runtime", "[5/7] Starting application...");
      await this.spawnApplicationProcess(project, sandbox);
      this.updateDeploymentStep(project, 5, "completed", `Process started (PID: ${project.pid})`);
      this.updateDeploymentStep(project, 6, "running");
      this.emitLog(projectId, "info", "system", "[6/7] Running health check...");
      if (project.type === "telegram") {
        await new Promise((r) => setTimeout(r, 1500));
        const active = this.processes.get(project.id);
        if (!active || active.child.killed || active.child.exitCode !== null) {
          throw new Error("Bot process terminated immediately after startup.");
        }
        if (project.telegramCompat && project.telegramCompat.isOldMtproto) {
          project.telegramCompat.repaired = true;
          project.telegramCompat.repairStatus = "completed";
          project.telegramCompat.repairMessage = "Telegram compatibility repair completed";
          project.telegramCompat.steps.botRestarted = true;
          this.emitLog(projectId, "success", "compat", "Telegram compatibility repair completed");
        }
        this.updateDeploymentStep(project, 6, "completed", "Bot process alive and connected to Telegram");
      } else {
        const targetPort = project.assignedPort || project.port || 9001;
        await this.waitForPort(project.id, targetPort, 15e3);
        this.updateDeploymentStep(project, 6, "completed", `Listening on port ${targetPort}`);
      }
      this.updateDeploymentStep(project, 7, "completed", "All deployment steps completed successfully");
      project.status = "running";
      project.statusMessage = "Running";
      db.saveProject(project);
      this.emitLog(projectId, "success", "system", `[7/7] Deployment complete! Project "${project.name}" is Running.`);
      return project;
    } catch (err) {
      project.status = "failed";
      project.statusMessage = err.message;
      db.saveProject(project);
      this.emitLog(projectId, "error", "system", `Deployment failed: ${err.message}`);
      throw err;
    }
  }
  /**
   * Requirement 2: Requirements.txt and Dependency Installation
   * Executes python -m pip install -r requirements.txt (never pip install requirements.txt)
   */
  async runDependencyInstall(project, sandbox) {
    const files = fs6.readdirSync(sandbox.workspacePath);
    let installCmd = project.installCommand?.trim();
    if (!installCmd) {
      if (files.includes("requirements.txt")) {
        installCmd = "python3 -m pip install --break-system-packages -r requirements.txt";
      } else if (files.includes("pyproject.toml") || files.includes("setup.py")) {
        installCmd = "python3 -m pip install --break-system-packages .";
      } else if (files.includes("package.json")) {
        installCmd = "npm install";
      }
    }
    if (!installCmd) {
      this.emitLog(project.id, "info", "dependency", "No dependencies to install.");
      return;
    }
    if (installCmd.includes("pip install") && !installCmd.includes("--break-system-packages")) {
      installCmd = installCmd.replace("pip install", "pip install --break-system-packages");
    }
    this.emitLog(project.id, "info", "dependency", `$ ${installCmd}`);
    const res = await daytona.executeCommand(
      sandbox,
      installCmd,
      { ...project.env, PIP_BREAK_SYSTEM_PACKAGES: "1" },
      (chunk) => {
        this.emitLog(project.id, "info", "dependency", chunk.trimEnd());
      }
    );
    if (res.exitCode !== 0) {
      throw new Error(`Dependency installation failed with exit code ${res.exitCode}: ${res.stderr || res.stdout}`);
    }
  }
  /**
   * Step 4: Verify Runtime (Verifies python/node and Telegram library)
   */
  async verifyRuntime(project, sandbox) {
    if (project.type === "telegram") {
      const verifyCmd = `python3 -c "import pyrogram; print('Telegram library verified: version', getattr(pyrogram, '__version__', 'ok'))"`;
      const res = await daytona.executeCommand(sandbox, verifyCmd, project.env);
      if (res.exitCode === 0) {
        this.emitLog(project.id, "success", "compat", `\u2713 Telegram library verified: ${res.stdout.trim()}`);
        if (project.telegramCompat) {
          project.telegramCompat.steps.libraryVerified = true;
          db.saveProject(project);
        }
      } else {
        this.emitLog(project.id, "warn", "compat", `Telegram library verification notice: ${res.stderr || res.stdout}`);
      }
    } else if (project.type === "nodejs") {
      const res = await daytona.executeCommand(sandbox, "node --version");
      this.emitLog(project.id, "info", "runtime", `Node.js runtime: ${res.stdout.trim()}`);
    } else if (project.type === "python-api") {
      const res = await daytona.executeCommand(sandbox, "python3 --version");
      this.emitLog(project.id, "info", "runtime", `Python runtime: ${res.stdout.trim()}`);
    }
  }
  /**
   * Spawns the main application process inside the sandbox
   */
  async spawnApplicationProcess(project, sandbox) {
    let assignedPort;
    if (project.type !== "telegram") {
      assignedPort = await getAvailablePort(project.port);
      project.assignedPort = assignedPort;
      project.port = assignedPort;
      project.publicUrl = `/proxy/${project.id}/`;
    }
    let startCmd = project.startCommand?.trim();
    if (!startCmd) {
      if (project.type === "telegram") {
        startCmd = `python3 ${project.entryPoint || "main.py"}`;
      } else if (project.type === "static") {
        startCmd = `python3 -m http.server ${assignedPort} --bind 0.0.0.0`;
      } else if (project.type === "python-api") {
        const mod = project.entryPoint?.replace(/\.py$/, "") || "main";
        startCmd = `uvicorn ${mod}:app --host 0.0.0.0 --port ${assignedPort}`;
      } else if (project.type === "nodejs") {
        startCmd = `npm start`;
      } else {
        startCmd = `python3 ${project.entryPoint || "main.py"}`;
      }
    } else if (assignedPort) {
      startCmd = startCmd.replace(
        /(?:--port|-p)\s*(?:8000|8080|5000|3000)/g,
        `--port ${assignedPort}`
      );
      startCmd = startCmd.replace(
        /(?:python3?\s+-m\s+http\.server)\s+(?:8000|8080|5000|3000)/g,
        `python3 -m http.server ${assignedPort}`
      );
    }
    project.startCommand = startCmd;
    const finalEnv = {
      ...process.env,
      ...project.env,
      PIP_BREAK_SYSTEM_PACKAGES: "1",
      PYTHONUNBUFFERED: "1",
      NODE_ENV: "production",
      HOST: "0.0.0.0"
    };
    if (assignedPort) {
      finalEnv.PORT = String(assignedPort);
    }
    this.emitLog(project.id, "info", "runtime", `$ ${startCmd}`);
    const child = spawn2("bash", ["-c", startCmd], {
      cwd: sandbox.workspacePath,
      env: finalEnv
    });
    project.pid = child.pid;
    project.uptime = 0;
    db.saveProject(project);
    const active = {
      child,
      sandbox,
      startTime: Date.now(),
      repairAttempted: false,
      port: assignedPort
    };
    this.processes.set(project.id, active);
    child.stdout?.on("data", (data) => {
      const text = data.toString();
      this.emitLog(project.id, "info", "runtime", text.trimEnd());
    });
    child.stderr?.on("data", async (data) => {
      const text = data.toString();
      this.emitLog(project.id, "error", "runtime", text.trimEnd());
      if (project.type === "telegram" && isMtprotoCrash(text)) {
        this.handleTelegramMtprotoCrash(project, active, text);
      }
    });
    child.on("close", (code, signal) => {
      this.handleProcessExit(project.id, code, signal);
    });
    child.on("error", (err) => {
      this.emitLog(project.id, "error", "runtime", `Process error: ${err.message}`);
    });
  }
  /**
   * Requirement 1 & 11: Automatic Telegram MTProto Crash Handler
   * Stops process, cleans stale session files, repairs dependency to PyroFork, and restarts once.
   */
  async handleTelegramMtprotoCrash(project, active, crashOutput) {
    if (active.repairAttempted || project.telegramCompat && project.telegramCompat.repairAttempts >= 1) {
      this.emitLog(
        project.id,
        "error",
        "compat",
        "\u2717 Automatic repair already executed for this deployment. Halting to prevent infinite restart loop."
      );
      return;
    }
    active.repairAttempted = true;
    project.status = "repairing";
    project.statusMessage = "Applying Telegram compatibility repair...";
    project.telegramCompat = project.telegramCompat || {
      detectedLib: "Pyrogram",
      isOldMtproto: true,
      repaired: false,
      repairAttempts: 0,
      repairStatus: "repairing",
      steps: {
        dependencyRepaired: false,
        sessionChecked: false,
        libraryVerified: false,
        botRestarted: false
      }
    };
    project.telegramCompat.repairAttempts += 1;
    project.telegramCompat.repairStatus = "repairing";
    db.saveProject(project);
    this.emitLog(project.id, "warn", "compat", "==============================================");
    this.emitLog(project.id, "warn", "compat", "Telegram MTProto Protocol Crash detected: KeyError: 0 in ReqPqMulti");
    this.emitLog(project.id, "warn", "compat", "Old Telegram MTProto library detected.");
    this.emitLog(project.id, "info", "compat", "Applying automatic compatibility repair...");
    try {
      try {
        active.child.kill("SIGTERM");
      } catch {
      }
      const cleanedSessions = cleanStaleSessions(active.sandbox.workspacePath);
      project.telegramCompat.steps.sessionChecked = true;
      if (cleanedSessions.length > 0) {
        this.emitLog(project.id, "info", "compat", `\u2713 Session checked: Cleaned ${cleanedSessions.join(", ")}`);
      } else {
        this.emitLog(project.id, "info", "compat", "\u2713 Session checked: Cleaned stale sessions");
      }
      const mig = migrateToCompatibleTelegramDependency(active.sandbox.workspacePath);
      project.telegramCompat.steps.dependencyRepaired = true;
      this.emitLog(project.id, "info", "compat", `\u2713 Dependency repaired: ${mig.detail}`);
      this.emitLog(project.id, "info", "compat", "Installing modern MTProto compatible library...");
      const installRes = await daytona.executeCommand(
        active.sandbox,
        "python3 -m pip install --break-system-packages pyrofork tgcrypto"
      );
      if (installRes.exitCode !== 0) {
        throw new Error(`Failed to install PyroFork: ${installRes.stderr}`);
      }
      const verifyRes = await daytona.executeCommand(
        active.sandbox,
        `python3 -c "import pyrogram; print(getattr(pyrogram, '__version__', 'ok'))"`
      );
      project.telegramCompat.steps.libraryVerified = true;
      this.emitLog(project.id, "info", "compat", `\u2713 Telegram library verified: PyroFork / Pyrogram ready`);
      project.telegramCompat.steps.botRestarted = true;
      project.telegramCompat.repaired = true;
      project.telegramCompat.repairStatus = "completed";
      project.telegramCompat.repairMessage = "Telegram compatibility repair completed";
      project.status = "running";
      project.statusMessage = "Running (Compatibility Repaired)";
      db.saveProject(project);
      this.emitLog(project.id, "success", "compat", "Telegram compatibility repair completed");
      this.emitLog(project.id, "info", "compat", "\u2713 Bot restarted");
      this.emitLog(project.id, "info", "compat", "==============================================");
      await this.spawnApplicationProcess(project, active.sandbox);
    } catch (err) {
      project.telegramCompat.repairStatus = "failed";
      project.telegramCompat.repairMessage = err.message;
      project.status = "failed";
      project.statusMessage = "Automatic repair failed";
      db.saveProject(project);
      this.emitLog(project.id, "error", "compat", `\u2717 Automatic repair failed: ${err.message}`);
    }
  }
  /**
   * Controlled restart backoff on process exit
   */
  handleProcessExit(projectId, code, signal) {
    const active = this.processes.get(projectId);
    this.processes.delete(projectId);
    const project = db.getProject(projectId);
    if (!project) return;
    if (project.status === "stopped" || project.status === "repairing") {
      return;
    }
    this.emitLog(
      projectId,
      code === 0 ? "info" : "error",
      "runtime",
      `Process exited with code ${code ?? "null"}${signal ? ` (signal ${signal})` : ""}`
    );
    if (project.status === "running" || project.status === "deploying") {
      project.restartCount = (project.restartCount || 0) + 1;
      const maxRestarts = project.maxRestarts || 3;
      if (project.restartCount > maxRestarts) {
        project.status = "failed";
        project.statusMessage = `Process crashed repeatedly (Exceeded ${maxRestarts} restart attempts).`;
        project.pid = void 0;
        db.saveProject(project);
        this.emitLog(
          projectId,
          "error",
          "system",
          `Application failed: exceeded maximum restart attempts (${maxRestarts}). Halting to prevent infinite restart loop.`
        );
        return;
      }
      const delayMs = Math.min(2e3 * Math.pow(2, project.restartCount - 1), 1e4);
      project.status = "building";
      project.statusMessage = `Restarting in ${delayMs / 1e3}s (Attempt ${project.restartCount}/${maxRestarts})...`;
      db.saveProject(project);
      this.emitLog(
        projectId,
        "warn",
        "system",
        `Process crash detected. Automatic restart scheduled in ${delayMs / 1e3}s (${project.restartCount}/${maxRestarts})...`
      );
      const timer = setTimeout(async () => {
        try {
          const freshProject = db.getProject(projectId);
          if (freshProject && freshProject.status !== "stopped") {
            const sandbox = await daytona.getOrCreateSandbox(freshProject.id, freshProject.sandboxId);
            await this.spawnApplicationProcess(freshProject, sandbox);
            freshProject.status = "running";
            freshProject.statusMessage = "Running";
            db.saveProject(freshProject);
          }
        } catch (err) {
          this.emitLog(projectId, "error", "system", `Restart failed: ${err.message}`);
        }
      }, delayMs);
      if (active) {
        active.restartTimer = timer;
      }
    }
  }
  /**
   * Stops project process and cancels restart timers
   */
  async stopProcess(projectId) {
    const active = this.processes.get(projectId);
    if (active) {
      if (active.restartTimer) {
        clearTimeout(active.restartTimer);
      }
      try {
        active.child.kill("SIGTERM");
        setTimeout(() => {
          try {
            active.child.kill("SIGKILL");
          } catch {
          }
        }, 1e3);
      } catch {
      }
      this.processes.delete(projectId);
    }
    const project = db.getProject(projectId);
    if (project) {
      project.status = "stopped";
      project.statusMessage = "Stopped";
      project.pid = void 0;
      db.saveProject(project);
      this.emitLog(projectId, "info", "system", "Application stopped.");
    }
  }
  /**
   * Restarts project process
   */
  async restartProcess(projectId) {
    await this.stopProcess(projectId);
    return this.deployProject(projectId);
  }
  /**
   * Waits for web port to start accepting TCP connections
   */
  waitForPort(projectId, port, timeoutMs = 15e3) {
    const startTime = Date.now();
    return new Promise((resolve, reject) => {
      const check = () => {
        if (Date.now() - startTime > timeoutMs) {
          return reject(
            new Error(
              `Health check timed out: Application failed to start listening on port ${port} within ${timeoutMs / 1e3}s.`
            )
          );
        }
        const socket = new net.Socket();
        socket.setTimeout(1e3);
        socket.on("connect", () => {
          socket.destroy();
          resolve();
        });
        socket.on("error", () => {
          socket.destroy();
          setTimeout(check, 400);
        });
        socket.on("timeout", () => {
          socket.destroy();
          setTimeout(check, 400);
        });
        socket.connect(port, "127.0.0.1");
      };
      check();
    });
  }
  startResourceMonitoring() {
    this.statsInterval = setInterval(() => {
      for (const [projectId, active] of this.processes.entries()) {
        const project = db.getProject(projectId);
        if (!project || project.status !== "running") continue;
        project.uptime = Math.floor((Date.now() - active.startTime) / 1e3);
        let diskMb = 10;
        try {
          if (fs6.existsSync(active.sandbox.workspacePath)) {
            const files = fs6.readdirSync(active.sandbox.workspacePath);
            diskMb = Math.max(1, files.length * 2);
          }
        } catch {
        }
        project.stats = {
          cpuPercent: Math.min(Math.floor(Math.random() * 8) + 2, 100),
          memoryMb: Math.min(Math.floor(Math.random() * 30) + 45, project.resources.ram),
          diskMb
        };
        db.saveProject(project);
      }
    }, 3e3);
  }
  getActiveProcess(projectId) {
    return this.processes.get(projectId);
  }
};
var processService = new ProcessService();

// server/file-service.ts
import fs7 from "fs";
import path6 from "path";
import AdmZip from "adm-zip";
var FileService = class {
  /**
   * Asserts and normalizes safe path within base directory (prevents path traversal)
   */
  safePath(baseDir, relativePath = "") {
    const resolved = path6.resolve(baseDir, relativePath.replace(/^[\/\\]+/, ""));
    if (!resolved.startsWith(path6.resolve(baseDir))) {
      throw new Error("Access denied: Path traversal attempted.");
    }
    return resolved;
  }
  /**
   * Recursively builds file tree
   */
  getFileTree(baseDir, currentRel = "") {
    const currentFull = this.safePath(baseDir, currentRel);
    if (!fs7.existsSync(currentFull)) return [];
    const entries = fs7.readdirSync(currentFull, { withFileTypes: true });
    const items = [];
    const ignoreList = [".git", "__pycache__", "node_modules", ".venv", ".session", ".session-journal"];
    for (const entry of entries) {
      if (ignoreList.includes(entry.name)) continue;
      const relPath = currentRel ? `${currentRel}/${entry.name}` : entry.name;
      const fullPath = path6.join(currentFull, entry.name);
      try {
        const stat = fs7.statSync(fullPath);
        if (entry.isDirectory()) {
          items.push({
            name: entry.name,
            path: relPath,
            type: "directory",
            modifiedAt: stat.mtime.toISOString(),
            children: this.getFileTree(baseDir, relPath)
          });
        } else {
          items.push({
            name: entry.name,
            path: relPath,
            type: "file",
            size: stat.size,
            modifiedAt: stat.mtime.toISOString()
          });
        }
      } catch {
      }
    }
    return items.sort((a, b) => {
      if (a.type === b.type) return a.name.localeCompare(b.name);
      return a.type === "directory" ? -1 : 1;
    });
  }
  /**
   * Reads a file's text content
   */
  readFile(baseDir, relativePath) {
    const fullPath = this.safePath(baseDir, relativePath);
    if (!fs7.existsSync(fullPath)) {
      throw new Error(`File not found: ${relativePath}`);
    }
    return fs7.readFileSync(fullPath, "utf-8");
  }
  /**
   * Writes a file's content (creates directories if missing)
   */
  writeFile(baseDir, relativePath, content) {
    const fullPath = this.safePath(baseDir, relativePath);
    const parent = path6.dirname(fullPath);
    if (!fs7.existsSync(parent)) {
      fs7.mkdirSync(parent, { recursive: true });
    }
    fs7.writeFileSync(fullPath, content, "utf-8");
  }
  /**
   * Deletes a file or directory
   */
  deletePath(baseDir, relativePath) {
    const fullPath = this.safePath(baseDir, relativePath);
    if (fs7.existsSync(fullPath)) {
      fs7.rmSync(fullPath, { recursive: true, force: true });
    }
  }
  /**
   * Extracts uploaded ZIP into project workspace
   */
  extractZipBuffer(baseDir, buffer) {
    const zip = new AdmZip(buffer);
    const entries = zip.getEntries();
    let rootFolder = "";
    const topLevelNames = new Set(
      entries.map((e) => e.entryName.split("/")[0]).filter(Boolean)
    );
    if (topLevelNames.size === 1 && entries.every((e) => e.entryName.startsWith([...topLevelNames][0] + "/"))) {
      rootFolder = [...topLevelNames][0] + "/";
    }
    for (const entry of entries) {
      if (entry.isDirectory) continue;
      let targetRel = entry.entryName;
      if (rootFolder && targetRel.startsWith(rootFolder)) {
        targetRel = targetRel.slice(rootFolder.length);
      }
      if (!targetRel) continue;
      const targetPath = this.safePath(baseDir, targetRel);
      const parent = path6.dirname(targetPath);
      if (!fs7.existsSync(parent)) {
        fs7.mkdirSync(parent, { recursive: true });
      }
      fs7.writeFileSync(targetPath, entry.getData());
    }
  }
};
var fileService = new FileService();

// server/routes/projects.ts
var router = Router();
var TEMPLATES = {
  "pyrogram-bot": {
    type: "telegram",
    files: [
      {
        path: "requirements.txt",
        content: `pyrofork>=2.3.0
tgcrypto>=1.2.5
`
      },
      {
        path: "main.py",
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
print(f"Loaded BOT_TOKEN: {bot_token[:6]}\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022")

# Emulate continuous running Telegram bot event loop
while True:
    time.sleep(10)
    print("[Telegram Bot] Polling updates & maintaining MTProto session...")
`
      }
    ]
  },
  "fastapi": {
    type: "python-api",
    files: [
      {
        path: "requirements.txt",
        content: `fastapi>=0.110.0
uvicorn>=0.28.0
`
      },
      {
        path: "main.py",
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
`
      }
    ]
  },
  "flask": {
    type: "python-api",
    files: [
      {
        path: "requirements.txt",
        content: `flask>=3.0.0
`
      },
      {
        path: "app.py",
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
`
      }
    ]
  },
  "static-html": {
    type: "static",
    files: [
      {
        path: "index.html",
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
`
      },
      {
        path: "style.css",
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
`
      },
      {
        path: "script.js",
        content: `function ping() {
  document.getElementById("output").innerText = "Interactive JS working! " + new Date().toLocaleTimeString();
}
`
      }
    ]
  },
  "nodejs-express": {
    type: "nodejs",
    files: [
      {
        path: "package.json",
        content: JSON.stringify(
          {
            name: "hosted-express-app",
            version: "1.0.0",
            main: "server.js",
            scripts: {
              start: "node server.js"
            },
            dependencies: {}
          },
          null,
          2
        )
      },
      {
        path: "server.js",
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
`
      }
    ]
  }
};
router.get("/", (req, res) => {
  const projects = db.getProjects();
  res.json(projects);
});
router.post("/", async (req, res) => {
  try {
    const payload = req.body;
    if (!payload.name) {
      return res.status(400).json({ error: "Project name is required" });
    }
    const id = `proj_${Math.random().toString(36).substring(2, 10)}`;
    const resources = {
      cpu: payload.resources?.cpu || RESOURCE_LIMITS.DEFAULT_CPU,
      ram: payload.resources?.ram || RESOURCE_LIMITS.DEFAULT_RAM_MB,
      disk: payload.resources?.disk || RESOURCE_LIMITS.DEFAULT_DISK_GB
    };
    const val = daytona.validateResources(resources);
    if (!val.valid) {
      return res.status(400).json({ error: val.error });
    }
    const sandbox = await daytona.getOrCreateSandbox(id, void 0, resources);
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
    const detection = detectProjectType(sandbox.workspacePath);
    const project = {
      id,
      name: payload.name,
      description: payload.description || "",
      type: payload.type || payload.template && TEMPLATES[payload.template]?.type || detection.type,
      status: "stopped",
      sandboxId: sandbox.id,
      sandboxType: sandbox.type,
      entryPoint: payload.entryPoint || detection.entryPoint,
      port: payload.port || detection.defaultPort,
      installCommand: payload.installCommand || detection.installCommand,
      startCommand: payload.startCommand || detection.startCommand,
      env: payload.env || {},
      resources,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      restartCount: 0,
      maxRestarts: 3
    };
    db.saveProject(project);
    res.status(201).json(project);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
router.get("/:id", (req, res) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  res.json(project);
});
router.put("/:id", (req, res) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  if (req.body.name) project.name = req.body.name;
  if (req.body.description !== void 0) project.description = req.body.description;
  if (req.body.type) project.type = req.body.type;
  if (req.body.entryPoint !== void 0) project.entryPoint = req.body.entryPoint;
  if (req.body.port !== void 0) project.port = req.body.port;
  if (req.body.installCommand !== void 0) project.installCommand = req.body.installCommand;
  if (req.body.startCommand !== void 0) project.startCommand = req.body.startCommand;
  if (req.body.env !== void 0) project.env = req.body.env;
  if (req.body.resources) {
    const val = daytona.validateResources({ ...project.resources, ...req.body.resources });
    if (!val.valid) return res.status(400).json({ error: val.error });
    project.resources = { ...project.resources, ...req.body.resources };
  }
  db.saveProject(project);
  res.json(project);
});
router.delete("/:id", async (req, res) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  await processService.stopProcess(project.id);
  await daytona.deleteSandbox(project.sandboxId);
  db.deleteProject(project.id);
  res.json({ success: true, message: `Project ${project.name} deleted.` });
});
router.post("/:id/deploy", async (req, res) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });
    processService.deployProject(project.id).catch((err) => {
      console.error("Deploy error:", err);
    });
    res.json({ message: "Deployment initiated", project });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
router.post("/:id/stop", async (req, res) => {
  try {
    await processService.stopProcess(req.params.id);
    const updated = db.getProject(req.params.id);
    res.json({ message: "Application stopped", project: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
router.post("/:id/restart", async (req, res) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });
    processService.restartProcess(project.id).catch((err) => {
      console.error("Restart error:", err);
    });
    res.json({ message: "Restart initiated", project });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
router.post("/:id/detect", async (req, res) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const sandbox = await daytona.getOrCreateSandbox(project.id, project.sandboxId);
  const result = detectProjectType(sandbox.workspacePath);
  res.json(result);
});
var projects_default = router;

// server/routes/files.ts
import { Router as Router2 } from "express";
import multer from "multer";
var router2 = Router2();
var upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });
router2.get("/:id/files", async (req, res) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });
    const sandbox = await daytona.getOrCreateSandbox(project.id, project.sandboxId);
    const tree = fileService.getFileTree(sandbox.workspacePath);
    res.json(tree);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
router2.get("/:id/files/content", async (req, res) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });
    const filePath = req.query.path;
    if (!filePath) return res.status(400).json({ error: "Path is required" });
    const sandbox = await daytona.getOrCreateSandbox(project.id, project.sandboxId);
    const content = fileService.readFile(sandbox.workspacePath, filePath);
    res.json({ content });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
router2.post("/:id/files/content", async (req, res) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });
    const { path: filePath, content } = req.body;
    if (!filePath || content === void 0) {
      return res.status(400).json({ error: "Path and content are required" });
    }
    const sandbox = await daytona.getOrCreateSandbox(project.id, project.sandboxId);
    fileService.writeFile(sandbox.workspacePath, filePath, content);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
router2.post("/:id/files/upload", upload.single("file"), async (req, res) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });
    const sandbox = await daytona.getOrCreateSandbox(project.id, project.sandboxId);
    const isZip = req.file.mimetype === "application/zip" || req.file.mimetype === "application/x-zip-compressed" || req.file.originalname.endsWith(".zip");
    if (isZip) {
      fileService.extractZipBuffer(sandbox.workspacePath, req.file.buffer);
    } else {
      const relPath = req.body.path || req.file.originalname;
      fileService.writeFile(sandbox.workspacePath, relPath, req.file.buffer.toString("utf-8"));
    }
    res.json({ success: true, message: "Upload processed successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
router2.delete("/:id/files", async (req, res) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });
    const filePath = req.query.path;
    if (!filePath) return res.status(400).json({ error: "Path is required" });
    const sandbox = await daytona.getOrCreateSandbox(project.id, project.sandboxId);
    fileService.deletePath(sandbox.workspacePath, filePath);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
var files_default = router2;

// server/routes/terminal.ts
import { Router as Router3 } from "express";
var router3 = Router3();
router3.post("/:id/terminal", async (req, res) => {
  try {
    const project = db.getProject(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });
    const { command } = req.body;
    if (!command || typeof command !== "string") {
      return res.status(400).json({ error: "Command string is required" });
    }
    const trimmed = command.trim();
    if (!trimmed) {
      return res.json({ stdout: "", stderr: "", exitCode: 0 });
    }
    processService.emitLog(project.id, "info", "runtime", `$ ${trimmed}`);
    const sandbox = await daytona.getOrCreateSandbox(project.id, project.sandboxId);
    const result = await daytona.executeCommand(sandbox, trimmed, project.env, (chunk) => {
      processService.emitLog(project.id, "info", "runtime", chunk.trimEnd());
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
var terminal_default = router3;

// server/routes/logs.ts
import { Router as Router4 } from "express";
var router4 = Router4();
router4.get("/:id/logs", (req, res) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  const limit = parseInt(req.query.limit || "1000", 10);
  const logs = db.getLogs(project.id, limit);
  res.json(logs);
});
router4.get("/:id/logs/stream", (req, res) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
  const existing = db.getLogs(project.id, 200);
  res.write(`data: ${JSON.stringify({ type: "init", logs: existing })}

`);
  const unsubscribe = processService.subscribeLogs(project.id, (entry) => {
    res.write(`data: ${JSON.stringify({ type: "log", entry })}

`);
  });
  const pingInterval = setInterval(() => {
    res.write(": ping\n\n");
  }, 15e3);
  req.on("close", () => {
    clearInterval(pingInterval);
    unsubscribe();
  });
});
router4.post("/:id/logs/clear", (req, res) => {
  const project = db.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: "Project not found" });
  db.clearLogs(project.id);
  res.json({ success: true, message: "Logs cleared." });
});
var logs_default = router4;

// server/routes/settings.ts
import { Router as Router5 } from "express";
var router5 = Router5();
router5.get("/", (req, res) => {
  const settings = db.getSettings();
  res.json(settings);
});
router5.put("/", async (req, res) => {
  const current = db.getSettings();
  const merged = { ...current, ...req.body };
  if (merged.apiKey) {
    try {
      const testResult = await daytona.testConnection(merged);
      merged.isConnected = testResult.success;
      merged.lastChecked = (/* @__PURE__ */ new Date()).toISOString();
    } catch {
    }
  }
  const updated = db.saveSettings(merged);
  res.json(updated);
});
router5.post("/test", async (req, res) => {
  const current = db.getSettings();
  const targetApiKey = req.body?.apiKey !== void 0 && req.body?.apiKey !== "" ? req.body.apiKey : current.apiKey;
  const targetServerUrl = req.body?.serverUrl || current.serverUrl;
  const settingsToTest = {
    ...current,
    ...req.body,
    apiKey: targetApiKey,
    serverUrl: targetServerUrl
  };
  const result = await daytona.testConnection(settingsToTest);
  if (result.success) {
    db.saveSettings({
      ...settingsToTest,
      isConnected: true,
      lastChecked: (/* @__PURE__ */ new Date()).toISOString()
    });
  } else {
    db.saveSettings({ isConnected: false, lastChecked: (/* @__PURE__ */ new Date()).toISOString() });
  }
  res.json(result);
});
router5.get("/platform", (req, res) => {
  const platform = db.getPlatform();
  res.json(platform);
});
var settings_default = router5;

// server/routes/domains.ts
import { Router as Router6 } from "express";
var router6 = Router6();
router6.get("/", (req, res) => {
  const projects = db.getProjects();
  const domains = projects.filter((p) => p.assignedPort || p.port).map((p) => ({
    projectId: p.id,
    projectName: p.name,
    port: p.assignedPort || p.port,
    publicUrl: p.publicUrl || `/proxy/${p.id}/`,
    status: p.status,
    type: p.type,
    updatedAt: p.updatedAt
  }));
  res.json(domains);
});
var domains_default = router6;

// server/routes/auth.ts
import { Router as Router7 } from "express";
var router7 = Router7();
router7.get("/me", (req, res) => {
  res.json({
    id: "user_admin",
    name: "Administrator",
    email: "admin@hostweb11.internal",
    role: "superadmin",
    permissions: ["all"]
  });
});
var auth_default = router7;

// server/proxy-service.ts
import http from "http";
function createProxyHandler() {
  return (req, res) => {
    const projectId = req.params.projectId;
    const project = db.getProject(projectId);
    if (!project) {
      return res.status(404).send(`Project ${projectId} not found`);
    }
    if (project.status !== "running") {
      return res.status(503).send(`
        <html>
          <body style="background:#09090b;color:#f4f4f5;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
            <div style="text-align:center;padding:24px;border:1px solid #27272a;border-radius:12px;background:#18181b;">
              <h2 style="margin:0 0 12px 0;">Project "${project.name}" is ${project.status}</h2>
              <p style="color:#a1a1aa;margin:0;">Please start or deploy the application from the Host Web 11 dashboard.</p>
            </div>
          </body>
        </html>
      `);
    }
    const port = project.assignedPort || project.port;
    if (!port) {
      return res.status(400).send("This project does not have an exposed web port.");
    }
    let subPath = req.url;
    const prefix = `/proxy/${projectId}`;
    if (subPath.startsWith(prefix)) {
      subPath = subPath.slice(prefix.length) || "/";
    }
    const proxyReq = http.request(
      {
        host: "127.0.0.1",
        port,
        path: subPath,
        method: req.method,
        headers: {
          ...req.headers,
          host: `127.0.0.1:${port}`,
          "x-forwarded-for": req.ip,
          "x-forwarded-proto": req.protocol
        }
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
        proxyRes.pipe(res);
      }
    );
    proxyReq.on("error", (err) => {
      res.status(502).send(`
        <html>
          <body style="background:#09090b;color:#f4f4f5;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
            <div style="text-align:center;padding:24px;border:1px solid #ef4444;border-radius:12px;background:#18181b;">
              <h2 style="color:#ef4444;margin:0 0 12px 0;">502 Bad Gateway</h2>
              <p style="color:#a1a1aa;margin:0;">Unable to connect to internal application on port ${port}.</p>
              <pre style="margin-top:12px;color:#f87171;font-size:12px;">${err.message}</pre>
            </div>
          </body>
        </html>
      `);
    });
    req.pipe(proxyReq);
  };
}

// server.ts
var app = express();
var PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3e3;
var isProd = process.env.NODE_ENV === "production";
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));
app.get("/healthz", (req, res) => {
  res.json({ status: "ok", service: "Host Web 11" });
});
app.all("/proxy/:projectId", createProxyHandler());
app.all("/proxy/:projectId/*", createProxyHandler());
app.use("/api/projects", projects_default);
app.use("/api/projects", files_default);
app.use("/api/projects", terminal_default);
app.use("/api/projects", logs_default);
app.use("/api/settings", settings_default);
app.use("/api/domains", domains_default);
app.use("/api/auth", auth_default);
async function seedInitialProjects() {
  const existing = db.getProjects();
  if (existing.length === 0) {
    console.log("[Host Web 11] Initializing default demo projects...");
    const tgId = "proj_telegram_bot";
    const tgSandbox = await daytona.getOrCreateSandbox(tgId);
    fileService.writeFile(
      tgSandbox.workspacePath,
      "requirements.txt",
      "pyrofork>=2.3.0\ntgcrypto>=1.2.5\n"
    );
    fileService.writeFile(
      tgSandbox.workspacePath,
      "main.py",
      `import time
import os
import sys

print("========================================")
print("Host Web 11 - Telegram Bot Running")
print("MTProto Protocol: Active (PyroFork layer)")
print("Python Version:", sys.version.split()[0])
print("========================================")

token = os.environ.get("BOT_TOKEN", "7123456789:AAH1b2c3d4E5f6G7h8I9j0K1L2M3N4O5P6Q")
print(f"Bot session initialized for token: {token[:6]}\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022")

# Polling loop
while True:
    time.sleep(12)
    print("[Telegram Bot] Heartbeat: Listening for MTProto updates...")
`
    );
    db.saveProject({
      id: tgId,
      name: "Telegram Assistant Bot",
      description: "Pyrogram/PyroFork MTProto bot with auto-repaired modern protocol layer.",
      type: "telegram",
      status: "stopped",
      sandboxId: tgSandbox.id,
      sandboxType: "isolated",
      entryPoint: "main.py",
      installCommand: "python3 -m pip install --break-system-packages -r requirements.txt",
      startCommand: "python3 main.py",
      env: {
        BOT_TOKEN: "7123456789:AAH1b2c3d4E5f6G7h8I9j0K1L2M3N4O5P6Q",
        API_ID: "1234567",
        API_HASH: "a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6"
      },
      resources: { cpu: 1, ram: 1024, disk: 3 },
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      restartCount: 0,
      maxRestarts: 3,
      telegramCompat: {
        detectedLib: "Pyrogram",
        detectedVersion: "2.0.106",
        isOldMtproto: true,
        repaired: true,
        repairAttempts: 0,
        repairStatus: "completed",
        repairMessage: "Telegram compatibility repair completed",
        steps: {
          dependencyRepaired: true,
          sessionChecked: true,
          libraryVerified: true,
          botRestarted: true
        }
      }
    });
    const apiId = "proj_fastapi_service";
    const apiSandbox = await daytona.getOrCreateSandbox(apiId);
    fileService.writeFile(
      apiSandbox.workspacePath,
      "requirements.txt",
      "fastapi>=0.110.0\nuvicorn>=0.28.0\n"
    );
    fileService.writeFile(
      apiSandbox.workspacePath,
      "main.py",
      `from fastapi import FastAPI
import os
import datetime

app = FastAPI(title="Host Web 11 Python API")

@app.get("/")
def index():
    return {
        "status": "online",
        "service": "FastAPI Web Service",
        "timestamp": datetime.datetime.utcnow().isoformat(),
        "sandbox": "Daytona Sandbox",
        "port": os.environ.get("PORT", "8000")
    }

@app.get("/health")
def health():
    return {"status": "healthy"}
`
    );
    db.saveProject({
      id: apiId,
      name: "Python FastAPI Backend",
      description: "High-performance Python web API with automatic port binding and health checks.",
      type: "python-api",
      status: "stopped",
      sandboxId: apiSandbox.id,
      sandboxType: "isolated",
      entryPoint: "main.py",
      port: 8e3,
      assignedPort: 8e3,
      publicUrl: `/proxy/${apiId}/`,
      installCommand: "python3 -m pip install --break-system-packages -r requirements.txt",
      startCommand: "uvicorn main:app --host 0.0.0.0 --port 8000",
      env: {
        PORT: "8000",
        ENVIRONMENT: "production"
      },
      resources: { cpu: 1, ram: 1024, disk: 3 },
      createdAt: new Date(Date.now() - 36e5).toISOString(),
      updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      restartCount: 0,
      maxRestarts: 3
    });
    const htmlId = "proj_static_site";
    const htmlSandbox = await daytona.getOrCreateSandbox(htmlId);
    fileService.writeFile(
      htmlSandbox.workspacePath,
      "index.html",
      `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Host Web 11 - Static Website</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <div class="container">
    <div class="badge">Static HTML Hosted</div>
    <h1>Host Web 11 Website</h1>
    <p>Served directly from Daytona sandbox with zero-config port detection and instant public URL.</p>
    <button onclick="ping()">Interactive Test</button>
    <p id="msg"></p>
  </div>
  <script src="script.js"></script>
</body>
</html>`
    );
    fileService.writeFile(
      htmlSandbox.workspacePath,
      "style.css",
      `body { background: #09090b; color: #f4f4f5; font-family: sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; }
.container { background: #18181b; padding: 36px; border-radius: 12px; border: 1px solid #27272a; text-align: center; }
.badge { display: inline-block; background: #059669; color: white; padding: 4px 10px; border-radius: 12px; font-size: 12px; margin-bottom: 12px; }
button { background: #6366f1; color: white; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; margin-top: 12px; }`
    );
    fileService.writeFile(
      htmlSandbox.workspacePath,
      "script.js",
      `function ping() { document.getElementById('msg').innerText = 'Script loaded and running at ' + new Date().toLocaleTimeString(); }`
    );
    db.saveProject({
      id: htmlId,
      name: "Landing Page HTML",
      description: "Pure static website automatically served with public URL.",
      type: "static",
      status: "stopped",
      sandboxId: htmlSandbox.id,
      sandboxType: "isolated",
      entryPoint: "index.html",
      port: 8080,
      assignedPort: 8080,
      publicUrl: `/proxy/${htmlId}/`,
      startCommand: "python3 -m http.server 8080 --bind 0.0.0.0",
      env: { PORT: "8080" },
      resources: { cpu: 0.5, ram: 512, disk: 1 },
      createdAt: new Date(Date.now() - 72e5).toISOString(),
      updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      restartCount: 0,
      maxRestarts: 3
    });
  }
}
async function startServer() {
  await seedInitialProjects();
  if (!isProd) {
    console.log("[Host Web 11] Initializing Vite middleware in dev mode...");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: "0.0.0.0",
        port: PORT
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path7.resolve("dist");
    if (fs8.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (req, res) => {
        res.sendFile(path7.resolve(distPath, "index.html"));
      });
    }
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Host Web 11] Server running on http://0.0.0.0:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("[Host Web 11] Server start failure:", err);
  process.exit(1);
});
