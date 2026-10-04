export type ProjectType = 'telegram' | 'python-api' | 'static' | 'nodejs' | 'custom';

export type ProjectStatus = 'stopped' | 'running' | 'building' | 'deploying' | 'repairing' | 'failed' | 'sandbox_unavailable';

export interface ResourceAllocation {
  cpu: number; // cores, e.g. 1
  ram: number; // in MB, e.g. 1024
  disk: number; // in GB, e.g. 3
}

export interface TelegramCompatState {
  detectedLib: string;
  detectedVersion?: string;
  isOldMtproto: boolean;
  repaired: boolean;
  repairAttempts: number;
  repairStatus: 'idle' | 'detected' | 'repairing' | 'completed' | 'failed';
  repairMessage?: string;
  steps: {
    dependencyRepaired: boolean;
    sessionChecked: boolean;
    libraryVerified: boolean;
    botRestarted: boolean;
  };
}

export interface DeploymentStep {
  index: number;
  title: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  detail?: string;
}

export interface DeploymentProgress {
  currentStep: number;
  totalSteps: number;
  stepName: string;
  steps: DeploymentStep[];
}

export interface ProjectStats {
  cpuPercent: number;
  memoryMb: number;
  diskMb: number;
  networkInKb?: number;
  networkOutKb?: number;
}

export interface SandboxInfo {
  id: string; // Real dedicated Daytona Sandbox ID or unique isolated sandbox ID
  projectId: string;
  type: 'daytona' | 'isolated';
  status: 'creating' | 'ready' | 'stopped' | 'error' | 'unavailable';
  resources: ResourceAllocation;
  workspacePath: string;
  cloudSandboxId?: string;
  createdAt: string;
  previewUrl?: string;
  lastHeartbeat?: string;
  errorMessage?: string;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  type: ProjectType;
  status: ProjectStatus;
  statusMessage?: string;
  sandboxId: string;
  sandboxType: 'daytona' | 'isolated';
  entryPoint?: string;
  port?: number;
  assignedPort?: number;
  publicUrl?: string;
  installCommand?: string;
  startCommand?: string;
  env: Record<string, string>;
  resources: ResourceAllocation;
  createdAt: string;
  updatedAt: string;
  uptime?: number; // seconds
  restartCount: number;
  maxRestarts: number;
  pid?: number;
  stats?: ProjectStats;
  telegramCompat?: TelegramCompatState;
  deploymentProgress?: DeploymentProgress;
}

export interface DaytonaSettings {
  serverUrl: string;
  apiKey: string;
  target: string;
  defaultCpu: number;
  defaultRam: number; // MB
  defaultDisk: number; // GB
  maxCpu: number;
  maxRam: number; // MB
  maxDisk: number; // GB
  availableCpu: number;
  availableRam: number; // MB
  availableDisk: number; // GB
  isConnected: boolean;
  mode: 'real-daytona' | 'isolated-sandbox' | 'daytona-cloud';
  lastChecked?: string;
}

export interface LogEntry {
  id: string;
  projectId: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'success' | 'debug';
  source: 'system' | 'detector' | 'daytona' | 'dependency' | 'runtime' | 'compat';
  message: string;
}

export interface FileItem {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size?: number;
  modifiedAt?: string;
  children?: FileItem[];
}

export interface CreateProjectPayload {
  name: string;
  description?: string;
  type?: ProjectType;
  template?: 'pyrogram-bot' | 'telethon-bot' | 'fastapi' | 'flask' | 'static-html' | 'nodejs-express' | 'custom';
  entryPoint?: string;
  port?: number;
  installCommand?: string;
  startCommand?: string;
  env?: Record<string, string>;
  resources?: Partial<ResourceAllocation>;
  initialFiles?: { path: string; content: string }[];
}

export interface TerminalSessionInfo {
  sessionId: string;
  projectId: string;
  mode: 'process' | 'shell';
  isRunning: boolean;
  cols?: number;
  rows?: number;
}

export interface TerminalWsMessage {
  type: 'input' | 'resize' | 'command' | 'data' | 'status' | 'ping' | 'pong';
  data?: string;
  cols?: number;
  rows?: number;
  command?: string;
  status?: string;
  sessionId?: string;
}

// Runtime empty export fallbacks for native Node.js ESM loader (Node v22-v24+)
export const Project = {};
export const DaytonaSettings = {};
export const LogEntry = {};
export const ProjectType = {};
export const ProjectStatus = {};
export const ResourceAllocation = {};
export const TelegramCompatState = {};
export const DeploymentStep = {};
export const DeploymentProgress = {};
export const ProjectStats = {};
export const FileItem = {};
export const CreateProjectPayload = {};
export const SandboxInfo = {};
export const TerminalSessionInfo = {};
export const TerminalWsMessage = {};
