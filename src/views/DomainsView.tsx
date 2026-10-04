import React, { useState } from 'react';
import {
  Globe,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Activity,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';
import { Project } from '../types/index.js';
import { useToast } from '../context/ToastContext.js';

interface DomainsViewProps {
  projects: Project[];
  onRefresh: () => void;
}

export const DomainsView: React.FC<DomainsViewProps> = ({ projects, onRefresh }) => {
  const { success } = useToast();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const webProjects = projects.filter(
    (p) => p.type !== 'telegram' && (p.assignedPort || p.port)
  );

  const handleCopyUrl = (projectId: string, url: string) => {
    const fullUrl = `${window.location.origin}${url}`;
    navigator.clipboard.writeText(fullUrl);
    setCopiedId(projectId);
    success(`Copied: ${fullUrl}`);
    setTimeout(() => setCopiedId(null), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="p-6 rounded-2xl border border-zinc-800 bg-gradient-to-r from-zinc-950 via-zinc-900 to-indigo-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              Networking & Routing
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              0.0.0.0 Binding
            </span>
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            Domains & Port Forwarding
          </h1>
          <p className="text-xs text-zinc-400 mt-1 max-w-xl leading-relaxed">
            Automatic port discovery and reverse proxy routing for Python APIs, Static Websites, and Node.js applications.
          </p>
        </div>

        <button
          onClick={onRefresh}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-semibold border border-zinc-800 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Routing</span>
        </button>
      </div>

      {/* Routing Table */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
        <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">Active Routing Rules</h2>
          </div>
          <span className="text-xs text-zinc-500 font-mono">({webProjects.length} endpoints)</span>
        </div>

        {webProjects.length === 0 ? (
          <div className="text-center py-16 text-zinc-500 text-xs">
            No web projects with exposed ports currently deployed.
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/80">
            {webProjects.map((p) => {
              const isRunning = p.status === 'running';
              const port = p.assignedPort || p.port;
              const publicUrl = p.publicUrl || `/proxy/${p.id}/`;

              return (
                <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-900/30 transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 mt-0.5">
                      <Globe className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white">{p.name}</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-zinc-800 text-zinc-400">
                          {p.type}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-zinc-400 font-mono mt-1">
                        <span>Internal: <strong className="text-zinc-200">0.0.0.0:{port}</strong></span>
                        <span>•</span>
                        <span>Endpoint: <code className="text-indigo-400">{publicUrl}</code></span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium font-mono ${
                        isRunning
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-600'}`} />
                      {isRunning ? 'Online & Healthy' : 'Offline'}
                    </span>

                    <button
                      onClick={() => handleCopyUrl(p.id, publicUrl)}
                      className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 transition-colors cursor-pointer"
                      title="Copy Public URL"
                    >
                      {copiedId === p.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>

                    {isRunning && (
                      <a
                        href={publicUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-sm transition-all"
                      >
                        <span>Open Site</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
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
