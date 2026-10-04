import React from 'react';
import {
  LayoutDashboard,
  Boxes,
  Bot,
  Globe,
  Settings,
  Cpu,
  Shield,
  Layers,
} from 'lucide-react';
import { Project } from '../types/index.js';

export type NavView = 'dashboard' | 'projects' | 'telegram-bots' | 'domains' | 'settings';

interface SidebarProps {
  currentView: NavView;
  onNavigate: (view: NavView) => void;
  projects: Project[];
}

export const Sidebar: React.FC<SidebarProps> = ({ currentView, onNavigate, projects }) => {
  const telegramCount = projects.filter((p) => p.type === 'telegram').length;
  const runningCount = projects.filter((p) => p.status === 'running').length;
  const mtprotoRepairedCount = projects.filter(
    (p) => p.telegramCompat?.repaired || p.telegramCompat?.isOldMtproto
  ).length;

  const navItems = [
    {
      id: 'dashboard' as NavView,
      label: 'Dashboard',
      icon: LayoutDashboard,
      badge: runningCount > 0 ? `${runningCount} active` : undefined,
      badgeColor: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    },
    {
      id: 'projects' as NavView,
      label: 'Projects',
      icon: Boxes,
      badge: `${projects.length}`,
      badgeColor: 'text-zinc-400 bg-zinc-800 border-zinc-700',
    },
    {
      id: 'telegram-bots' as NavView,
      label: 'Telegram Bots',
      icon: Bot,
      badge: telegramCount > 0 ? `${telegramCount}` : undefined,
      extraBadge: mtprotoRepairedCount > 0 ? 'MTProto Fix' : undefined,
      badgeColor: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
    },
    {
      id: 'domains' as NavView,
      label: 'Domains & Ports',
      icon: Globe,
    },
    {
      id: 'settings' as NavView,
      label: 'Daytona Settings',
      icon: Settings,
    },
  ];

  return (
    <aside className="w-60 border-r border-zinc-800 bg-zinc-950 flex flex-col shrink-0">
      <div className="p-3">
        <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 font-mono">
          Platform Navigation
        </div>
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  isActive
                    ? 'bg-zinc-800/90 text-white shadow-sm border border-zinc-700/60'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      isActive ? 'text-indigo-400' : 'text-zinc-500'
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {item.extraBadge && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20">
                      {item.extraBadge}
                    </span>
                  )}
                  {item.badge && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded font-mono border ${
                        item.badgeColor || 'text-zinc-400 bg-zinc-800 border-zinc-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Daytona Sandbox Architecture Card */}
      <div className="mt-auto p-3 m-3 rounded-xl border border-zinc-800/80 bg-zinc-900/40">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300 mb-1.5">
          <Layers className="w-3.5 h-3.5 text-indigo-400" />
          <span>Daytona Isolated Env</span>
        </div>
        <p className="text-[11px] text-zinc-500 leading-relaxed">
          Each project runs in its own isolated sandbox environment with dedicated cgroups & restart management.
        </p>
      </div>
    </aside>
  );
};
