import React from 'react';
import {
  Boxes,
  Activity,
  Bot,
  Globe,
  Server,
  Plus,
  ArrowRight,
  ShieldCheck,
  Cpu,
  Layers,
  Terminal,
  ExternalLink,
} from 'lucide-react';
import { Project, DaytonaSettings } from '../types/index.js';
import { ProjectCard } from '../components/ProjectCard.js';

interface DashboardViewProps {
  projects: Project[];
  settings?: DaytonaSettings | null;
  onSelectProject: (project: Project) => void;
  onDeployProject: (project: Project) => void;
  onStopProject: (project: Project) => void;
  onRestartProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  onOpenCreateModal: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  projects,
  settings,
  onSelectProject,
  onDeployProject,
  onStopProject,
  onRestartProject,
  onDeleteProject,
  onOpenCreateModal,
}) => {
  const runningProjects = projects.filter((p) => p.status === 'running');
  const telegramProjects = projects.filter((p) => p.type === 'telegram');
  const mtprotoRepairedCount = projects.filter(
    (p) => p.telegramCompat?.repaired || p.telegramCompat?.isOldMtproto
  ).length;

  const totalCpuAllocated = projects.reduce((acc, p) => acc + (p.resources.cpu || 1), 0);
  const totalRamAllocated = projects.reduce((acc, p) => acc + (p.resources.ram || 1024), 0);

  return (
    <div className="space-y-6">
      {/* Top Banner / Welcome */}
      <div className="p-6 rounded-2xl border border-zinc-800 bg-gradient-to-r from-zinc-950 via-zinc-900 to-indigo-950/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              ● Daytona Sandbox Ready
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              Host Web 11 Core
            </span>
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            Cloud Deployment & Sandbox Engine
          </h1>
          <p className="text-xs text-zinc-400 mt-1 max-w-xl leading-relaxed">
            Deploy Telegram Bots, FastAPI/Flask services, Static HTML, and Node.js servers inside isolated Daytona sandboxes with automatic MTProto compatibility repair.
          </p>
        </div>

        <button
          onClick={onOpenCreateModal}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-lg shadow-indigo-600/25 transition-all cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Deploy New Project</span>
        </button>
      </div>

      {/* High-Level Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/40">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
            <span>Total Projects</span>
            <Boxes className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1">{projects.length}</div>
          <span className="text-[11px] text-zinc-500 font-mono mt-0.5 block">
            {runningProjects.length} running now
          </span>
        </div>

        <div className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/40">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
            <span>Active Sandboxes</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{runningProjects.length}</div>
          <span className="text-[11px] text-zinc-500 font-mono mt-0.5 block">
            Daytona Isolated PIDs
          </span>
        </div>

        <div className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/40">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
            <span>MTProto Compatibility</span>
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold text-cyan-400 mt-1">{mtprotoRepairedCount}</div>
          <span className="text-[11px] text-zinc-500 font-mono mt-0.5 block">
            Auto-fixed / PyroFork
          </span>
        </div>

        <div className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/40">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
            <span>Allocated Quota</span>
            <Cpu className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1">
            {totalCpuAllocated}c / {Math.round(totalRamAllocated / 1024)}GB
          </div>
          <span className="text-[11px] text-zinc-500 font-mono mt-0.5 block">
            Max: {settings?.maxCpu || 4}c / {Math.round((settings?.maxRam || 8192) / 1024)}GB
          </span>
        </div>
      </div>

      {/* Projects Showcase */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">Your Hosted Projects</h2>
            <span className="text-xs font-mono text-zinc-500">({projects.length})</span>
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="text-center py-16 border border-dashed border-zinc-800 rounded-2xl bg-zinc-900/20">
            <Boxes className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-zinc-300">No projects deployed yet</h3>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto mt-1 mb-4">
              Deploy your first Telegram Bot, Python API, or Static HTML site in an isolated Daytona sandbox.
            </p>
            <button
              onClick={onOpenCreateModal}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
            >
              Deploy Project
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onSelect={onSelectProject}
                onDeploy={onDeployProject}
                onStop={onStopProject}
                onRestart={onRestartProject}
                onDelete={onDeleteProject}
              />
            ))}
          </div>
        )}
      </div>

      {/* Architecture & Reliability Section */}
      <div className="p-5 rounded-2xl border border-zinc-800 bg-zinc-900/30 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="flex gap-3">
          <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 h-fit">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-semibold text-zinc-200">MTProto KeyError 0 Auto-Fix</h4>
            <p className="text-zinc-400 mt-1 leading-relaxed">
              Never crash on Telegram protocol layer handshakes. Outdated Pyrogram dependencies are automatically migrated to PyroFork with clean session verification.
            </p>
          </div>
        </div>

        <div className="flex gap-3">
          <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 h-fit">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-semibold text-zinc-200">Daytona Sandbox Isolation</h4>
            <p className="text-zinc-400 mt-1 leading-relaxed">
              Every project runs in its own sandbox with dedicated disk boundaries, isolated cgroups, and persistent workspace reconnects across restarts.
            </p>
          </div>
        </div>

        <div className="flex gap-3">
          <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 h-fit">
            <Globe className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-semibold text-zinc-200">Automatic Port & URL Routing</h4>
            <p className="text-zinc-400 mt-1 leading-relaxed">
              Web applications bind to 0.0.0.0, undergo automated health checks before being marked "Running", and receive instant public URLs.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
