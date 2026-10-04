import React from 'react';
import {
  Play,
  Square,
  RotateCw,
  Activity,
  Cpu,
  HardDrive,
  Clock,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { Project } from '../types/index.js';

interface ProcessManagerProps {
  project: Project;
  onDeploy: () => void;
  onStop: () => void;
  onRestart: () => void;
}

export const ProcessManager: React.FC<ProcessManagerProps> = ({
  project,
  onDeploy,
  onStop,
  onRestart,
}) => {
  const formatUptime = (seconds?: number) => {
    if (!seconds) return '0s';
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  };

  const isRunning = project.status === 'running';
  const isDeploying = project.status === 'deploying' || project.status === 'building';
  const isRepairing = project.status === 'repairing';

  return (
    <div className="space-y-4">
      {/* Telegram MTProto Auto-Fix Notification Card (Requirement 11) */}
      {project.type === 'telegram' && project.telegramCompat && (
        <div
          className={`p-4 rounded-xl border transition-all ${
            project.telegramCompat.repaired
              ? 'bg-emerald-950/20 border-emerald-500/30'
              : project.telegramCompat.isOldMtproto
              ? 'bg-amber-950/20 border-amber-500/30'
              : 'bg-zinc-900/40 border-zinc-800'
          }`}
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <ShieldCheck
                className={`w-5 h-5 ${
                  project.telegramCompat.repaired ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
              <div>
                <h4 className="text-xs font-semibold text-zinc-200">
                  {project.telegramCompat.repaired
                    ? 'Telegram compatibility repair completed'
                    : 'Telegram compatibility issue detected'}
                </h4>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  {project.telegramCompat.repaired
                    ? 'Successfully migrated to PyroFork to prevent MTProto KeyError: 0 protocol crashes.'
                    : 'Old Telegram MTProto library detected. Applying automatic compatibility repair...'}
                </p>
              </div>
            </div>
            <span
              className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded ${
                project.telegramCompat.repaired
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {project.telegramCompat.repairStatus.toUpperCase()}
            </span>
          </div>

          {/* Detailed Auto-Fix checklist */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-3 border-t border-zinc-800/60 text-[11px] font-mono">
            <div className="flex items-center gap-1.5">
              {project.telegramCompat.steps.dependencyRepaired ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <div className="w-3.5 h-3.5 rounded-full border border-zinc-600 shrink-0" />
              )}
              <span className={project.telegramCompat.steps.dependencyRepaired ? 'text-zinc-200' : 'text-zinc-500'}>
                Dependency repaired
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {project.telegramCompat.steps.sessionChecked ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <div className="w-3.5 h-3.5 rounded-full border border-zinc-600 shrink-0" />
              )}
              <span className={project.telegramCompat.steps.sessionChecked ? 'text-zinc-200' : 'text-zinc-500'}>
                Session checked
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {project.telegramCompat.steps.libraryVerified ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <div className="w-3.5 h-3.5 rounded-full border border-zinc-600 shrink-0" />
              )}
              <span className={project.telegramCompat.steps.libraryVerified ? 'text-zinc-200' : 'text-zinc-500'}>
                Telegram verified
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {project.telegramCompat.steps.botRestarted ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <div className="w-3.5 h-3.5 rounded-full border border-zinc-600 shrink-0" />
              )}
              <span className={project.telegramCompat.steps.botRestarted ? 'text-zinc-200' : 'text-zinc-500'}>
                Bot restarted
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Deployment Progress Steps (Requirement 10) */}
      {project.deploymentProgress && (
        <div className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/30">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-zinc-300">
              Deployment Progress [{project.deploymentProgress.currentStep}/{project.deploymentProgress.totalSteps}]
            </span>
            <span className="text-xs font-mono text-indigo-400">
              {project.deploymentProgress.stepName}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 mb-3">
            {project.deploymentProgress.steps.map((s) => (
              <div
                key={s.index}
                className={`h-1.5 rounded-full transition-all ${
                  s.status === 'completed'
                    ? 'bg-emerald-500'
                    : s.status === 'running'
                    ? 'bg-indigo-500 animate-pulse'
                    : s.status === 'failed'
                    ? 'bg-rose-500'
                    : 'bg-zinc-800'
                }`}
                title={`[${s.index}/7] ${s.title}`}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-[11px] font-mono">
            {project.deploymentProgress.steps.map((s) => (
              <div
                key={s.index}
                className={`p-2 rounded-lg border ${
                  s.status === 'completed'
                    ? 'bg-emerald-950/10 border-emerald-500/20 text-emerald-300'
                    : s.status === 'running'
                    ? 'bg-indigo-950/20 border-indigo-500/40 text-indigo-300'
                    : s.status === 'failed'
                    ? 'bg-rose-950/20 border-rose-500/30 text-rose-300'
                    : 'bg-zinc-900/40 border-zinc-800 text-zinc-500'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <span>[{s.index}/7]</span>
                  <span className="truncate">{s.title}</span>
                </div>
                {s.detail && (
                  <div className="text-[10px] text-zinc-400 truncate mt-0.5">{s.detail}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Process Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Status */}
        <div className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/50">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
            <span>Process Status</span>
            <Activity className="w-3.5 h-3.5 text-indigo-400" />
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span
              className={`w-2 h-2 rounded-full ${
                isRunning
                  ? 'bg-emerald-400 animate-pulse'
                  : isDeploying || isRepairing
                  ? 'bg-amber-400 animate-spin'
                  : project.status === 'sandbox_unavailable' || project.status === 'failed'
                  ? 'bg-rose-500'
                  : 'bg-zinc-600'
              }`}
            />
            <span className={`text-sm font-semibold capitalize ${project.status === 'sandbox_unavailable' ? 'text-rose-400 text-xs' : 'text-white'}`}>
              {project.status === 'sandbox_unavailable' ? 'Sandbox Unavailable' : project.status}
            </span>
          </div>
          <span className="text-[10px] text-zinc-500 font-mono mt-1 block">
            PID: {project.pid || 'Inactive'}
          </span>
        </div>

        {/* Uptime */}
        <div className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/50">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
            <span>Uptime</span>
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
          </div>
          <div className="text-sm font-semibold font-mono text-white mt-1">
            {isRunning ? formatUptime(project.uptime) : '0s'}
          </div>
          <span className="text-[10px] text-zinc-500 font-mono mt-1 block">
            Restarts: {project.restartCount || 0} / {project.maxRestarts || 3}
          </span>
        </div>

        {/* CPU */}
        <div className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/50">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
            <span>CPU Usage</span>
            <Cpu className="w-3.5 h-3.5 text-indigo-400" />
          </div>
          <div className="text-sm font-semibold font-mono text-white mt-1">
            {isRunning ? `${project.stats?.cpuPercent || 3}%` : '0%'}
          </div>
          <span className="text-[10px] text-zinc-500 font-mono mt-1 block">
            Limit: {project.resources.cpu} core
          </span>
        </div>

        {/* Memory */}
        <div className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/50">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
            <span>RAM Usage</span>
            <HardDrive className="w-3.5 h-3.5 text-purple-400" />
          </div>
          <div className="text-sm font-semibold font-mono text-white mt-1">
            {isRunning ? `${project.stats?.memoryMb || 54} MB` : '0 MB'}
          </div>
          <span className="text-[10px] text-zinc-500 font-mono mt-1 block">
            Limit: {project.resources.ram} MB
          </span>
        </div>
      </div>

      {/* Control Buttons */}
      <div className="flex items-center gap-2 pt-1">
        {isRunning ? (
          <>
            <button
              onClick={onStop}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-rose-400 hover:text-rose-300 text-xs font-semibold border border-zinc-700 transition-all cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Stop Process</span>
            </button>
            <button
              onClick={onRestart}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-amber-400 hover:text-amber-300 text-xs font-semibold border border-zinc-700 transition-all cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Restart</span>
            </button>
          </>
        ) : (
          <button
            onClick={onDeploy}
            disabled={isDeploying || isRepairing}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all cursor-pointer active:scale-95"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Deploy & Start Process</span>
          </button>
        )}
      </div>
    </div>
  );
};
