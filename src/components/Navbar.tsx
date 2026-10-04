import React from 'react';
import { Server, Plus, Cpu, Activity, ExternalLink, ShieldCheck } from 'lucide-react';
import { DaytonaSettings } from '../types/index.js';

interface NavbarProps {
  onOpenCreateModal: () => void;
  settings?: DaytonaSettings | null;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenCreateModal, settings }) => {
  return (
    <header className="h-14 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur-md px-4 flex items-center justify-between sticky top-0 z-40">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 via-purple-600 to-pink-500 p-0.5 flex items-center justify-center shadow-lg shadow-indigo-500/20">
          <div className="w-full h-full bg-zinc-950 rounded-[7px] flex items-center justify-center">
            <Server className="w-4 h-4 text-indigo-400" />
          </div>
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm tracking-tight text-white">Host Web 11</span>
            <span className="px-1.5 py-0.2 text-[10px] font-mono font-semibold rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              v11.4
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* Sandbox Status Badge */}
        <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-zinc-300">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-mono text-[11px] text-zinc-400">Sandbox:</span>
          <span className="font-medium text-emerald-400">
            {settings?.isConnected ? 'Daytona Cloud' : 'Isolated Daytona Mode'}
          </span>
          <span className="text-zinc-600">|</span>
          <span className="text-zinc-400 text-[11px]">
            Max: {settings?.maxCpu || 4}c / {Math.round((settings?.maxRam || 8192) / 1024)}GB
          </span>
        </div>

        {/* Quick New Project Button */}
        <button
          onClick={onOpenCreateModal}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all cursor-pointer active:scale-95"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Project</span>
        </button>
      </div>
    </header>
  );
};
