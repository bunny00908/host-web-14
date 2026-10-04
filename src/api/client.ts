import {
  Project,
  CreateProjectPayload,
  FileItem,
  LogEntry,
  DaytonaSettings,
} from '../types/index.js';

const API_BASE = '/api';

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });

  if (!res.ok) {
    let errorMsg = res.statusText;
    try {
      const errJson = await res.json();
      errorMsg = errJson.error || errJson.message || errorMsg;
    } catch {
      // ignore
    }
    throw new Error(errorMsg);
  }

  return res.json();
}

export const api = {
  // Projects
  getProjects: () => request<Project[]>('/projects'),
  getProject: (id: string) => request<Project>(`/projects/${id}`),
  createProject: (data: CreateProjectPayload) =>
    request<Project>('/projects', { method: 'POST', body: JSON.stringify(data) }),
  updateProject: (id: string, data: Partial<Project>) =>
    request<Project>(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProject: (id: string) =>
    request<{ success: boolean; message: string }>(`/projects/${id}`, { method: 'DELETE' }),
  deployProject: (id: string) =>
    request<{ message: string; project: Project }>(`/projects/${id}/deploy`, { method: 'POST' }),
  stopProject: (id: string) =>
    request<{ message: string; project: Project }>(`/projects/${id}/stop`, { method: 'POST' }),
  restartProject: (id: string) =>
    request<{ message: string; project: Project }>(`/projects/${id}/restart`, { method: 'POST' }),
  detectProject: (id: string) => request<any>(`/projects/${id}/detect`, { method: 'POST' }),

  // Files
  getFiles: (id: string) => request<FileItem[]>(`/projects/${id}/files`),
  getFileContent: (id: string, path: string) =>
    request<{ content: string }>(`/projects/${id}/files/content?path=${encodeURIComponent(path)}`),
  saveFileContent: (id: string, path: string, content: string) =>
    request<{ success: boolean }>(`/projects/${id}/files/content`, {
      method: 'POST',
      body: JSON.stringify({ path, content }),
    }),
  deleteFile: (id: string, path: string) =>
    request<{ success: boolean }>(`/projects/${id}/files?path=${encodeURIComponent(path)}`, {
      method: 'DELETE',
    }),
  uploadFile: async (id: string, file: File, relPath?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    if (relPath) formData.append('path', relPath);

    const res = await fetch(`${API_BASE}/projects/${id}/files/upload`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) throw new Error('File upload failed');
    return res.json();
  },

  // Terminal & Execution
  runTerminalCommand: (id: string, command: string) =>
    request<{ stdout: string; stderr: string; exitCode: number }>(`/projects/${id}/terminal`, {
      method: 'POST',
      body: JSON.stringify({ command }),
    }),
  sendTerminalInput: (id: string, input: string) =>
    request<{ success: boolean; message: string }>(`/projects/${id}/terminal/input`, {
      method: 'POST',
      body: JSON.stringify({ input }),
    }),
  getTerminalSession: (id: string) =>
    request<{
      projectId: string;
      sandboxId: string;
      sandboxType: string;
      status: string;
      hasActiveProcess: boolean;
      mode: string;
    }>(`/projects/${id}/terminal/session`),
  resizeTerminal: (id: string, cols: number, rows: number) =>
    request<{ success: boolean }>(`/projects/${id}/terminal/resize`, {
      method: 'POST',
      body: JSON.stringify({ cols, rows }),
    }),

  // Logs
  getLogs: (id: string, limit = 500) => request<LogEntry[]>(`/projects/${id}/logs?limit=${limit}`),
  clearLogs: (id: string) => request<{ success: boolean }>(`/projects/${id}/logs/clear`, { method: 'POST' }),

  // Settings & Platform
  getSettings: () => request<DaytonaSettings>('/settings'),
  saveSettings: (settings: Partial<DaytonaSettings>) =>
    request<DaytonaSettings>('/settings', { method: 'PUT', body: JSON.stringify(settings) }),
  testDaytona: (settings: Partial<DaytonaSettings>) =>
    request<{ success: boolean; message: string; limits?: any }>('/settings/test', {
      method: 'POST',
      body: JSON.stringify(settings),
    }),
  getDomains: () => request<any[]>('/domains'),
  getPlatform: () => request<any>('/settings/platform'),
};
