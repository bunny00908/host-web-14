import React, { useState } from 'react';
import {
  Bot,
  ShieldCheck,
  AlertTriangle,
  Play,
  Square,
  RotateCw,
  CheckCircle2,
  XCircle,
  Plus,
  RefreshCw,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { Project } from '../types/index.js';
import { api } from '../api/client.js';
import { useToast } from '../context/ToastContext.js';

interface TelegramBotsViewProps {
  projects: Project[];
  onSelectProject: (project: Project) => void;
  onDeployProject: (project: Project) => void;
  onStopProject: (project: Project) => void;
  onRestartProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  onOpenCreateModal: () => void;
  onRefresh: () => void;
}

export const TelegramBotsView: React.FC<TelegramBotsViewProps> = ({
  projects,
  onSelectProject,
  onDeployProject,
  onStopProject,
  onRestartProject,
  onDeleteProject,
  onOpenCreateModal,
  onRefresh,
}) => {
  const { success, error } = useToast();
  const telegramBots = projects.filter((p) => p.type === 'telegram');

  const handleFixMtproto = async (bot: Project) => {
    try {
      success(`Triggering Telegram compatibility repair for ${bot.name}...`);
      await api.deployProject(bot.id);
      onRefresh();
    } catch (err: any) {
      error(`Repair failed: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Telegram MTProto Overview Header */}
      <div className="p-6 rounded-2xl border border-zinc-800 bg-gradient-to-r from-zinc-950 via-zinc-900 to-cyan-950/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              ● MTProto Protocol Layer 180+
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              KeyError: 0 Auto-Fix
            </span>
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            Telegram Bots & MTProto Runtime
          </h1>
          <p className="text-xs text-zinc-400 mt-1 max-w-xl leading-relaxed">
            Eliminate MTProto protocol handshake crashes (ReqPqMulti KeyError: 0). Outdated Pyrogram dependencies are automatically migrated to PyroFork with clean session verification and zero code changes.
          </p>
        </div>

        <button
          onClick={onOpenCreateModal}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold shadow-lg shadow-cyan-600/20 transition-all cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Telegram Bot</span>
        </button>
      </div>

      {/* Bots Grid */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">Configured Telegram Bots</h2>
            <span className="text-xs font-mono text-zinc-500">({telegramBots.length})</span>
          </div>
          <button
            onClick={onRefresh}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {telegramBots.length === 0 ? (
          <div className="text-center py-16 border border-dashed border-zinc-800 rounded-2xl bg-zinc-900/20">
            <Bot className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-zinc-300">No Telegram bots deployed</h3>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto mt-1 mb-4">
              Deploy your Pyrogram, PyroFork, or Telethon bot with automatic MTProto compatibility.
            </p>
            <button
              onClick={onOpenCreateModal}
              className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
            >
              Deploy Telegram Bot
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {telegramBots.map((bot) => {
              const compat = bot.telegramCompat;
              const isRunning = bot.status === 'running';

              return (
                <div
                  key={bot.id}
                  className="p-5 rounded-2xl border border-zinc-800 bg-zinc-950 hover:border-zinc-700 transition-all"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 shrink-0">
                        <Bot className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3
                            onClick={() => onSelectProject(bot)}
                            className="text-base font-semibold text-white hover:text-cyan-400 cursor-pointer transition-colors"
                          >
                            {bot.name}
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-medium ${
                              isRunning
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                            }`}
                          >
                            {bot.status.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 mt-1">{bot.description || 'Telegram Bot'}</p>
                        <div className="flex items-center gap-3 text-xs text-zinc-500 font-mono mt-2">
                          <span>Sandbox: {bot.sandboxId}</span>
                          <span>•</span>
                          <span>Entry: {bot.entryPoint || 'main.py'}</span>
                          <span>•</span>
                          <span>PID: {bot.pid || 'Inactive'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 self-start md:self-auto">
                      {isRunning ? (
                        <>
                          <button
                            onClick={() => onStopProject(bot)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-rose-400 text-xs font-semibold border border-zinc-800 transition-colors cursor-pointer"
                          >
                            <Square className="w-3.5 h-3.5" />
                            <span>Stop</span>
                          </button>
                          <button
                            onClick={() => onRestartProject(bot)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-amber-400 text-xs font-semibold border border-zinc-800 transition-colors cursor-pointer"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                            <span>Restart</span>
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => onDeployProject(bot)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold shadow-md shadow-cyan-600/20 transition-all cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Deploy Bot</span>
                        </button>
                      )}

                      <button
                        onClick={() => onSelectProject(bot)}
                        className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-semibold border border-zinc-800 transition-colors cursor-pointer"
                      >
                        Manage
                      </button>

                      <button
                        onClick={() => onDeleteProject(bot)}
                        className="p-1.5 rounded-lg bg-zinc-900 hover:bg-rose-950/40 text-zinc-500 hover:text-rose-400 border border-zinc-800 hover:border-rose-500/40 transition-colors cursor-pointer"
                        title="Delete Bot & Sandbox"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Compatibility Checklist Card (Requirement 11) */}
                  <div className="mt-4 pt-4 border-t border-zinc-800/80 bg-zinc-900/30 rounded-xl p-3.5">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck
                          className={`w-4 h-4 ${
                            compat?.repaired ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        />
                        <span className="text-xs font-semibold text-zinc-200">
                          MTProto Protocol Layer Status
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-zinc-400">
                        {compat?.repaired
                          ? '✓ Automatic Repair Completed'
                          : compat?.isOldMtproto
                          ? 'Outdated Pyrogram Detected'
                          : 'Compatible'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono pt-1">
                      <div className="flex items-center gap-1.5">
                        {compat?.steps.dependencyRepaired ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <div className="w-3.5 h-3.5 rounded-full border border-zinc-600 shrink-0" />
                        )}
                        <span className={compat?.steps.dependencyRepaired ? 'text-zinc-200' : 'text-zinc-500'}>
                          ✓ Dependency repaired
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {compat?.steps.sessionChecked ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <div className="w-3.5 h-3.5 rounded-full border border-zinc-600 shrink-0" />
                        )}
                        <span className={compat?.steps.sessionChecked ? 'text-zinc-200' : 'text-zinc-500'}>
                          ✓ Session checked
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {compat?.steps.libraryVerified ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <div className="w-3.5 h-3.5 rounded-full border border-zinc-600 shrink-0" />
                        )}
                        <span className={compat?.steps.libraryVerified ? 'text-zinc-200' : 'text-zinc-500'}>
                          ✓ Telegram library verified
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {compat?.steps.botRestarted ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <div className="w-3.5 h-3.5 rounded-full border border-zinc-600 shrink-0" />
                        )}
                        <span className={compat?.steps.botRestarted ? 'text-zinc-200' : 'text-zinc-500'}>
                          ✓ Bot restarted
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
