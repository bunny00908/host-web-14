import React from 'react';
import {
  Bot,
  Globe,
  FileCode,
  Server,
  Play,
  Square,
  RotateCw,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  AlertTriangle,
  Cpu,
  Trash2,
} from 'lucide-react';
import { Project } from '../types/index.js';

interface ProjectCardProps {
  project: Project;
  onSelect: (project: Project) => void;
  onDeploy: (project: Project) => void;
  onStop: (project: Project) => void;
  onRestart: (project: Project) => void;
  onDelete: (project: Project) => void;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({
  project,
  onSelect,
  onDeploy,
  onStop,
  onRestart,
  onDelete,
}) => {
  const getTypeIcon = () => {
    switch (project.type) {
      case 'telegram':
        return <Bot className="w-4 h-4 text-cyan-400" />;
      case 'python-api':
        return <Server className="w-4 h-4 text-indigo-400" />;
      case 'static':
        return <Globe className="w-4 h-4 text-emerald-400" />;
      case 'nodejs':
        return <FileCode className="w-4 h-4 text-amber-400" />;
      default:
        return <Server className="w-4 h-4 text-zinc-400" />;
    }
  };

  const getStatusBadge = () => {
    switch (project.status) {
      case 'running':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Running
          </span>
        );
      case 'deploying':
      case 'building':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <RotateCw className="w-3 h-3 animate-spin" />
            Deploying
          </span>
        );
      case 'repairing':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <AlertTriangle className="w-3 h-3 text-amber-400 animate-pulse" />
            Repairing MTProto
          </span>
        );
      case 'sandbox_unavailable':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <AlertTriangle className="w-3 h-3 text-rose-400" />
            Sandbox Unavailable
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
            Failed
          </span>
        );
      case 'stopped':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-800 text-zinc-400 border border-zinc-700">
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" />
            Stopped
          </span>
        );
    }
  };

  return (
    <div className="group rounded-xl border border-zinc-800/80 bg-zinc-900/40 hover:bg-zinc-900/70 hover:border-zinc-700 transition-all p-4.5 flex flex-col justify-between">
      <div>
        <div className="flex items-start justify-between gap-3 mb-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-zinc-800 border border-zinc-700/60 flex items-center justify-center shrink-0">
              {getTypeIcon()}
            </div>
            <div>
              <h3
                onClick={() => onSelect(project)}
                className="text-sm font-semibold text-white hover:text-indigo-400 cursor-pointer transition-colors"
              >
                {project.name}
              </h3>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[11px] font-mono text-zinc-500 uppercase">{project.type}</span>
                <span className="text-zinc-700">•</span>
                <span className="text-[11px] font-mono text-zinc-400">{project.sandboxId}</span>
              </div>
            </div>
          </div>
          <div>{getStatusBadge()}</div>
        </div>

        {project.description && (
          <p className="text-xs text-zinc-400 line-clamp-2 mb-3 leading-relaxed">
            {project.description}
          </p>
        )}

        {/* Telegram MTProto Auto-Fix badge */}
        {project.type === 'telegram' && project.telegramCompat && (
          <div className="mb-3 px-2.5 py-1.5 rounded-lg bg-zinc-950/60 border border-zinc-800 flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1.5 text-zinc-300">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>MTProto Compatibility:</span>
            </div>
            <span
              className={`font-mono font-medium ${
                project.telegramCompat.repaired
                  ? 'text-emerald-400'
                  : project.telegramCompat.isOldMtproto
                  ? 'text-amber-400'
                  : 'text-zinc-400'
              }`}
            >
              {project.telegramCompat.repaired
                ? 'Repaired (PyroFork)'
                : project.telegramCompat.isOldMtproto
                ? 'Outdated (Auto-Fix on deploy)'
                : 'Compatible'}
            </span>
          </div>
        )}

        {/* Web Port & Public URL */}
        {(project.assignedPort || project.port) && (
          <div className="mb-3 px-2.5 py-1.5 rounded-lg bg-zinc-950/60 border border-zinc-800 flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1.5 text-zinc-400">
              <Globe className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span>Port: {project.assignedPort || project.port}</span>
            </div>
            {project.status === 'running' && project.publicUrl ? (
              <a
                href={project.publicUrl}
                target="_blank"
                rel="noreferrer"
                className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-mono font-medium transition-colors"
              >
                <span>Open URL</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            ) : (
              <span className="text-zinc-600 font-mono">Offline</span>
            )}
          </div>
        )}

        {/* Resources metadata */}
        <div className="grid grid-cols-3 gap-2 py-2 border-t border-zinc-800/60 text-[11px] font-mono text-zinc-400">
          <div>
            <span className="text-zinc-500 block text-[10px]">CPU</span>
            <span className="text-zinc-300">{project.resources.cpu} core</span>
          </div>
          <div>
            <span className="text-zinc-500 block text-[10px]">RAM</span>
            <span className="text-zinc-300">{project.resources.ram} MB</span>
          </div>
          <div>
            <span className="text-zinc-500 block text-[10px]">RESTARTS</span>
            <span className="text-zinc-300">{project.restartCount || 0} / {project.maxRestarts || 3}</span>
          </div>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex items-center justify-between pt-3 mt-2 border-t border-zinc-800/60">
        <div className="flex items-center gap-1.5">
          {project.status === 'running' ? (
            <>
              <button
                onClick={() => onStop(project)}
                className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-all cursor-pointer"
                title="Stop"
              >
                <Square className="w-3.5 h-3.5 text-rose-400" />
              </button>
              <button
                onClick={() => onRestart(project)}
                className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-all cursor-pointer"
                title="Restart"
              >
                <RotateCw className="w-3.5 h-3.5 text-amber-400" />
              </button>
            </>
          ) : (
            <button
              onClick={() => onDeploy(project)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer active:scale-95"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Deploy</span>
            </button>
          )}

          <button
            onClick={() => onDelete(project)}
            className="p-1.5 rounded-lg bg-zinc-800/80 hover:bg-rose-950/50 text-zinc-400 hover:text-rose-400 border border-zinc-700/60 hover:border-rose-500/40 transition-all cursor-pointer"
            title="Delete Project & Sandbox"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          onClick={() => onSelect(project)}
          className="flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-indigo-400 transition-colors cursor-pointer"
        >
          <span>Manage</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
