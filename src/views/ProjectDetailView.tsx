import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Activity,
  Terminal as TerminalIcon,
  FolderCode,
  KeyRound,
  Globe,
  Play,
  Square,
  RotateCw,
  Trash2,
  ExternalLink,
  Cpu,
  Layers,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { Project, FileItem, LogEntry } from '../types/index.js';
import { api } from '../api/client.js';
import { ProcessManager } from '../components/ProcessManager.js';
import { Terminal } from '../components/Terminal.js';
import { FileManager } from '../components/FileManager.js';
import { CodeEditor } from '../components/CodeEditor.js';
import { EnvironmentManager } from '../components/EnvironmentManager.js';
import { useToast } from '../context/ToastContext.js';

interface ProjectDetailViewProps {
  project: Project;
  onBack: () => void;
  onDeploy: (project: Project) => void;
  onStop: (project: Project) => void;
  onRestart: (project: Project) => void;
  onDelete: (project: Project) => void;
  onUpdate: (project: Project) => void;
}

type TabType = 'process' | 'terminal' | 'files' | 'env' | 'preview';

export const ProjectDetailView: React.FC<ProjectDetailViewProps> = ({
  project,
  onBack,
  onDeploy,
  onStop,
  onRestart,
  onDelete,
  onUpdate,
}) => {
  const { success, error } = useToast();
  const [activeTab, setActiveTab] = useState<TabType>('process');
  const [files, setFiles] = useState<FileItem[]>([]);
  const [selectedFilePath, setSelectedFilePath] = useState<string>('');
  const [fileContent, setFileContent] = useState<string>('');
  const [logs, setLogs] = useState<LogEntry[]>([]);

  // Fetch files
  const loadFiles = async () => {
    try {
      const tree = await api.getFiles(project.id);
      setFiles(tree);
      if (!selectedFilePath && tree.length > 0) {
        // select first file
        const first = tree.find((f) => f.type === 'file');
        if (first) {
          handleSelectFile(first.path);
        }
      }
    } catch {
      // ignore
    }
  };

  // Fetch logs
  const loadLogs = async () => {
    try {
      const data = await api.getLogs(project.id, 500);
      setLogs(data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadFiles();
    loadLogs();

    // Setup Server-Sent Events stream for real-time logs
    const eventSource = new EventSource(`/api/projects/${project.id}/logs/stream`);
    eventSource.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === 'init') {
          setLogs(payload.logs);
        } else if (payload.type === 'log') {
          setLogs((prev) => [...prev, payload.entry]);
        }
      } catch {
        // ignore
      }
    };

    return () => {
      eventSource.close();
    };
  }, [project.id]);

  const handleSelectFile = async (path: string) => {
    setSelectedFilePath(path);
    try {
      const data = await api.getFileContent(project.id, path);
      setFileContent(data.content);
    } catch (err: any) {
      error(`Failed to load file: ${err.message}`);
    }
  };

  const handleClearLogs = async () => {
    try {
      await api.clearLogs(project.id);
      setLogs([]);
      success('Logs cleared');
    } catch (err: any) {
      error(`Failed to clear logs: ${err.message}`);
    }
  };

  const isWebProject = project.type !== 'telegram' && (project.assignedPort || project.port);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl border border-zinc-800 bg-zinc-950">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
            title="Back to Projects"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-bold text-white tracking-tight">{project.name}</h1>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full uppercase tracking-wider font-semibold bg-zinc-800 text-zinc-300 border border-zinc-700">
                {project.type}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-zinc-400 mt-1 font-mono">
              <span>Sandbox: <strong className="text-zinc-200">{project.sandboxId}</strong></span>
              <span className="text-zinc-700">•</span>
              <span>Allocated: {project.resources.cpu}c / {project.resources.ram}MB</span>
              {project.port && (
                <>
                  <span className="text-zinc-700">•</span>
                  <span>Port {project.assignedPort || project.port}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Quick action buttons */}
        <div className="flex items-center gap-2">
          {project.status === 'running' ? (
            <>
              <button
                onClick={() => onStop(project)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-rose-400 hover:text-rose-300 text-xs font-semibold border border-zinc-800 transition-all cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
              <button
                onClick={() => onRestart(project)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-amber-400 hover:text-amber-300 text-xs font-semibold border border-zinc-800 transition-all cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Restart</span>
              </button>
            </>
          ) : (
            <button
              onClick={() => onDeploy(project)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Deploy</span>
            </button>
          )}

          <button
            onClick={() => onDelete(project)}
            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-500 hover:text-rose-400 border border-zinc-800 transition-colors cursor-pointer"
            title="Delete Project & Sandbox"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-zinc-800 text-xs">
        <button
          onClick={() => setActiveTab('process')}
          className={`flex items-center gap-2 px-4 py-2.5 font-medium border-b-2 transition-all cursor-pointer ${
            activeTab === 'process'
              ? 'border-indigo-500 text-white font-semibold'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Process & Deployment</span>
        </button>

        <button
          onClick={() => setActiveTab('terminal')}
          className={`flex items-center gap-2 px-4 py-2.5 font-medium border-b-2 transition-all cursor-pointer ${
            activeTab === 'terminal'
              ? 'border-indigo-500 text-white font-semibold'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <TerminalIcon className="w-4 h-4" />
          <span>Terminal & Logs</span>
        </button>

        <button
          onClick={() => setActiveTab('files')}
          className={`flex items-center gap-2 px-4 py-2.5 font-medium border-b-2 transition-all cursor-pointer ${
            activeTab === 'files'
              ? 'border-indigo-500 text-white font-semibold'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <FolderCode className="w-4 h-4" />
          <span>Files & Editor</span>
        </button>

        <button
          onClick={() => setActiveTab('env')}
          className={`flex items-center gap-2 px-4 py-2.5 font-medium border-b-2 transition-all cursor-pointer ${
            activeTab === 'env'
              ? 'border-indigo-500 text-white font-semibold'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <KeyRound className="w-4 h-4" />
          <span>Environment</span>
        </button>

        {isWebProject && (
          <button
            onClick={() => setActiveTab('preview')}
            className={`flex items-center gap-2 px-4 py-2.5 font-medium border-b-2 transition-all cursor-pointer ${
              activeTab === 'preview'
                ? 'border-indigo-500 text-white font-semibold'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Globe className="w-4 h-4" />
            <span>Live Web Preview</span>
          </button>
        )}
      </div>

      {/* Tab Panels */}
      <div>
        {activeTab === 'process' && (
          <ProcessManager
            project={project}
            onDeploy={() => onDeploy(project)}
            onStop={() => onStop(project)}
            onRestart={() => onRestart(project)}
          />
        )}

        {activeTab === 'terminal' && (
          <Terminal
            projectId={project.id}
            logs={logs}
            onClearLogs={handleClearLogs}
            isRunning={project.status === 'running'}
          />
        )}

        {activeTab === 'files' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-1">
              <FileManager
                projectId={project.id}
                files={files}
                selectedPath={selectedFilePath}
                onSelectFile={handleSelectFile}
                onRefresh={loadFiles}
              />
            </div>
            <div className="md:col-span-2">
              {selectedFilePath ? (
                <CodeEditor
                  projectId={project.id}
                  filePath={selectedFilePath}
                  initialContent={fileContent}
                  onSaved={loadFiles}
                />
              ) : (
                <div className="flex flex-col items-center justify-center h-[520px] rounded-xl border border-zinc-800 bg-zinc-950 text-xs text-zinc-500">
                  <FolderCode className="w-8 h-8 mb-2 opacity-40" />
                  <span>Select a file from the explorer to view or edit</span>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'env' && (
          <EnvironmentManager
            projectId={project.id}
            initialEnv={project.env}
            onSaved={async () => {
              const updated = await api.getProject(project.id);
              onUpdate(updated);
            }}
          />
        )}

        {activeTab === 'preview' && isWebProject && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden shadow-2xl">
            <div className="h-10 border-b border-zinc-800 bg-zinc-900/90 px-3.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-zinc-300 font-mono">
                <Globe className="w-3.5 h-3.5 text-indigo-400" />
                <span>{project.publicUrl}</span>
              </div>
              <a
                href={project.publicUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 font-semibold"
              >
                <span>Open in new tab</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <div className="h-[520px] bg-white">
              <iframe
                src={project.publicUrl}
                title="Application Live Preview"
                className="w-full h-full border-none"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
