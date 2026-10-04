import React, { useState } from 'react';
import {
  X,
  Bot,
  Server,
  Globe,
  FileCode,
  Sparkles,
  Cpu,
  HardDrive,
  Sliders,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import { CreateProjectPayload, DaytonaSettings } from '../types/index.js';
import { api } from '../api/client.js';
import { useToast } from '../context/ToastContext.js';

interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (project: any) => void;
  settings?: DaytonaSettings | null;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  settings,
}) => {
  const { success, error } = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [template, setTemplate] = useState<CreateProjectPayload['template']>('pyrogram-bot');
  const [entryPoint, setEntryPoint] = useState('');
  const [port, setPort] = useState<number | undefined>(undefined);
  const [startCommand, setStartCommand] = useState('');

  // Resource sliders
  const maxCpu = settings?.maxCpu || 4;
  const maxRam = settings?.maxRam || 8192;
  const maxDisk = settings?.maxDisk || 20;

  const [cpu, setCpu] = useState(1);
  const [ram, setRam] = useState(1024);
  const [disk, setDisk] = useState(3);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleTemplateChange = (tpl: CreateProjectPayload['template']) => {
    setTemplate(tpl);
    if (tpl === 'pyrogram-bot') {
      setEntryPoint('main.py');
      setPort(undefined);
      setStartCommand('python3 main.py');
    } else if (tpl === 'fastapi') {
      setEntryPoint('main.py');
      setPort(8000);
      setStartCommand('uvicorn main:app --host 0.0.0.0 --port 8000');
    } else if (tpl === 'flask') {
      setEntryPoint('app.py');
      setPort(5000);
      setStartCommand('python3 app.py');
    } else if (tpl === 'static-html') {
      setEntryPoint('index.html');
      setPort(8080);
      setStartCommand('python3 -m http.server 8080 --bind 0.0.0.0');
    } else if (tpl === 'nodejs-express') {
      setEntryPoint('server.js');
      setPort(3000);
      setStartCommand('npm start');
    } else {
      setEntryPoint('');
      setPort(undefined);
      setStartCommand('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      error('Please enter a project name.');
      return;
    }

    // Resource validation check
    if (cpu > maxCpu) {
      error(`Requested CPU (${cpu}) exceeds available limit (${maxCpu} cores).`);
      return;
    }
    if (ram > maxRam) {
      error(`Requested RAM (${ram} MB) exceeds available limit (${maxRam} MB).`);
      return;
    }
    if (disk > maxDisk) {
      error(`Requested Disk (${disk} GB) exceeds available limit (${maxDisk} GB).`);
      return;
    }

    setLoading(true);
    try {
      const payload: CreateProjectPayload = {
        name: name.trim(),
        description: description.trim(),
        template,
        entryPoint: entryPoint || undefined,
        port: port || undefined,
        startCommand: startCommand || undefined,
        resources: { cpu, ram, disk },
      };

      const project = await api.createProject(payload);
      success(`Project "${project.name}" created successfully!`);
      onCreated(project);
      onClose();
    } catch (err: any) {
      error(`Failed to create project: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <h2 className="text-base font-semibold text-white">Create New Project</h2>
          </div>
          <button onClick={onClose} className="p-1 text-zinc-400 hover:text-white rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Project Name */}
          <div>
            <label className="block font-semibold text-zinc-300 mb-1.5">Project Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. My Telegram Bot, Python API, Landing Page"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-indigo-500"
              required
            />
          </div>

          {/* Description */}
          <div>
            <label className="block font-semibold text-zinc-300 mb-1.5">Description (optional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of application purpose..."
              className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Hosting Type Template Selection */}
          <div>
            <label className="block font-semibold text-zinc-300 mb-2">Project Hosting Type</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleTemplateChange('pyrogram-bot')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                  template === 'pyrogram-bot'
                    ? 'bg-indigo-950/30 border-indigo-500 text-white'
                    : 'bg-zinc-900/50 border-zinc-800/80 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Bot className="w-4 h-4 text-cyan-400" />
                  <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-300">
                    MTProto Fix
                  </span>
                </div>
                <div>
                  <div className="font-semibold text-zinc-200">Telegram Bot</div>
                  <div className="text-[10px] text-zinc-500 mt-0.5">Pyrogram / PyroFork</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleTemplateChange('fastapi')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                  template === 'fastapi'
                    ? 'bg-indigo-950/30 border-indigo-500 text-white'
                    : 'bg-zinc-900/50 border-zinc-800/80 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Server className="w-4 h-4 text-indigo-400" />
                  <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-indigo-500/20 text-indigo-300">
                    Port 8000
                  </span>
                </div>
                <div>
                  <div className="font-semibold text-zinc-200">Python FastAPI</div>
                  <div className="text-[10px] text-zinc-500 mt-0.5">Uvicorn API</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleTemplateChange('static-html')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                  template === 'static-html'
                    ? 'bg-indigo-950/30 border-indigo-500 text-white'
                    : 'bg-zinc-900/50 border-zinc-800/80 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Globe className="w-4 h-4 text-emerald-400" />
                  <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-300">
                    Static Web
                  </span>
                </div>
                <div>
                  <div className="font-semibold text-zinc-200">Static HTML</div>
                  <div className="text-[10px] text-zinc-500 mt-0.5">HTML, CSS, JS</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleTemplateChange('nodejs-express')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                  template === 'nodejs-express'
                    ? 'bg-indigo-950/30 border-indigo-500 text-white'
                    : 'bg-zinc-900/50 border-zinc-800/80 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <FileCode className="w-4 h-4 text-amber-400" />
                  <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-amber-500/20 text-amber-300">
                    Node.js
                  </span>
                </div>
                <div>
                  <div className="font-semibold text-zinc-200">Node.js Server</div>
                  <div className="text-[10px] text-zinc-500 mt-0.5">package.json</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleTemplateChange('flask')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                  template === 'flask'
                    ? 'bg-indigo-950/30 border-indigo-500 text-white'
                    : 'bg-zinc-900/50 border-zinc-800/80 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Server className="w-4 h-4 text-rose-400" />
                  <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-rose-500/20 text-rose-300">
                    Port 5000
                  </span>
                </div>
                <div>
                  <div className="font-semibold text-zinc-200">Python Flask</div>
                  <div className="text-[10px] text-zinc-500 mt-0.5">WSGI API</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleTemplateChange('custom')}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                  template === 'custom'
                    ? 'bg-indigo-950/30 border-indigo-500 text-white'
                    : 'bg-zinc-900/50 border-zinc-800/80 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Sliders className="w-4 h-4 text-zinc-400" />
                  <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-zinc-800 text-zinc-400">
                    Custom
                  </span>
                </div>
                <div>
                  <div className="font-semibold text-zinc-200">Custom Project</div>
                  <div className="text-[10px] text-zinc-500 mt-0.5">Configurable cmd</div>
                </div>
              </button>
            </div>
          </div>

          {/* Resource Allocation Sliders (Requirement 6) */}
          <div className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                Daytona Sandbox Resources
              </span>
              <span className="text-[11px] font-mono text-zinc-400">
                Max Allowed: {maxCpu}c / {Math.round(maxRam / 1024)}GB
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {/* CPU */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-zinc-400">CPU</span>
                  <span className="font-mono text-white">{cpu} Core</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max={maxCpu}
                  step="0.5"
                  value={cpu}
                  onChange={(e) => setCpu(parseFloat(e.target.value))}
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>

              {/* RAM */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-zinc-400">RAM</span>
                  <span className="font-mono text-white">{ram} MB</span>
                </div>
                <input
                  type="range"
                  min="256"
                  max={maxRam}
                  step="256"
                  value={ram}
                  onChange={(e) => setRam(parseInt(e.target.value, 10))}
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>

              {/* Disk */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-zinc-400">Disk</span>
                  <span className="font-mono text-white">{disk} GB</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max={maxDisk}
                  step="1"
                  value={disk}
                  onChange={(e) => setDisk(parseInt(e.target.value, 10))}
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold shadow-md shadow-indigo-600/20 cursor-pointer"
            >
              {loading ? 'Creating...' : 'Create & Provision Sandbox'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
