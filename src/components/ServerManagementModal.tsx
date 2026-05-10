import React, { useState, useEffect, useRef } from 'react';
import { PasswordItem } from '../types';
import axios from 'axios';
import { 
  X, Terminal as TerminalIcon, Folder, Upload, Download, RefreshCw, 
  File as FileIcon, Loader2, Play, ChevronLeft, ChevronRight, Trash2, ArrowLeftRight,
  CheckCircle2, XCircle, Shield
} from 'lucide-react';
import { listSFTPFiles, syncRemoteToLocal, syncLocalToRemote, uploadSFTPFile, downloadSFTPFile, deleteRemoteFile } from '../services/sshService';
import { listLocalWorkspace, deleteLocalFile, downloadLocalFileToBrowser, uploadFileToLocal, pickLocalDirectory, listDirectoryContents } from '../services/localFilesService';
import { cn } from '../lib/utils';
import { AppLogo } from './AppLogo';
import { motion, AnimatePresence } from 'motion/react';
import { Terminal as TerminalInstance } from 'xterm';
import 'xterm/css/xterm.css';
import { FitAddon } from 'xterm-addon-fit';

interface ServerManagementModalProps {
  item: PasswordItem;
  onClose: () => void;
}

interface Transfer {
  id: string;
  name: string;
  progress: number;
  type: 'upload' | 'download';
  status: 'active' | 'completed' | 'error' | 'cancelled';
  error?: string;
  abortController?: AbortController;
  totalSize?: number;
  loadedSize?: number;
  initialLoadedSize?: number;
  startTime?: number;
}

export default function ServerManagementModal({ item, onClose }: ServerManagementModalProps) {
  const [activeTab, setActiveTab] = useState<'ssh' | 'sftp'>('ssh');
  // Local mode: 'workspace' (server-side Desktop) or 'browser' (client-side folder)
  const [localMode, setLocalMode] = useState<'workspace' | 'browser'>('workspace');
  const [localWorkspaceDir, setLocalWorkspaceDir] = useState<string>('');
  const [browserDirHandle, setBrowserDirHandle] = useState<any>(null);
  const [browserDirHistory, setBrowserDirHistory] = useState<any[]>([]);
  
  const [loadingRemote, setLoadingRemote] = useState(false);
  
  // Terminal state
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<TerminalInstance | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const socketRef = useRef<WebSocket | null>(null);

  // SFTP state
  const [remotePath, setRemotePath] = useState('/');
  const [remoteFiles, setRemoteFiles] = useState<any[]>([]);
  const [localFiles, setLocalFiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const remoteFileInputRef = useRef<HTMLInputElement>(null);

  // Transfers tracking
  const [transfers, setTransfers] = useState<Transfer[]>([]);

  // Context Menu state
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, file: any, pane: 'local' | 'remote' } | null>(null);
  
  const formatSize = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const getETA = (t: Transfer) => {
    if (!t.startTime || t.loadedSize === undefined || t.totalSize === undefined || t.status !== 'active' || t.progress >= 100) return '';
    const elapsed = (Date.now() - t.startTime) / 1000;
    if (elapsed < 1) return 'Calculating...';
    
    const uploaded = t.loadedSize - (t.initialLoadedSize || 0);
    if (uploaded <= 0) return 'Calculating...';
    
    const speed = uploaded / elapsed; // bytes per second
    const remaining = t.totalSize - t.loadedSize;
    if (remaining <= 0) return '';
    
    const seconds = Math.round(remaining / speed);
    if (seconds > 3600) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m left`;
    if (seconds > 60) return `${Math.floor(seconds / 60)}m ${seconds % 60}s left`;
    return `${seconds}s left`;
  };

  const parseHost = (hostStr: string) => {
    if (hostStr.includes(':')) {
      const [host, port] = hostStr.split(':');
      return { host, port: parseInt(port, 10) || 22 };
    }
    return { host: hostStr, port: 22 };
  };

  const { host, port } = parseHost(item.urlOrHost || '');
  const serverConfig = {
    host,
    username: item.username || '',
    password: item.password || '',
    port,
  };

  const safeFit = () => {
    try {
      const term = xtermRef.current;
      const container = terminalRef.current;
      const fitAddon = fitAddonRef.current;

      if (!term || !container || !fitAddon || activeTab !== 'ssh') return;

      // Check for xterm internals readiness to avoid "dimensions" error
      const core = (term as any)._core;
      if (!core || !core._renderService || !core._renderService.dimensions) {
        // If not ready, retry once shortly
        setTimeout(safeFit, 100);
        return;
      }

      if (container.offsetWidth > 0 && container.offsetHeight > 0) {
        fitAddon.fit();
      }
    } catch (e) {
      // Quietly ignore fit errors during initialization
    }
  };

  // --- Terminal Setup ---
  useEffect(() => {
    if (!xtermRef.current && terminalRef.current) {
      const term = new TerminalInstance({
        cursorBlink: true,
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: 13,
        theme: {
          background: '#0f172a', // slate-900
          foreground: '#f1f5f9', // slate-100
        }
      });
      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      fitAddonRef.current = fitAddon;
      term.open(terminalRef.current);
      
      xtermRef.current = term;

      setTimeout(safeFit, 300);

      const resizeObserver = new ResizeObserver(() => {
        if (activeTab === 'ssh') {
          safeFit();
        }
      });
      resizeObserver.observe(terminalRef.current);

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const host = window.location.host || 'localhost:46310';
      const socket = new WebSocket(`${protocol}//${host}/ssh`);
      socketRef.current = socket;

      socket.onopen = () => {
        socket.send(JSON.stringify({ type: 'init', config: serverConfig }));
        socket.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
      };

      socket.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'data') {
          term.write(msg.data);
        } else if (msg.type === 'status') {
          term.write(`\x1b[1;32m${msg.data}\x1b[0m\r\n`);
        } else if (msg.type === 'error') {
          term.write(`\x1b[1;31mError: ${msg.data}\x1b[0m\r\n`);
        }
      };

      term.onData((data) => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'input', data }));
        }
      });

      term.onResize(({ cols, rows }) => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'resize', cols, rows }));
        }
      });

      term.onSelectionChange(() => {
        if (term.hasSelection()) {
          const selection = term.getSelection();
          navigator.clipboard.writeText(selection).catch(console.error);
        }
      });

      const handleContextMenu = async (e: MouseEvent) => {
        e.preventDefault();
        try {
          const text = await navigator.clipboard.readText();
          if (socket.readyState === WebSocket.OPEN && text) {
            socket.send(JSON.stringify({ type: 'input', data: text }));
          }
        } catch (err) {
          console.error('Failed to read clipboard: ', err);
        }
      };
      
      const termEl = terminalRef.current;
      termEl.addEventListener('contextmenu', handleContextMenu);

      term.attachCustomKeyEventHandler((arg) => {
        if (arg.type === 'keydown') {
          if ((arg.ctrlKey || arg.metaKey) && arg.code === 'KeyC' && term.hasSelection()) {
            navigator.clipboard.writeText(term.getSelection());
            term.clearSelection();
            return false;
          }
          // Removed manual KeyV paste interception to avoid double pasting
        }
        return true;
      });

      return () => {
        resizeObserver.disconnect();
        termEl.removeEventListener('contextmenu', handleContextMenu);
      };
    }
  }, []);

  // Sync fit when tab changes
  useEffect(() => {
    if (activeTab === 'ssh') {
      setTimeout(safeFit, 150);
    }
  }, [activeTab]);

  useEffect(() => {
    return () => {
      xtermRef.current?.dispose();
      xtermRef.current = null;
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, []);

  // --- SFTP Logic ---
  useEffect(() => {
    if (activeTab === 'sftp') {
      fetchRemoteFiles();
      fetchLocalFiles();
    }
  }, [activeTab, remotePath, localWorkspaceDir]);

  const fetchRemoteFiles = async () => {
    setLoading(true);
    try {
      const res = await listSFTPFiles(serverConfig, remotePath);
      if (res.success) {
        setRemoteFiles(res.list.sort((a: any, b: any) => {
          const isDirA = a.longname.startsWith('d');
          const isDirB = b.longname.startsWith('d');
          if (isDirA && !isDirB) return -1;
          if (!isDirA && isDirB) return 1;
          return a.filename.localeCompare(b.filename);
        }));
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchLocalFiles = async () => {
    if (localMode === 'workspace') {
      try {
        const res = await listLocalWorkspace(localWorkspaceDir);
        if (res.success) {
          setLocalFiles(res.list.sort((a: any, b: any) => {
            if (a.isDirectory && !b.isDirectory) return -1;
            if (!a.isDirectory && b.isDirectory) return 1;
            return a.filename.localeCompare(b.filename);
          }));
        }
      } catch (e) {
        console.error("Local fetch error:", e);
      }
    } else if (browserDirHandle) {
      setLoading(true);
      try {
        const files = await listDirectoryContents(browserDirHandle);
        setLocalFiles(files);
      } catch (e) {
        console.error("Browser dir fetch error:", e);
      } finally {
        setLoading(false);
      }
    }
  };

  const handleSelectBrowserDir = async () => {
    try {
      const handle = await pickLocalDirectory();
      setBrowserDirHandle(handle);
      setBrowserDirHistory([]);
      setLocalMode('browser');
      const files = await listDirectoryContents(handle);
      setLocalFiles(files.sort((a, b) => {
        if (a.isDirectory && !b.isDirectory) return -1;
        if (!a.isDirectory && b.isDirectory) return 1;
        return a.filename.localeCompare(b.filename);
      }));
    } catch (e: any) {
      if (e.name !== 'AbortError') alert(e.message);
    }
  };

  const navigateBrowserDir = async (dirHandle: any, isBack: boolean = false) => {
    setLoading(true);
    try {
      const files = await listDirectoryContents(dirHandle);
      if (isBack) {
        const newHistory = [...browserDirHistory];
        newHistory.pop();
        setBrowserDirHistory(newHistory);
      } else {
        setBrowserDirHistory([...browserDirHistory, browserDirHandle]);
      }
      setBrowserDirHandle(dirHandle);
      setLocalFiles(files.sort((a, b) => {
        if (a.isDirectory && !b.isDirectory) return -1;
        if (!a.isDirectory && b.isDirectory) return 1;
        return a.filename.localeCompare(b.filename);
      }));
    } catch (e: any) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoteToLocal = async (fileName: string) => {
    const transferId = Math.random().toString(36).substring(7);
    const controller = new AbortController();
    
    // Check for resumable download
    let offset = 0;
    const existingLocal = localFiles.find(f => f.filename === fileName);
    if (existingLocal && !existingLocal.isDirectory) {
      if (confirm(`File "${fileName}" already exists locally. Resume download? (Cancel to overwrite)`)) {
        offset = existingLocal.size || 0;
      }
    }

    const newTransfer: Transfer = { 
      id: transferId, 
      name: fileName, 
      progress: offset > 0 ? 50 : 0, 
      type: 'download', 
      status: 'active',
      abortController: controller,
      startTime: Date.now(),
      loadedSize: offset,
      initialLoadedSize: offset,
      totalSize: offset // initially we don't know the full size, will update
    };
    setTransfers(prev => [newTransfer, ...prev]);

    const fullPath = remotePath === '/' ? `/${fileName}` : `${remotePath}/${fileName}`;
    try {
      if (localMode === 'workspace') {
        const res = await axios.post('/api/sftp/sync-remote-to-local', { ...serverConfig, remotePath: fullPath, offset, localPath: localWorkspaceDir }, {
          signal: controller.signal,
          onDownloadProgress: (progressEvent) => {
            if (progressEvent.total) {
              const loaded = progressEvent.loaded;
              const total = progressEvent.total;
              const progress = Math.round((loaded * 100) / total);
              setTransfers(prev => prev.map(t => t.id === transferId ? { 
                ...t, 
                progress,
                loadedSize: loaded + offset,
                totalSize: total + offset
              } : t));
            }
          }
        });
        if (res.data.success) {
          setTransfers(prev => prev.map(t => t.id === transferId ? { ...t, status: 'completed', progress: 100 } : t));
          fetchLocalFiles();
        } else {
          throw new Error(res.data.error);
        }
      } else if (browserDirHandle) {
        // STREAMING DOWNLOAD for Browser Folder
        const response = await fetch('/api/sftp/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...serverConfig, path: fullPath, offset }),
          signal: controller.signal
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({ error: 'Download failed' }));
          throw new Error(errorData.error || 'Download failed');
        }

        const reader = response.body?.getReader();
        const total = parseInt(response.headers.get('Content-Length') || '0');
        let loaded = 0;

        if (!reader) throw new Error('ReadableStream not supported');

        const fileHandle = await browserDirHandle.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable({ keepExistingData: offset > 0 });
        if (offset > 0) {
          await writable.seek(offset);
        }

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            
            loaded += value.length;
            await writable.write(value);

            if (total) {
              const currentProgress = Math.round(((loaded + offset) * 100) / (total + offset));
              setTransfers(prev => prev.map(t => t.id === transferId ? { 
                ...t, 
                progress: currentProgress,
                loadedSize: loaded + offset,
                totalSize: total + offset
              } : t));
            }
          }
          await writable.close();
          setTransfers(prev => prev.map(t => t.id === transferId ? { ...t, status: 'completed', progress: 100 } : t));
          fetchLocalFiles();
        } catch (e) {
          await writable.abort().catch(() => {});
          throw e;
        }
      }
    } catch (e: any) {
      if (axios.isCancel(e) || e.name === 'AbortError') {
        // Remove cancelled items immediately as requested
        setTransfers(prev => prev.filter(t => t.id !== transferId));
        return;
      } else {
        setTransfers(prev => prev.map(t => t.id === transferId ? { ...t, status: 'error', error: e.message } : t));
        alert(e.message);
      }
    } finally {
      setTimeout(() => {
        setTransfers(prev => prev.filter(t => t.id !== transferId || t.status === 'error'));
      }, 3000);
    }
  };

  const handleLocalToRemote = async (file: any) => {
    // Check if it's a File object (OS native) or our custom file object
    const fileName = file.name || file.filename;
    const transferId = Math.random().toString(36).substring(7);
    const controller = new AbortController();

    // Check for resumable upload
    let offset = 0;
    const existingRemote = remoteFiles.find(f => f.filename === fileName);
    if (existingRemote && !existingRemote.longname.startsWith('d')) {
      if (confirm(`File "${fileName}" already exists on server. Resume upload? (Cancel to overwrite)`)) {
        offset = existingRemote.attrs?.size || 0;
      }
    }

    const newTransfer: Transfer = { 
      id: transferId, 
      name: fileName, 
      progress: offset > 0 ? 50 : 0, 
      type: 'upload', 
      status: 'active',
      abortController: controller,
      startTime: Date.now(),
      loadedSize: offset,
      initialLoadedSize: offset,
      totalSize: offset // initially, will update
    };
    setTransfers(prev => [newTransfer, ...prev]);

    try {
      if (localMode === 'workspace' && !file.name) {
        const res = await axios.post('/api/sftp/sync-local-to-remote', { ...serverConfig, fileName, remotePath, offset, localPath: localWorkspaceDir }, {
          signal: controller.signal,
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) {
              const loaded = progressEvent.loaded;
              const total = progressEvent.total;
              const progress = Math.min(Math.round((loaded * 100) / total), 99);
              setTransfers(prev => prev.map(t => t.id === transferId ? { 
                ...t, 
                progress,
                loadedSize: loaded + offset,
                totalSize: total + offset
              } : t));
            }
          }
        });
        if (res.data.success) {
          setTransfers(prev => prev.map(t => t.id === transferId ? { ...t, status: 'completed', progress: 100 } : t));
          fetchRemoteFiles();
        } else {
          throw new Error(res.data.error);
        }
      } else {
        // Direct browser upload
        let fileData = file.name ? file : await file.handle.getFile();
        
        // If resuming, slice the file
        if (offset > 0) {
          fileData = fileData.slice(offset);
        }

        const formData = new FormData();
        formData.append('file', fileData, fileName);
        formData.append('host', serverConfig.host);
        formData.append('username', serverConfig.username);
        formData.append('password', serverConfig.password);
        formData.append('port', serverConfig.port.toString());
        formData.append('remotePath', remotePath);
        formData.append('offset', offset.toString());

        const res = await axios.post('/api/sftp/upload', formData, {
          signal: controller.signal,
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) {
              const loaded = progressEvent.loaded;
              const total = progressEvent.total;
              const progress = Math.min(Math.round(((loaded + offset) * 100) / (fileData.size + offset)), 99);
              setTransfers(prev => prev.map(t => t.id === transferId ? { 
                ...t, 
                progress,
                loadedSize: loaded + offset,
                totalSize: fileData.size + offset
              } : t));
            }
          }
        });
        if (res.data.success) {
          setTransfers(prev => prev.map(t => t.id === transferId ? { ...t, status: 'completed', progress: 100 } : t));
          fetchRemoteFiles();
        } else {
          throw new Error(res.data.error);
        }
      }
    } catch (e: any) {
      if (axios.isCancel(e) || e.name === 'AbortError') {
        // Remove cancelled items immediately
        setTransfers(prev => prev.filter(t => t.id !== transferId));
        return;
      } else {
        setTransfers(prev => prev.map(t => t.id === transferId ? { ...t, status: 'error', error: e.message } : t));
        alert(e.message);
      }
    } finally {
      setTimeout(() => {
        setTransfers(prev => prev.filter(t => t.id !== transferId || t.status === 'error'));
      }, 3000);
    }
  };

  const handleUploadToLocal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || loading) return;
    setLoading(true);
    try {
      const res = await uploadFileToLocal(file, localWorkspaceDir); 
      if (res.success) fetchLocalFiles();
      else alert(res.error || 'Upload failed');
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleUploadToRemote = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || loading) return;
    setLoading(true);
    try {
      await handleLocalToRemote(file);
    } finally {
      setLoading(false);
      if (remoteFileInputRef.current) remoteFileInputRef.current.value = '';
    }
  };

  const handleDeleteLocal = async (name: string) => {
    if (confirm('Delete local temporary file?')) {
      setLoading(true);
      try {
        await deleteLocalFile(name, localWorkspaceDir);
        fetchLocalFiles();
      } finally {
        setLoading(false);
      }
    }
  };

  const handleDeleteRemote = async (fileName: string) => {
    if (confirm(`Delete remote entry "${fileName}"?`)) {
      setLoading(true);
      const fullPath = remotePath === '/' ? `/${fileName}` : `${remotePath}/${fileName}`;
      try {
        const res = await deleteRemoteFile(serverConfig, fullPath);
        if (res.success) fetchRemoteFiles();
        else alert(res.error);
      } finally {
        setLoading(false);
      }
    }
  };

  const navigateRemote = (dirName: string) => {
    if (loading) return;
    if (dirName === '..') {
      const parts = remotePath.split('/').filter(Boolean);
      parts.pop();
      setRemotePath('/' + parts.join('/'));
    } else {
      setRemotePath(remotePath === '/' ? `/${dirName}` : `${remotePath}/${dirName}`);
    }
  };

  // --- Drag and Drop Logic ---
  const handleDragStart = (e: React.DragEvent, file: any, source: 'local' | 'remote') => {
    e.dataTransfer.setData('application/json', JSON.stringify({ file, source }));
    e.dataTransfer.effectAllowed = 'copy';

    // Desktop Drop (Custom for Chromium)
    if (source === 'remote' && !file.longname.startsWith('d')) {
      try {
        const fullPath = remotePath === '/' ? `/${file.filename}` : `${remotePath}/${file.filename}`;
        const query = new URLSearchParams({
          host: serverConfig.host,
          port: serverConfig.port.toString(),
          username: serverConfig.username,
          password: serverConfig.password,
          path: fullPath
        }).toString();
        const downloadUrl = `${window.location.origin}/api/sftp/drag-download?${query}`;
        // Standard DownloadURL format: [MIME]:[Filename]:[URL]
        e.dataTransfer.setData('DownloadURL', `application/octet-stream:${file.filename}:${downloadUrl}`);
      } catch (err) {
        console.error("Failed to set DownloadURL:", err);
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = async (e: React.DragEvent, target: 'local' | 'remote') => {
    e.preventDefault();
    const data = e.dataTransfer.getData('application/json');
    
    // Handle OS native files drag-and-drop
    if (!data && e.dataTransfer.files.length > 0) {
      if (target === 'remote') {
        const files = Array.from(e.dataTransfer.files);
        for (const file of files) {
          handleLocalToRemote(file);
        }
      }
      return;
    }

    if (!data) return;

    try {
      const { file, source } = JSON.parse(data);
      if (source === target) return; // Same pane drag

      if (source === 'remote' && target === 'local') {
        const isDir = file.longname?.startsWith('d');
        if (!isDir) {
          handleRemoteToLocal(file.filename);
        }
      } else if (source === 'local' && target === 'remote') {
        if (!file.isDirectory) {
          handleLocalToRemote(file);
        }
      }
    } catch (err) {
      console.error("Drop error:", err);
    }
  };

  const handleContextMenu = (e: React.MouseEvent, file: any, pane: 'local' | 'remote') => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, file, pane });
  };

  const closeContextMenu = () => setContextMenu(null);

  useEffect(() => {
    window.addEventListener('click', closeContextMenu);
    return () => window.removeEventListener('click', closeContextMenu);
  }, []);


  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
      <motion.div 
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl h-[85vh] flex flex-col overflow-hidden border border-white/20"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 drag-region">
          <div className="flex items-center gap-4 no-drag">
            <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center shadow-lg shadow-blue-200 border border-slate-100 overflow-hidden text-white">
              <AppLogo className="w-8 h-8" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-800 tracking-tight">{item.title}</h2>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 text-[10px] font-bold rounded uppercase tracking-wider">Connected</span>
                <p className="text-xs text-slate-400 font-mono">{host}:{port}</p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 no-drag">
            <button 
              onClick={() => setActiveTab('ssh')}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2",
                activeTab === 'ssh' ? "bg-slate-800 text-white shadow-md shadow-slate-200" : "text-slate-500 hover:bg-slate-200"
              )}
            >
              <TerminalIcon size={16} /> SSH Terminal
            </button>
            <button 
              onClick={() => setActiveTab('sftp')}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2",
                activeTab === 'sftp' ? "bg-blue-600 text-white shadow-md shadow-blue-200" : "text-slate-500 hover:bg-slate-200"
              )}
            >
              <Folder size={16} /> SFTP Explorer
            </button>
            <div className="w-px h-6 bg-slate-200 mx-2" />
            <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-full transition-colors text-slate-400 hover:text-slate-600">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-hidden relative">
          <div className={cn(
            "absolute inset-0 bg-[#0f172a] transition-opacity duration-200",
            activeTab === 'ssh' ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
          )}>
            <div ref={terminalRef} className="h-full w-full p-2" />
          </div>

            <div className={cn(
            "absolute inset-0 flex flex-col bg-slate-50 transition-opacity duration-200",
            activeTab === 'sftp' ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
          )}>
            <div className="flex-1 flex overflow-hidden">
              {/* Local Pane */}
              <div 
                className="flex-1 flex flex-col border-r border-slate-200 bg-white"
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(e, 'local')}
              >
                   <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div className="flex flex-col gap-1">
                       <span className="text-xs font-bold text-slate-400 uppercase tracking-widest leading-none truncate w-64 text-ellipsis" title={localMode === 'workspace' ? `Workspace${localWorkspaceDir ? `/${localWorkspaceDir}` : ''}` : (browserDirHandle?.name || 'Browser Folder')}>
                         Local: {localMode === 'workspace' ? `Workspace${localWorkspaceDir ? `/${localWorkspaceDir}` : ''}` : (browserDirHandle?.name || 'Browser Folder')}
                       </span>
                       <div className="flex items-center gap-2 mt-1">
                         <button 
                           onClick={() => {
                             setLocalMode('workspace');
                             setLocalFiles([]);
                             fetchLocalFiles();
                           }}
                           className={cn("text-[10px] px-1.5 py-0.5 rounded transition-all", localMode === 'workspace' ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-500 hover:bg-slate-300")}
                         >
                           Workspace
                         </button>
                         <button 
                           onClick={handleSelectBrowserDir}
                           className={cn("text-[10px] px-1.5 py-0.5 rounded transition-all", localMode === 'browser' ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-500 hover:bg-slate-300")}
                         >
                           Select Folder
                         </button>
                       </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={fetchLocalFiles} className="p-1.5 text-slate-400 hover:text-blue-600"><RefreshCw size={14} className={loading ? "animate-spin" : ""} /></button>
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={() => fileInputRef.current?.click()}
                          disabled={localMode === 'browser' && !browserDirHandle}
                          className="px-2 py-1 bg-slate-100 text-slate-700 rounded text-[11px] font-bold hover:bg-slate-200 transition-all border border-slate-200 disabled:opacity-50"
                        >
                          Upload
                        </button>
                        <input type="file" ref={fileInputRef} className="hidden" onChange={handleUploadToLocal} />
                      </div>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto custom-scrollbar relative">
                    {loading && (
                      <div className="absolute inset-0 bg-white/40 backdrop-blur-[1px] z-20 flex items-center justify-center">
                        <Loader2 className="animate-spin text-blue-500" size={32} />
                      </div>
                    )}
                    <table className="w-full text-left">
                      <thead className="sticky top-0 bg-white/90 backdrop-blur z-10 border-b border-slate-100">
                        <tr className="text-[10px] text-slate-400 font-bold uppercase tracking-widest leading-none">
                          <th className="px-5 py-3">Name</th>
                          <th className="px-5 py-3 text-right">Size</th>
                          <th className="px-5 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                       <tbody>
                        {localMode === 'workspace' && localWorkspaceDir && (
                          <tr className="border-b border-slate-50/50 hover:bg-slate-50/80 transition-colors group cursor-pointer" onClick={() => {
                            const newDir = localWorkspaceDir.split('/').slice(0, -1).join('/');
                            setLocalWorkspaceDir(newDir);
                          }}>
                            <td className="px-5 py-2.5">
                              <div className="flex items-center gap-3">
                                <Folder size={14} className="text-blue-400" />
                                <span className="text-sm font-semibold text-slate-700">..</span>
                              </div>
                            </td>
                            <td className="px-5 py-2.5 text-right">-</td>
                            <td className="px-5 py-2.5 text-right"></td>
                          </tr>
                        )}
                        {localMode === 'browser' && browserDirHistory.length > 0 && (
                          <tr className="border-b border-slate-50/50 hover:bg-slate-50/80 transition-colors group cursor-pointer" onClick={() => {
                            const parentHandle = browserDirHistory[browserDirHistory.length - 1];
                            navigateBrowserDir(parentHandle, true);
                          }}>
                            <td className="px-5 py-2.5">
                              <div className="flex items-center gap-3">
                                <Folder size={14} className="text-blue-400" />
                                <span className="text-sm font-semibold text-slate-700">..</span>
                              </div>
                            </td>
                            <td className="px-5 py-2.5 text-right">-</td>
                            <td className="px-5 py-2.5 text-right"></td>
                          </tr>
                        )}
                        {localFiles.length === 0 && !loading && (
                           <tr>
                             <td colSpan={3} className="px-5 py-10 text-center text-slate-400 text-xs italic">
                               {localMode === 'browser' && !browserDirHandle ? 'No folder selected' : 'Local folder is empty'}
                             </td>
                           </tr>
                        )}
                        {localFiles.map((file, i) => (
                          <tr 
                            key={i} 
                            draggable={!file.isDirectory}
                            onDragStart={(e) => handleDragStart(e, file, 'local')}
                             onContextMenu={(e) => handleContextMenu(e, file, 'local')}
                            onClick={() => {
                              if (file.isDirectory) {
                                if (localMode === 'workspace') {
                                  setLocalWorkspaceDir(localWorkspaceDir ? `${localWorkspaceDir}/${file.filename}` : file.filename);
                                } else if (localMode === 'browser') {
                                  navigateBrowserDir(file.handle);
                                }
                              }
                            }}
                            className={cn("border-b border-slate-50 group transition-colors", file.isDirectory ? 'cursor-pointer hover:bg-slate-50/80' : 'hover:bg-slate-50/80')}
                          >
                            <td className="px-5 py-2.5 flex items-center gap-3 max-w-[200px]">
                              {file.isDirectory ? <Folder size={16} className="text-amber-500" /> : <FileIcon size={16} className="text-slate-400" />}
                              <span className={cn("text-sm truncate", file.isDirectory ? "text-blue-600 font-medium" : "text-slate-600")}>{file.filename}</span>
                            </td>
                            <td className="px-5 py-2.5 text-right text-[10px] font-mono text-slate-400">
                              {!file.isDirectory && formatSize(file.size)}
                            </td>
                            <td className="px-5 py-2.5 text-right">
                              {!file.isDirectory && (
                                <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                  {localMode === 'workspace' && (
                                    <button onClick={() => downloadLocalFileToBrowser(file.filename, localWorkspaceDir)} className="p-1.5 text-slate-400 hover:text-blue-600" title="Download to PC"><Download size={14} /></button>
                                  )}
                                  <button onClick={() => handleLocalToRemote(file)} className="p-1.5 text-slate-400 hover:text-blue-600" title="Push to Remote"><ChevronRight size={16} /></button>
                                  {localMode === 'workspace' && (
                                    <button onClick={() => handleDeleteLocal(file.filename)} className="p-1.5 text-slate-400 hover:text-rose-600" title="Delete"><Trash2 size={14} /></button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Remote Pane */}
                <div 
                  className="flex-[1.5] flex flex-col bg-white"
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, 'remote')}
                >
                  <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div className="flex items-center gap-2 truncate pr-4">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-widest whitespace-nowrap">Remote:</span>
                      <span className="text-[11px] font-mono text-blue-600 bg-blue-50 px-2 py-0.5 rounded truncate">{remotePath}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={fetchRemoteFiles} className="p-1.5 text-slate-400 hover:text-blue-600"><RefreshCw size={14} className={loading ? "animate-spin" : ""} /></button>
                      <button 
                        onClick={() => remoteFileInputRef.current?.click()}
                        disabled={loading}
                        className="px-2 py-1 bg-slate-100 text-slate-700 rounded text-[11px] font-bold hover:bg-slate-200 transition-all border border-slate-200 disabled:opacity-50"
                      >
                        Upload
                      </button>
                      <input type="file" ref={remoteFileInputRef} className="hidden" onChange={handleUploadToRemote} />
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto custom-scrollbar relative">
                    {loading && (
                      <div className="absolute inset-0 bg-white/40 backdrop-blur-[1px] z-20 flex items-center justify-center">
                        <Loader2 className="animate-spin text-blue-500" size={32} />
                      </div>
                    )}
                    <table className="w-full text-left">
                     <thead className="sticky top-0 bg-white/90 backdrop-blur z-10 border-b border-slate-100">
                        <tr className="text-[10px] text-slate-400 font-bold uppercase tracking-widest leading-none">
                          <th className="px-5 py-3">Name</th>
                          <th className="px-5 py-3 text-right">Size</th>
                          <th className="px-5 py-3">Mode</th>
                          <th className="px-5 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {remotePath !== '/' && (
                          <tr 
                            onClick={() => !loading && navigateRemote('..')} 
                            className="hover:bg-slate-50 cursor-pointer border-b border-slate-50"
                          >
                            <td className="px-5 py-2.5 flex items-center gap-3">
                              <ChevronLeft size={16} className="text-blue-500" />
                              <span className="text-sm font-bold text-blue-600">.. (Parent)</span>
                            </td>
                            <td colSpan={3}></td>
                          </tr>
                        )}
                        {remoteFiles.map((file, i) => {
                          const isDir = file.longname.startsWith('d');
                          return (
                            <tr 
                              key={i} 
                              draggable={!isDir}
                              onDragStart={(e) => handleDragStart(e, file, 'remote')}
                              onContextMenu={(e) => handleContextMenu(e, file, 'remote')}
                              className={cn(
                                "border-b border-slate-50 group transition-colors",
                                loading ? "opacity-50 pointer-events-none" : "hover:bg-slate-50/80"
                              )}
                            >
                              <td 
                                className="px-5 py-2.5 flex items-center gap-3 cursor-pointer"
                                onClick={() => isDir ? navigateRemote(file.filename) : null}
                              >
                                {isDir ? <Folder size={18} className="text-amber-500 fill-amber-500/10" /> : <FileIcon size={18} className="text-slate-400" />}
                                <span className={cn("text-sm transition-colors", isDir ? "font-bold text-slate-700 group-hover:text-amber-600" : "text-slate-600")}>{file.filename}</span>
                              </td>
                              <td className="px-5 text-right text-[10px] font-mono text-slate-400">
                                {!isDir && formatSize(file.attrs?.size)}
                              </td>
                              <td className="px-5 text-[10px] font-mono text-slate-400">{file.longname.split(' ')[0]}</td>
                              <td className="px-5 text-right">
                                {!isDir && (
                                  <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button onClick={() => handleRemoteToLocal(file.filename)} className="p-1.5 text-slate-400 hover:text-blue-600" title="Pull to Local"><ChevronLeft size={16} /></button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Shared Transfer Monitoring Bar */}
              {transfers.length > 0 && (
                <div className="border-t border-slate-200 bg-slate-50 overflow-hidden min-h-[48px] flex items-center px-4 gap-4 no-drag shrink-0">
                  <div className="flex -space-x-2">
                    {transfers.slice(0, 3).map(t => (
                      <div key={t.id} className="w-6 h-6 rounded-full bg-blue-600 border-2 border-white flex items-center justify-center text-[10px] text-white font-bold">
                        {t.type === 'upload' ? '↑' : '↓'}
                      </div>
                    ))}
                  </div>
                  <div className="flex-1 overflow-x-auto whitespace-nowrap flex items-center gap-4 py-2 custom-scrollbar">
                    {transfers.map(t => (
                      <div key={t.id} className="flex items-center gap-3 bg-white px-3 py-1.5 rounded border border-slate-200 text-[10px] min-w-[200px] shadow-sm">
                        <div className="flex flex-col flex-1 min-w-0">
                          <span className="font-bold text-slate-700 truncate">{t.name}</span>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-[8px] text-slate-400 font-medium">
                              {t.loadedSize !== undefined && formatSize(t.loadedSize)} / {t.totalSize !== undefined && formatSize(t.totalSize)}
                            </span>
                            {t.status === 'active' && (
                              <span className="text-[8px] text-blue-500 font-bold whitespace-nowrap">
                                {t.loadedSize === 0 ? 'Connecting...' : getETA(t)}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <div className="w-16 bg-slate-100 h-1.5 rounded-full overflow-hidden">
                            <div 
                              className={cn(
                                "h-full transition-all duration-300", 
                                t.status === 'error' ? "bg-rose-500" : 
                                t.status === 'cancelled' ? "bg-slate-400" : "bg-blue-600"
                              )}
                              style={{ width: `${t.progress}%` }}
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            {t.status === 'active' && <Loader2 size={10} className="animate-spin text-blue-500" />}
                            {t.status === 'completed' && <CheckCircle2 size={10} className="text-emerald-500" />}
                            {t.status === 'error' && <XCircle size={10} className="text-rose-500" title={t.error} />}
                            
                            <button 
                              onClick={() => {
                                if (t.status === 'active') t.abortController?.abort();
                                setTransfers(prev => prev.filter(item => item.id !== t.id));
                              }}
                              className="p-0.5 hover:bg-slate-100 rounded text-slate-400 hover:text-rose-500 transition-colors"
                              title={t.status === 'active' ? "Cancel" : "Dismiss"}
                            >
                              <X size={10} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                    {transfers.some(t => t.status !== 'active') && (
                      <button 
                        onClick={() => setTransfers(prev => prev.filter(t => t.status === 'active'))}
                        className="text-[10px] text-slate-400 hover:text-blue-600 font-bold px-2 py-1 bg-white border border-slate-200 rounded shrink-0 transition-colors"
                      >
                        Clear All
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

        {/* Context Menu Tooltip */}
        <AnimatePresence>
          {contextMenu && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              style={{ top: contextMenu.y, left: contextMenu.x }}
              className="fixed z-[100] bg-white rounded-lg shadow-xl border border-slate-200 py-1 min-w-[160px] overflow-hidden"
            >
              {contextMenu.pane === 'local' ? (
                <>
                  <button 
                    onClick={() => { handleLocalToRemote(contextMenu.file); closeContextMenu(); }}
                    className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-blue-50 hover:text-blue-600 flex items-center gap-2"
                  >
                    <ArrowLeftRight size={14} /> Push to Remote
                  </button>
                  {localMode === 'workspace' && (
                    <button 
                      onClick={() => { downloadLocalFileToBrowser(contextMenu.file.filename, localWorkspaceDir); closeContextMenu(); }}
                      className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <Download size={14} /> Download
                    </button>
                  )}
                  <div className="h-px bg-slate-100 my-1" />
                  {localMode === 'workspace' && (
                    <button 
                      onClick={() => { handleDeleteLocal(contextMenu.file.filename); closeContextMenu(); }}
                      className="w-full text-left px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  )}
                </>
              ) : (
                <>
                  {!contextMenu.file.longname.startsWith('d') && (
                    <button 
                      onClick={() => { handleRemoteToLocal(contextMenu.file.filename); closeContextMenu(); }}
                      className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-blue-50 hover:text-blue-600 flex items-center gap-2"
                    >
                      <ArrowLeftRight size={14} /> Pull to Local
                    </button>
                  )}
                  <button 
                    onClick={async () => { 
                      const fileName = contextMenu.file.filename;
                      const fullPath = remotePath === '/' ? `/${fileName}` : `${remotePath}/${fileName}`;
                      closeContextMenu(); 

                      const transferId = Math.random().toString(36).substring(7);
                      const controller = new AbortController();
                      
                      const newTransfer: Transfer = { 
                        id: transferId, 
                        name: fileName, 
                        progress: 0, 
                        type: 'download', 
                        status: 'active', 
                        abortController: controller,
                        startTime: Date.now(),
                        loadedSize: 0,
                        initialLoadedSize: 0
                      };
                      setTransfers(prev => [newTransfer, ...prev]);
                      
                      try {
                        const response = await fetch('/api/sftp/download', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ ...serverConfig, path: fullPath }),
                          signal: controller.signal
                        });

                        if (!response.ok) {
                          const errorData = await response.json().catch(() => ({ error: 'Download failed' }));
                          throw new Error(errorData.error || 'Download failed');
                        }

                        const reader = response.body?.getReader();
                        const total = parseInt(response.headers.get('Content-Length') || '0');
                        let loaded = 0;
                        const chunks = [];

                        if (!reader) throw new Error('ReadableStream not supported');

                        while (true) {
                          const { done, value } = await reader.read();
                          if (done) break;
                          
                          chunks.push(value);
                          loaded += value.length;

                          setTransfers(prev => prev.map(t => t.id === transferId ? { 
                            ...t, 
                            progress: total ? Math.round((loaded * 100) / total) : 0,
                            loadedSize: loaded,
                            totalSize: total || undefined
                          } : t));
                        }

                        const blob = new Blob(chunks, { type: 'application/octet-stream' });
                        const url = window.URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = fileName;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        window.URL.revokeObjectURL(url);
                        
                        setTransfers(prev => prev.map(t => t.id === transferId ? { ...t, status: 'completed', progress: 100 } : t));
                      } catch (e: any) {
                        if (axios.isCancel(e) || e.name === 'AbortError') {
                          setTransfers(prev => prev.filter(t => t.id !== transferId));
                        } else {
                          setTransfers(prev => prev.map(t => t.id === transferId ? { ...t, status: 'error', error: e.message } : t));
                        }
                      } finally {
                        setTimeout(() => {
                          setTransfers(prev => prev.filter(t => t.id !== transferId || t.status === 'error'));
                        }, 3000);
                      }
                    }}
                    className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Download size={14} /> Direct Download
                  </button>
                  <div className="h-px bg-slate-100 my-1" />
                  <button 
                    onClick={() => { handleDeleteRemote(contextMenu.file.filename); closeContextMenu(); }}
                    className="w-full text-left px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
