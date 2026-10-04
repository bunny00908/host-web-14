import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Terminal as TerminalIcon,
  Copy,
  Check,
  Trash2,
  Send,
  Loader2,
  RefreshCw,
  Radio,
  KeyRound,
  ShieldAlert,
  Search,
  ChevronDown,
  ArrowDown,
  Eye,
  EyeOff,
} from 'lucide-react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { LogEntry } from '../types/index.js';
import { api } from '../api/client.js';
import { useToast } from '../context/ToastContext.js';

interface TerminalProps {
  projectId: string;
  logs: LogEntry[];
  onClearLogs: () => void;
  isRunning?: boolean;
}

export const Terminal: React.FC<TerminalProps> = ({
  projectId,
  logs,
  onClearLogs,
  isRunning = false,
}) => {
  const { success, error, info } = useToast();
  const [copied, setCopied] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [mode, setMode] = useState<'process' | 'shell'>('process');
  const [commandInput, setCommandInput] = useState('');
  const [executing, setExecuting] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Telegram Login Prompt state
  const [telegramOtpInput, setTelegramOtpInput] = useState('');
  const [maskOtp, setMaskOtp] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [detectedPrompt, setDetectedPrompt] = useState<string | null>(null);

  const xtermContainerRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Detect Telegram interactive prompt from logs or terminal output
  useEffect(() => {
    const recentLogs = logs.slice(-15);
    let promptFound: string | null = null;

    for (const l of recentLogs) {
      const msg = l.message.toLowerCase();
      if (msg.includes('confirmation code has been sent') || msg.includes('enter confirmation code')) {
        promptFound = 'Waiting for Telegram confirmation code...';
        break;
      }
      if (msg.includes('enter phone number') || msg.includes('phone number:')) {
        promptFound = 'Telegram requesting phone number...';
        break;
      }
      if (msg.includes('enter password') || msg.includes('two-step verification') || msg.includes('2fa password')) {
        promptFound = 'Telegram requesting 2FA password...';
        break;
      }
    }

    setDetectedPrompt(promptFound);
  }, [logs]);

  // Connect WebSocket to /api/projects/:id/terminal/ws
  const connectWebSocket = useCallback(() => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/projects/${projectId}/terminal/ws`;

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        xtermRef.current?.writeln('\x1b[32m[Host Web 12] Connected to project interactive terminal PTY.\x1b[0m');
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          if (parsed.type === 'data' && parsed.data) {
            xtermRef.current?.write(parsed.data);
          } else if (parsed.type === 'status') {
            if (parsed.hasActiveProcess) {
              setMode('process');
            }
          }
        } catch {
          xtermRef.current?.write(event.data);
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        // Automatic reconnection attempt after 3s
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(() => {
          connectWebSocket();
        }, 3000);
      };

      ws.onerror = () => {
        setWsConnected(false);
      };
    } catch (err: any) {
      console.warn('[Terminal] WebSocket connection error:', err);
    }
  }, [projectId]);

  // Initialize xterm.js instance
  useEffect(() => {
    if (!xtermContainerRef.current) return;

    const term = new XTerm({
      cursorBlink: true,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      fontSize: 12,
      lineHeight: 1.25,
      theme: {
        background: '#09090b',
        foreground: '#f4f4f5',
        cursor: '#818cf8',
        selectionBackground: 'rgba(99, 102, 241, 0.3)',
        black: '#18181b',
        red: '#f43f5e',
        green: '#10b981',
        yellow: '#f59e0b',
        blue: '#6366f1',
        magenta: '#d946ef',
        cyan: '#06b6d4',
        white: '#fafafa',
        brightBlack: '#71717a',
        brightRed: '#fb7185',
        brightGreen: '#34d399',
        brightYellow: '#fbbf24',
        brightBlue: '#818cf8',
        brightMagenta: '#e879f9',
        brightCyan: '#22d3ee',
        brightWhite: '#ffffff',
      },
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(xtermContainerRef.current);
    fitAddon.fit();

    xtermRef.current = term;
    fitAddonRef.current = fitAddon;

    // Handle user keystrokes in xterm
    term.onData((data) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'input', data }));
      } else {
        // Fallback to REST input endpoint
        api.sendTerminalInput(projectId, data).catch(() => {});
      }
    });

    // Populate initial logs into terminal
    if (logs.length > 0) {
      term.writeln('\x1b[90m--- Saved Project Logs ---\x1b[0m');
      logs.slice(-100).forEach((l) => {
        let prefix = '\x1b[90m';
        if (l.level === 'error') prefix = '\x1b[31m';
        else if (l.level === 'warn') prefix = '\x1b[33m';
        else if (l.level === 'success') prefix = '\x1b[32m';
        term.writeln(`${prefix}[${new Date(l.timestamp).toLocaleTimeString()}] [${l.source.toUpperCase()}] ${l.message}\x1b[0m`);
      });
      term.writeln('\x1b[90m--- Live Process PTY Session ---\x1b[0m');
    }

    connectWebSocket();

    const handleResize = () => {
      try {
        fitAddon.fit();
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
        }
      } catch {
        // ignore
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
      }
      term.dispose();
    };
  }, [projectId, connectWebSocket]);

  // Synchronize new log entries into terminal output
  const lastLogIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!xtermRef.current || logs.length === 0) return;
    const latest = logs[logs.length - 1];
    if (latest.id === lastLogIdRef.current) return;
    lastLogIdRef.current = latest.id;

    let color = '\x1b[37m';
    if (latest.level === 'error') color = '\x1b[31m';
    else if (latest.level === 'warn') color = '\x1b[33m';
    else if (latest.level === 'success') color = '\x1b[32m';
    else if (latest.source === 'compat') color = '\x1b[36m';

    xtermRef.current.writeln(`${color}[${latest.source.toUpperCase()}] ${latest.message}\x1b[0m`);
  }, [logs]);

  // Dedicated Telegram OTP / 2FA submission handler
  const handleSendTelegramInput = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!telegramOtpInput.trim() || sendingOtp) return;

    const value = telegramOtpInput.trim();
    setTelegramOtpInput('');
    setSendingOtp(true);

    try {
      // Send directly to the Telegram process stdin via dedicated input endpoint
      await api.sendTerminalInput(projectId, `${value}\n`);
      xtermRef.current?.writeln(`\r\n\x1b[36m[Telegram Input Sent to Process Stdin: ${maskOtp ? '••••••' : value}]\x1b[0m\r\n`);
      success('Sent code directly to Telegram process stdin!');
      setDetectedPrompt(null);
    } catch (err: any) {
      error(`Failed to send input: ${err.message}`);
    } finally {
      setSendingOtp(false);
    }
  };

  // Shell Command or Stdin input submit handler
  const handleSendCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim() || executing) return;

    const cmd = commandInput.trim();
    setCommandInput('');

    if (mode === 'process') {
      // Interactive Mode: Send keystrokes directly to running process stdin
      try {
        await api.sendTerminalInput(projectId, `${cmd}\n`);
        xtermRef.current?.writeln(`\r\n\x1b[90m> ${cmd}\x1b[0m\r\n`);
      } catch (err: any) {
        error(`Failed to write to stdin: ${err.message}`);
      }
    } else {
      // Shell Command Mode: Execute command in project's sandbox
      setExecuting(true);
      xtermRef.current?.writeln(`\r\n\x1b[34m$ ${cmd}\x1b[0m`);
      try {
        await api.runTerminalCommand(projectId, cmd);
      } catch (err: any) {
        error(`Command execution failed: ${err.message}`);
      } finally {
        setExecuting(false);
      }
    }
  };

  // Send Ctrl+C Interrupt to process
  const handleSendInterrupt = async () => {
    try {
      await api.sendTerminalInput(projectId, '\x03');
      xtermRef.current?.writeln('\r\n\x1b[33m^C\x1b[0m\r\n');
      info('Sent interrupt (SIGINT / Ctrl+C) to process');
    } catch (err: any) {
      error(`Interrupt failed: ${err.message}`);
    }
  };

  // Copy full terminal logs
  const handleCopyLogs = async () => {
    try {
      const fullText = logs
        .map((l) => `[${new Date(l.timestamp).toLocaleTimeString()}] [${l.source.toUpperCase()}] ${l.message}`)
        .join('\n');

      if (!fullText) {
        error('Terminal log is currently empty.');
        return;
      }

      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      success(`Copied ${logs.length} log lines to clipboard!`);
      setTimeout(() => setCopied(false), 2500);
    } catch (err: any) {
      error(`Failed to copy: ${err.message}`);
    }
  };

  return (
    <div className="flex flex-col h-[540px] rounded-xl border border-zinc-800 bg-zinc-950 font-mono shadow-2xl overflow-hidden">
      {/* Terminal Titlebar */}
      <div className="h-10 border-b border-zinc-800 bg-zinc-900/90 px-3.5 flex items-center justify-between text-xs select-none">
        <div className="flex items-center gap-2.5 text-zinc-300">
          <TerminalIcon className="w-3.5 h-3.5 text-indigo-400" />
          <span className="font-semibold text-zinc-200">Interactive PTY Terminal</span>

          {/* WebSocket Status */}
          <span
            className={`flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border ${
              wsConnected
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
            }`}
          >
            <Radio className={`w-2.5 h-2.5 ${wsConnected ? 'animate-pulse' : ''}`} />
            {wsConnected ? 'Live PTY Connected' : 'Reconnecting PTY...'}
          </span>

          {/* Mode Switcher */}
          <div className="hidden sm:flex items-center bg-zinc-950 border border-zinc-800 rounded-lg p-0.5 text-[10px]">
            <button
              onClick={() => setMode('process')}
              className={`px-2 py-0.5 rounded transition-all cursor-pointer ${
                mode === 'process'
                  ? 'bg-indigo-600 text-white font-semibold shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
              title="Input is connected directly to running bot process stdin"
            >
              Process Stdin (Bot Attached)
            </button>
            <button
              onClick={() => setMode('shell')}
              className={`px-2 py-0.5 rounded transition-all cursor-pointer ${
                mode === 'shell'
                  ? 'bg-indigo-600 text-white font-semibold shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
              title="Execute auxiliary bash commands inside project's dedicated sandbox"
            >
              Shell Command ($)
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Ctrl+C Button */}
          <button
            onClick={handleSendInterrupt}
            className="px-2 py-1 rounded bg-zinc-800 hover:bg-rose-900/40 text-zinc-300 hover:text-rose-300 border border-zinc-700/60 transition-all text-[11px] cursor-pointer"
            title="Send Ctrl+C (Interrupt)"
          >
            Ctrl+C
          </button>

          {/* Reconnect WebSocket */}
          <button
            onClick={connectWebSocket}
            className="p-1 rounded text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Reconnect Terminal WebSocket"
          >
            <RefreshCw className="w-3 h-3" />
          </button>

          {/* Copy Button */}
          <button
            onClick={handleCopyLogs}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-all text-[11px] cursor-pointer"
            title="Copy complete log"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" />
                <span className="text-emerald-400 font-semibold">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Copy</span>
              </>
            )}
          </button>

          {/* Clear Logs */}
          <button
            onClick={() => {
              xtermRef.current?.clear();
              onClearLogs();
            }}
            className="p-1 rounded text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Clear Terminal"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Telegram Prompt Interactive Helper Banner */}
      {detectedPrompt && (
        <div className="bg-amber-950/40 border-b border-amber-500/30 px-3.5 py-2 flex flex-col md:flex-row items-start md:items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2 text-amber-300 font-medium">
            <KeyRound className="w-4 h-4 text-amber-400 shrink-0 animate-bounce" />
            <span>{detectedPrompt}</span>
            <span className="text-[10px] text-amber-400/80 hidden lg:inline">
              (Sends directly to Telegram process stdin, not bash shell)
            </span>
          </div>

          <form onSubmit={handleSendTelegramInput} className="flex items-center gap-1.5 w-full md:w-auto">
            <div className="relative flex items-center flex-1 md:w-64">
              <input
                type={maskOtp ? 'password' : 'text'}
                value={telegramOtpInput}
                onChange={(e) => setTelegramOtpInput(e.target.value)}
                placeholder="Enter confirmation code (e.g. 79474)..."
                className="w-full bg-zinc-950 border border-amber-500/50 rounded-md px-2.5 py-1 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setMaskOtp(!maskOtp)}
                className="absolute right-2 text-zinc-500 hover:text-zinc-300 cursor-pointer"
                title={maskOtp ? 'Reveal input' : 'Mask as password'}
              >
                {maskOtp ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={sendingOtp || !telegramOtpInput.trim()}
              className="px-3 py-1 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-medium text-xs transition-colors flex items-center gap-1 cursor-pointer shrink-0"
            >
              {sendingOtp ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
              <span>Send Code</span>
            </button>
          </form>
        </div>
      )}

      {/* xterm.js Terminal Canvas Area */}
      <div
        ref={xtermContainerRef}
        className="flex-1 p-2 bg-zinc-950 overflow-hidden"
        style={{ width: '100%', height: '100%' }}
      />

      {/* Terminal Input Bar */}
      <form
        onSubmit={handleSendCommand}
        className="h-11 border-t border-zinc-800/80 bg-zinc-900/70 px-3 flex items-center gap-2"
      >
        <span
          className={`text-xs font-bold px-1.5 py-0.5 rounded text-[10px] ${
            mode === 'process'
              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
              : 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
          }`}
        >
          {mode === 'process' ? 'STDIN' : 'SHELL $'}
        </span>

        <input
          type="text"
          value={commandInput}
          onChange={(e) => setCommandInput(e.target.value)}
          placeholder={
            mode === 'process'
              ? 'Type input to running bot (confirmation code, replies, passwords)...'
              : 'Execute shell command in project sandbox (e.g. ls -la, pip list)...'
          }
          className="flex-1 bg-transparent text-xs text-white placeholder-zinc-600 focus:outline-none"
          disabled={executing}
        />

        <button
          type="submit"
          disabled={executing || !commandInput.trim()}
          className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-zinc-300 transition-colors cursor-pointer"
          title={mode === 'process' ? 'Send to Process Stdin' : 'Execute Command'}
        >
          {executing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
        </button>
      </form>
    </div>
  );
};
