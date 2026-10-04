import React, { useState } from 'react';
import {
  Settings,
  Cpu,
  Layers,
  KeyRound,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Save,
  Activity,
  HardDrive,
  Eye,
  EyeOff,
  Boxes,
} from 'lucide-react';
import { DaytonaSettings } from '../types/index.js';
import { api } from '../api/client.js';
import { useToast } from '../context/ToastContext.js';

interface SettingsViewProps {
  settings: DaytonaSettings;
  onUpdateSettings: (newSettings: DaytonaSettings) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onUpdateSettings }) => {
  const { success, error } = useToast();
  const [serverUrl, setServerUrl] = useState(settings.serverUrl);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [showApiKey, setShowApiKey] = useState(false);
  const [target, setTarget] = useState(settings.target);
  const [maxCpu, setMaxCpu] = useState(settings.maxCpu);
  const [maxRam, setMaxRam] = useState(settings.maxRam);
  const [maxDisk, setMaxDisk] = useState(settings.maxDisk);

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    keyDetails?: {
      name?: string;
      organizationId?: string;
      permissions?: string[];
      sandboxesCount?: number;
    };
  } | null>(null);

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.testDaytona({ serverUrl, apiKey, target, maxCpu, maxRam, maxDisk });
      setTestResult(res);
      if (res.success) {
        success('Daytona connection test passed!');
      } else {
        error(res.message);
      }
    } catch (err: any) {
      setTestResult({ success: false, message: err.message });
      error(`Test failed: ${err.message}`);
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.saveSettings({
        serverUrl,
        apiKey,
        target,
        maxCpu,
        maxRam,
        maxDisk,
      });
      onUpdateSettings(updated);
      success('Settings saved successfully!');
    } catch (err: any) {
      error(`Failed to save settings: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-lg font-bold text-white tracking-tight">Daytona Sandbox & Platform Settings</h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Configure isolated execution environment, API authentication, and account resource quotas.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Daytona API Connection Card */}
        <div className="p-5 rounded-2xl border border-zinc-800 bg-zinc-950 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-white">Daytona Execution Environment</h2>
            </div>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold ${
                settings.isConnected
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
              }`}
            >
              {settings.isConnected ? '● Connected' : '● Isolated Local Mode'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-zinc-300 mb-1.5">Daytona Server API URL</label>
              <input
                type="text"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="https://app.daytona.io/api"
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-zinc-300 mb-1.5">Target Cloud Region</label>
              <input
                type="text"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="us-east / eu-central"
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-semibold text-zinc-300 mb-1.5">Daytona API Key</label>
              <div className="relative">
                <input
                  type={showApiKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="dtn_••••••••••••••••••••••••"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-3 pr-10 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey(!showApiKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors"
                  title={showApiKey ? 'Hide key' : 'Show key'}
                >
                  {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <span className="text-[11px] text-zinc-500 mt-1 block">
                API key remains isolated inside Host Web 11 and connects directly to Daytona Cloud.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-xs font-semibold text-zinc-200 border border-zinc-800 transition-colors cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{testing ? 'Testing Connection...' : 'Test Daytona Connection'}</span>
            </button>
          </div>

          {testResult && (
            <div
              className={`p-4 rounded-xl border text-xs space-y-2 ${
                testResult.success
                  ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-950/20 border-rose-500/30 text-rose-300'
              }`}
            >
              <div className="flex items-start gap-2">
                {testResult.success ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span className="font-mono font-medium">{testResult.message}</span>
              </div>

              {testResult.keyDetails && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2 pt-2 border-t border-emerald-500/20 text-[11px] font-mono text-zinc-300">
                  <div>
                    <span className="text-zinc-500 block text-[10px]">KEY NAME</span>
                    <span className="font-semibold text-white">{testResult.keyDetails.name || 'API Key'}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block text-[10px]">CLOUD SANDBOXES</span>
                    <span className="font-semibold text-white">{testResult.keyDetails.sandboxesCount ?? 1} active</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block text-[10px]">PERMISSIONS</span>
                    <span className="font-semibold text-white">{testResult.keyDetails.permissions?.length || 20} granted</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Resource Quotas & Limits (Requirement 6) */}
        <div className="p-5 rounded-2xl border border-zinc-800 bg-zinc-950 space-y-4">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-purple-400" />
            <h2 className="text-sm font-semibold text-white">Resource Quotas & Enforcement</h2>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Deployment requests are strictly validated against these limits. Unlimited resources are never promised.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-zinc-300 mb-1.5">Max CPU (Cores)</label>
              <input
                type="number"
                min="0.5"
                max="16"
                step="0.5"
                value={maxCpu}
                onChange={(e) => setMaxCpu(parseFloat(e.target.value))}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-zinc-300 mb-1.5">Max RAM (MB)</label>
              <input
                type="number"
                min="512"
                max="32768"
                step="512"
                value={maxRam}
                onChange={(e) => setMaxRam(parseInt(e.target.value, 10))}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-zinc-300 mb-1.5">Max Disk (GB)</label>
              <input
                type="number"
                min="1"
                max="100"
                step="1"
                value={maxDisk}
                onChange={(e) => setMaxDisk(parseInt(e.target.value, 10))}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-zinc-900/50 border border-zinc-800/80 text-[11px] font-mono text-zinc-400">
            <span className="text-zinc-200 font-semibold">Configured Free Tier Defaults: </span>
            1 Core CPU • 1024 MB RAM • 3 GB Disk
          </div>
        </div>

        {/* Save button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
