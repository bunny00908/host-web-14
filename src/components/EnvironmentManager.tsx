import React, { useState } from 'react';
import { Plus, Trash2, Eye, EyeOff, Save, KeyRound } from 'lucide-react';
import { api } from '../api/client.js';
import { useToast } from '../context/ToastContext.js';

interface EnvironmentManagerProps {
  projectId: string;
  initialEnv: Record<string, string>;
  onSaved: () => void;
}

export const EnvironmentManager: React.FC<EnvironmentManagerProps> = ({
  projectId,
  initialEnv,
  onSaved,
}) => {
  const { success, error } = useToast();
  const [envPairs, setEnvPairs] = useState<{ key: string; value: string; masked: boolean }[]>(
    Object.entries(initialEnv || {}).map(([key, value]) => ({
      key,
      value,
      masked: /token|secret|password|key|hash|auth/i.test(key),
    }))
  );
  const [saving, setSaving] = useState(false);

  const handleAdd = () => {
    setEnvPairs([...envPairs, { key: '', value: '', masked: false }]);
  };

  const handleRemove = (idx: number) => {
    setEnvPairs(envPairs.filter((_, i) => i !== idx));
  };

  const handleUpdate = (idx: number, field: 'key' | 'value', val: string) => {
    const updated = [...envPairs];
    updated[idx][field] = val;
    if (field === 'key') {
      updated[idx].masked = /token|secret|password|key|hash|auth/i.test(val);
    }
    setEnvPairs(updated);
  };

  const toggleMask = (idx: number) => {
    const updated = [...envPairs];
    updated[idx].masked = !updated[idx].masked;
    setEnvPairs(updated);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const finalEnv: Record<string, string> = {};
      for (const pair of envPairs) {
        if (pair.key.trim()) {
          finalEnv[pair.key.trim()] = pair.value;
        }
      }

      await api.updateProject(projectId, { env: finalEnv });
      success('Environment variables updated successfully');
      onSaved();
    } catch (err: any) {
      error(`Failed to update environment: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-indigo-400" />
          <h3 className="text-sm font-semibold text-white">Environment Variables</h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleAdd}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Variable</span>
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white transition-all cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      <p className="text-xs text-zinc-400 leading-relaxed">
        Configure runtime environment variables injected into the Daytona sandbox. Secrets are masked in execution logs.
      </p>

      {/* Variables list */}
      <div className="space-y-2.5">
        {envPairs.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-lg">
            No environment variables configured. Click "Add Variable" to add BOT_TOKEN, API_ID, PORT, etc.
          </div>
        ) : (
          envPairs.map((pair, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={pair.key}
                onChange={(e) => handleUpdate(idx, 'key', e.target.value)}
                placeholder="KEY (e.g. BOT_TOKEN)"
                className="w-1/3 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-zinc-700"
              />
              <div className="relative flex-1">
                <input
                  type={pair.masked ? 'password' : 'text'}
                  value={pair.value}
                  onChange={(e) => handleUpdate(idx, 'value', e.target.value)}
                  placeholder="VALUE"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-3 pr-9 py-2 text-xs text-white font-mono focus:outline-none focus:border-zinc-700"
                />
                <button
                  type="button"
                  onClick={() => toggleMask(idx)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                  title={pair.masked ? 'Show value' : 'Mask value'}
                >
                  {pair.masked ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
              </div>
              <button
                onClick={() => handleRemove(idx)}
                className="p-2 text-zinc-500 hover:text-rose-400 rounded-lg hover:bg-zinc-900 transition-colors"
                title="Remove"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
