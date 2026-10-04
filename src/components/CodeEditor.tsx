import React, { useState, useEffect } from 'react';
import { Save, FileCode, Check } from 'lucide-react';
import { api } from '../api/client.js';
import { useToast } from '../context/ToastContext.js';

interface CodeEditorProps {
  projectId: string;
  filePath: string;
  initialContent: string;
  onSaved?: () => void;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  projectId,
  filePath,
  initialContent,
  onSaved,
}) => {
  const { success, error } = useToast();
  const [content, setContent] = useState(initialContent);
  const [saving, setSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(true);

  useEffect(() => {
    setContent(initialContent);
    setIsSaved(true);
  }, [filePath, initialContent]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.saveFileContent(projectId, filePath, content);
      setIsSaved(true);
      success(`Saved ${filePath}`);
      onSaved?.();
    } catch (err: any) {
      error(`Save failed: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Ctrl+S or Cmd+S
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      handleSave();
    }

    // Tab key support
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const val = target.value;
      target.value = val.substring(0, start) + '    ' + val.substring(end);
      target.selectionStart = target.selectionEnd = start + 4;
      setContent(target.value);
      setIsSaved(false);
    }
  };

  const lines = content.split('\n');

  return (
    <div className="flex flex-col h-[520px] rounded-xl border border-zinc-800 bg-zinc-950 font-mono shadow-xl overflow-hidden">
      {/* Editor Header */}
      <div className="h-10 border-b border-zinc-800 bg-zinc-900/90 px-3.5 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-zinc-300">
          <FileCode className="w-3.5 h-3.5 text-indigo-400" />
          <span className="font-semibold text-zinc-200">{filePath}</span>
          {!isSaved && (
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" title="Unsaved changes" />
          )}
        </div>

        <button
          onClick={handleSave}
          disabled={saving || isSaved}
          className="flex items-center gap-1.5 px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-semibold transition-all cursor-pointer"
        >
          {isSaved ? <Check className="w-3 h-3 text-emerald-300" /> : <Save className="w-3 h-3" />}
          <span>{isSaved ? 'Saved' : 'Save (Ctrl+S)'}</span>
        </button>
      </div>

      {/* Editor Area with Line Numbers */}
      <div className="flex-1 flex overflow-hidden">
        {/* Line Numbers */}
        <div className="w-12 bg-zinc-900/40 border-r border-zinc-800/80 py-3 select-none text-right pr-3 text-[11px] text-zinc-600 font-mono">
          {lines.map((_, i) => (
            <div key={i} className="leading-6">
              {i + 1}
            </div>
          ))}
        </div>

        {/* Textarea */}
        <textarea
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            setIsSaved(false);
          }}
          onKeyDown={handleKeyDown}
          className="flex-1 p-3 bg-transparent text-xs text-zinc-200 font-mono leading-6 resize-none focus:outline-none scrollbar-thin scrollbar-thumb-zinc-800"
          spellCheck={false}
        />
      </div>
    </div>
  );
};
