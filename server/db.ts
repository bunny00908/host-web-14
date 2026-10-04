import fs from 'fs';
import path from 'path';
import type { Project, DaytonaSettings, LogEntry } from '../src/types/index.ts';
import { PROJECTS_FILE, SETTINGS_FILE, PLATFORM_FILE, LOGS_DIR, RESOURCE_LIMITS } from './config.ts';

interface PlatformData {
  version: string;
  name: string;
  motd: string;
  features: string[];
}

const DEFAULT_SETTINGS: DaytonaSettings = {
  serverUrl: process.env.DAYTONA_SERVER_URL || 'https://app.daytona.io/api',
  apiKey: process.env.DAYTONA_API_KEY || '',
  target: process.env.DAYTONA_TARGET || 'us-east',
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
  mode: 'isolated-sandbox',
};

const DEFAULT_PLATFORM: PlatformData = {
  version: '12.0.0',
  name: 'Host Web 12',
  motd: 'Ready for Telegram Bots, Python APIs, Static Sites & Node.js sandboxes with dedicated Daytona isolation.',
  features: [
    'telegram_mtproto_autofix',
    'requirements_txt_autoinstall',
    'multi_hosting_detection',
    'daytona_per_project_sandbox_isolation',
    'realtime_pty_terminal',
    'interactive_telegram_otp_login',
    'resource_quota_enforcement',
  ],
};

class Database {
  private projects: Map<string, Project> = new Map();
  private settings: DaytonaSettings = DEFAULT_SETTINGS;
  private platform: PlatformData = DEFAULT_PLATFORM;
  private initialized = false;

  constructor() {
    this.init();
  }

  private init() {
    if (this.initialized) return;

    // Load Settings
    if (fs.existsSync(SETTINGS_FILE)) {
      try {
        const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
        this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      } catch {
        this.settings = DEFAULT_SETTINGS;
      }
    } else {
      this.saveSettings(DEFAULT_SETTINGS);
    }

    // Load Platform info
    if (fs.existsSync(PLATFORM_FILE)) {
      try {
        const raw = fs.readFileSync(PLATFORM_FILE, 'utf-8');
        this.platform = { ...DEFAULT_PLATFORM, ...JSON.parse(raw) };
      } catch {
        this.platform = DEFAULT_PLATFORM;
      }
    } else {
      fs.writeFileSync(PLATFORM_FILE, JSON.stringify(DEFAULT_PLATFORM, null, 2), 'utf-8');
    }

    // Load Projects
    if (fs.existsSync(PROJECTS_FILE)) {
      try {
        const raw = fs.readFileSync(PROJECTS_FILE, 'utf-8');
        const list: Project[] = JSON.parse(raw);
        list.forEach((p) => this.projects.set(p.id, p));
      } catch {
        this.projects = new Map();
      }
    }

    this.initialized = true;
  }

  public getProjects(): Project[] {
    return Array.from(this.projects.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public getProject(id: string): Project | undefined {
    return this.projects.get(id);
  }

  public saveProject(project: Project): void {
    project.updatedAt = new Date().toISOString();
    this.projects.set(project.id, project);
    this.flushProjects();
  }

  public deleteProject(id: string): boolean {
    const deleted = this.projects.delete(id);
    if (deleted) {
      this.flushProjects();
      // Also delete logs file if exists
      const logFile = path.resolve(LOGS_DIR, `${id}.json`);
      if (fs.existsSync(logFile)) {
        try {
          fs.unlinkSync(logFile);
        } catch {
          // ignore
        }
      }
    }
    return deleted;
  }

  private flushProjects(): void {
    try {
      const data = Array.from(this.projects.values());
      const tempPath = `${PROJECTS_FILE}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tempPath, PROJECTS_FILE);
    } catch (err) {
      console.error('Failed to flush projects database:', err);
    }
  }

  public getSettings(): DaytonaSettings {
    return { ...this.settings };
  }

  public saveSettings(newSettings: Partial<DaytonaSettings>): DaytonaSettings {
    this.settings = { ...this.settings, ...newSettings };
    try {
      const tempPath = `${SETTINGS_FILE}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(this.settings, null, 2), 'utf-8');
      fs.renameSync(tempPath, SETTINGS_FILE);
    } catch (err) {
      console.error('Failed to save settings:', err);
    }
    return this.getSettings();
  }

  public getPlatform(): PlatformData {
    return { ...this.platform };
  }

  // Logs management
  public getLogs(projectId: string, limit = 1000): LogEntry[] {
    const logFile = path.resolve(LOGS_DIR, `${projectId}.json`);
    if (!fs.existsSync(logFile)) return [];
    try {
      const raw = fs.readFileSync(logFile, 'utf-8');
      const list: LogEntry[] = JSON.parse(raw);
      return list.slice(-limit);
    } catch {
      return [];
    }
  }

  public appendLog(projectId: string, entry: Omit<LogEntry, 'id' | 'projectId' | 'timestamp'>): LogEntry {
    const fullEntry: LogEntry = {
      id: Math.random().toString(36).substring(2, 10),
      projectId,
      timestamp: new Date().toISOString(),
      ...entry,
    };

    const logFile = path.resolve(LOGS_DIR, `${projectId}.json`);
    let list: LogEntry[] = [];
    if (fs.existsSync(logFile)) {
      try {
        list = JSON.parse(fs.readFileSync(logFile, 'utf-8'));
      } catch {
        list = [];
      }
    }

    list.push(fullEntry);
    // Keep max 2000 log lines per project to avoid unbounded file growth
    if (list.length > 2000) {
      list = list.slice(-1500);
    }

    try {
      fs.writeFileSync(logFile, JSON.stringify(list, null, 2), 'utf-8');
    } catch (err) {
      console.error(`Failed to append log for project ${projectId}:`, err);
    }

    return fullEntry;
  }

  public clearLogs(projectId: string): void {
    const logFile = path.resolve(LOGS_DIR, `${projectId}.json`);
    try {
      fs.writeFileSync(logFile, '[]', 'utf-8');
    } catch {
      // ignore
    }
  }
}

export const db = new Database();
