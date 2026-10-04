import React, { useState, useRef } from 'react';
import {
  Folder,
  FileText,
  Upload,
  Plus,
  Trash2,
  RefreshCw,
  FolderPlus,
  FileCode,
  File,
} from 'lucide-react';
import { FileItem } from '../types/index.js';
import { api } from '../api/client.js';
import { useToast } from '../context/ToastContext.js';

interface FileManagerProps {
  projectId: string;
  files: FileItem[];
  selectedPath?: string;
  onSelectFile: (path: string) => void;
  onRefresh: () => void;
}

export const FileManager: React.FC<FileManagerProps> = ({
  projectId,
  files,
  selectedPath,
  onSelectFile,
  onRefresh,
}) => {
  const { success, error } = useToast();
  const [newFileName, setNewFileName] = useState('');
  const [isCreatingFile, setIsCreatingFile] = useState(false);
  const [fileToDelete, setFileToDelete] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getFileIcon = (item: FileItem) => {
    if (item.type === 'directory') return <Folder className="w-4 h-4 text-indigo-400 shrink-0" />;
    if (item.name.endsWith('.py')) return <FileCode className="w-4 h-4 text-cyan-400 shrink-0" />;
    if (item.name.endsWith('.js') || item.name.endsWith('.ts'))
      return <FileCode className="w-4 h-4 text-amber-400 shrink-0" />;
    if (item.name.endsWith('.html')) return <FileText className="w-4 h-4 text-emerald-400 shrink-0" />;
    if (item.name.endsWith('.css')) return <FileText className="w-4 h-4 text-pink-400 shrink-0" />;
    if (item.name.endsWith('.json')) return <FileText className="w-4 h-4 text-purple-400 shrink-0" />;
    return <File className="w-4 h-4 text-zinc-400 shrink-0" />;
  };

  const handleCreateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFileName.trim()) return;

    try {
      await api.saveFileContent(projectId, newFileName.trim(), '');
      success(`File "${newFileName}" created`);
      setNewFileName('');
      setIsCreatingFile(false);
      onRefresh();
      onSelectFile(newFileName.trim());
    } catch (err: any) {
      error(`Failed to create file: ${err.message}`);
    }
  };

  const handleConfirmDeleteFile = async () => {
    if (!fileToDelete) return;
    try {
      await api.deleteFile(projectId, fileToDelete);
      success(`Deleted ${fileToDelete}`);
      setFileToDelete(null);
      onRefresh();
    } catch (err: any) {
      error(`Failed to delete: ${err.message}`);
    }
  };

  const handleDelete = (e: React.MouseEvent, path: string) => {
    e.stopPropagation();
    setFileToDelete(path);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      await api.uploadFile(projectId, file);
      success(`Uploaded ${file.name}`);
      onRefresh();
    } catch (err: any) {
      error(`Upload failed: ${err.message}`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const renderTree = (items: FileItem[], depth = 0) => {
    return items.map((item) => (
      <div key={item.path}>
        <div
          onClick={() => item.type === 'file' && onSelectFile(item.path)}
          className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-mono transition-colors cursor-pointer group ${
            selectedPath === item.path
              ? 'bg-indigo-600/20 text-indigo-300 font-semibold'
              : 'text-zinc-300 hover:bg-zinc-800/60'
          }`}
          style={{ paddingLeft: `${depth * 14 + 10}px` }}
        >
          <div className="flex items-center gap-2 truncate">
            {getFileIcon(item)}
            <span className="truncate">{item.name}</span>
          </div>

          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={(e) => handleDelete(e, item.path)}
              className="p-1 text-zinc-500 hover:text-rose-400 rounded transition-colors"
              title="Delete"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {item.type === 'directory' && item.children && renderTree(item.children, depth + 1)}
      </div>
    ));
  };

  return (
    <div className="flex flex-col h-[520px] rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden">
      {/* File Manager Toolbar */}
      <div className="h-10 border-b border-zinc-800 bg-zinc-900/90 px-3 flex items-center justify-between text-xs">
        <span className="font-semibold text-zinc-200">Sandbox Files</span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setIsCreatingFile(true)}
            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            title="New File"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Upload File or ZIP"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRefresh}
            className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileUpload}
        className="hidden"
        accept=".py,.js,.ts,.html,.css,.json,.txt,.md,.zip"
      />

      {/* New File Inline Form */}
      {isCreatingFile && (
        <form onSubmit={handleCreateFile} className="p-2 border-b border-zinc-800 flex items-center gap-2">
          <input
            type="text"
            value={newFileName}
            onChange={(e) => setNewFileName(e.target.value)}
            placeholder="e.g. main.py, bot.py, styles.css"
            className="flex-1 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs text-white focus:outline-none"
            autoFocus
          />
          <button
            type="submit"
            className="px-2 py-1 rounded bg-indigo-600 text-white text-xs font-semibold"
          >
            Create
          </button>
          <button
            type="button"
            onClick={() => setIsCreatingFile(false)}
            className="px-2 py-1 text-xs text-zinc-400 hover:text-white"
          >
            Cancel
          </button>
        </form>
      )}

      {/* File Deletion Confirmation Banner */}
      {fileToDelete && (
        <div className="p-2.5 bg-rose-950/40 border-b border-rose-500/30 flex items-center justify-between gap-2 text-xs">
          <div className="truncate text-rose-200">
            Delete <strong className="font-semibold text-white">{fileToDelete}</strong>?
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleConfirmDeleteFile}
              className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold text-[11px] transition-colors cursor-pointer"
            >
              Delete
            </button>
            <button
              onClick={() => setFileToDelete(null)}
              className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[11px] transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* File Tree List */}
      <div className="flex-1 p-2 overflow-y-auto space-y-0.5">
        {files.length === 0 ? (
          <div className="text-center py-10 text-xs text-zinc-500">No files in sandbox workspace</div>
        ) : (
          renderTree(files)
        )}
      </div>
    </div>
  );
};
