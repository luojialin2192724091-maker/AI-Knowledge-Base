// AI Knowledge App Frontend Logic
import { KnowledgeApi } from '/src/api/knowledgeApi.js';
import { githubSyncService } from '/src/services/githubSync.js';
import {
  resolveFileUrl,
  resolveImageUrl,
  resolvePdfUrl,
  resolveApiUrl,
  getStaticFileBaseUrl,
  getApiBaseUrl,
  fetchAuthenticatedBlobUrl,
  revokeAuthenticatedBlobUrl,
  revokeAllAuthenticatedBlobUrls
} from '/src/utils/assetUrl.js';

const CURRENT_VERSION = '1.3.0';

function compareVersions(v1, v2) {
  const parts1 = String(v1).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
  const parts2 = String(v2).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
  const maxLen = Math.max(parts1.length, parts2.length);
  for (let i = 0; i < maxLen; i++) {
    const p1 = parts1[i] || 0;
    const p2 = parts2[i] || 0;
    if (p1 > p2) return 1;
    if (p1 < p2) return -1;
  }
  return 0;
}

function detectApiBase() {
  const isCapacitor = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
  if (isCapacitor) {
    const saved = localStorage.getItem('ai_kb_server_url');
    if (saved) return saved;
    return 'https://ai-knowledge-base-drro.onrender.com';
  }
  return '';
}

let API_BASE = detectApiBase();

function apiUrl(path) {
  return API_BASE ? `${API_BASE}${path}` : path;
}

async function safeFetch(url, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('accessToken') : null;
  const headers = { ...options.headers };
  if (token && !headers['Authorization'] && !headers['authorization']) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  try {
    const res = await fetch(url, { ...options, headers, signal: controller.signal });
    clearTimeout(timer);
    return res;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

let currentPath = 'INDEX.md';
let currentContent = '';
let isDirty = false;
let treeData = [];
let serverInfo = null;
let currentViewMode = 'shelf';

// 阶段 16: 私有资源 Blob 内存管理与鉴权预览 URL 跟踪
let currentPreviewBlobUrl = null;
let currentMarkdownBlobUrls = [];

function clearCurrentPreviewBlobs() {
  if (currentPreviewBlobUrl) {
    revokeAuthenticatedBlobUrl(currentPreviewBlobUrl);
    currentPreviewBlobUrl = null;
  }
  if (currentMarkdownBlobUrls && currentMarkdownBlobUrls.length > 0) {
    currentMarkdownBlobUrls.forEach((url) => {
      revokeAuthenticatedBlobUrl(url);
    });
    currentMarkdownBlobUrls = [];
  }
}

// DOM Elements
const sidebar = document.getElementById('sidebar');
const sidebarBackdrop = document.getElementById('sidebarBackdrop');
const fileTreeContainer = document.getElementById('fileTreeContainer');
const fileEditor = document.getElementById('fileEditor');
const previewContent = document.getElementById('previewContent');
const currentFileName = document.getElementById('currentFileName');
const breadcrumbArea = document.getElementById('breadcrumbArea');
const saveIndicator = document.getElementById('saveIndicator');
const btnSaveFile = document.getElementById('btnSaveFile');
const searchInput = document.getElementById('searchInput');
const editorPane = document.getElementById('editorPane');
const previewPane = document.getElementById('previewPane');

// Toast helper with 3s deduplication
const appToastHistory = new Map();
function showToast(msg, type = 'success') {
  if (!msg) return;
  const now = Date.now();
  const last = appToastHistory.get(msg) || 0;
  if (now - last < 3000) return;
  appToastHistory.set(msg, now);

  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icon = type === 'success' ? '✅' : (type === 'error' ? '❌' : '⚠️');
  toast.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// =========================================================================
// UNIVERSAL STORAGE ENGINE (File System Access API & Server API & Desktop Shell)
// =========================================================================

const FSA_DB_NAME = 'ai_kb_fsa_db';
const FSA_STORE_NAME = 'handles';
const FSA_KEY = 'kb_root_handle';

function openFsaDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FSA_DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(FSA_STORE_NAME);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveFsaHandle(handle) {
  try {
    const db = await openFsaDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(FSA_STORE_NAME, 'readwrite');
      tx.objectStore(FSA_STORE_NAME).put(handle, FSA_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn('Failed to save FSA handle to IndexedDB:', e);
  }
}

async function getSavedFsaHandle() {
  try {
    const db = await openFsaDB();
    return new Promise((resolve) => {
      const tx = db.transaction(FSA_STORE_NAME, 'readonly');
      const req = tx.objectStore(FSA_STORE_NAME).get(FSA_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

async function clearSavedFsaHandle() {
  try {
    const db = await openFsaDB();
    return new Promise((resolve) => {
      const tx = db.transaction(FSA_STORE_NAME, 'readwrite');
      tx.objectStore(FSA_STORE_NAME).delete(FSA_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch (e) {
    return false;
  }
}

// Traverse nested subdirectories in File System Access API
async function getFsaHandleByPath(rootDirHandle, relPath, create = false) {
  const parts = relPath.replace(/\\/g, '/').split('/').filter(Boolean);
  let current = rootDirHandle;
  for (let i = 0; i < parts.length - 1; i++) {
    current = await current.getDirectoryHandle(parts[i], { create });
  }
  return await current.getFileHandle(parts[parts.length - 1], { create });
}

// Recursively scan FSA directory
async function scanDirectoryFSA(dirHandle, relPath = '') {
  const result = [];
  const entries = [];
  for await (const [name, handle] of dirHandle.entries()) {
    if (name.startsWith('.') || name === 'node_modules' || name === '.git') continue;
    entries.push([name, handle]);
  }

  for (const [name, handle] of entries) {
    const itemRelPath = relPath ? `${relPath}/${name}` : name;
    if (handle.kind === 'directory') {
      const children = await scanDirectoryFSA(handle, itemRelPath);
      result.push({
        name,
        type: 'directory',
        relPath: itemRelPath,
        children
      });
    } else if (handle.kind === 'file') {
      const file = await handle.getFile();
      const ext = '.' + name.split('.').pop();
      result.push({
        name,
        type: 'file',
        relPath: itemRelPath,
        size: file.size,
        mtime: new Date(file.lastModified).toISOString(),
        ext
      });
    }
  }

  result.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return result;
}

function updateStorageStatusUI() {
  const badge = document.getElementById('fsaStatusBadge');
  const pathInfo = document.getElementById('fsaCurrentPathInfo');
  const btnPick = document.getElementById('btnPickFsaDirectory');
  const btnDisconnect = document.getElementById('btnDisconnectFsa');

  if (StorageDriver.mode === 'tauri') {
    if (badge) {
      badge.textContent = '🟢 原生桌面模式 (Tauri)';
      badge.style.background = 'rgba(16, 185, 129, 0.25)';
      badge.style.color = '#34d399';
    }
    if (pathInfo) {
      pathInfo.style.display = 'block';
      pathInfo.innerHTML = `已绑定本地磁盘目录：<b>${StorageDriver.tauriRoot}</b> (Tauri 原生直读，零黑框免授权)`;
    }
    if (btnDisconnect) btnDisconnect.style.display = 'none';
    if (btnPick) btnPick.innerHTML = '<span>📂 切换本地知识库目录</span>';
  } else if (StorageDriver.mode === 'fsa' && StorageDriver.dirHandle) {
    if (badge) {
      badge.textContent = '🟢 本地直连中';
      badge.style.background = 'rgba(34, 197, 94, 0.2)';
      badge.style.color = '#4ade80';
    }
    if (pathInfo) {
      pathInfo.style.display = 'block';
      pathInfo.innerHTML = `已绑定本地文件夹：<b>${StorageDriver.dirName}</b> (纯网页零后端模式，读写直通磁盘)`;
    }
    if (btnDisconnect) btnDisconnect.style.display = 'inline-flex';
    if (btnPick) btnPick.innerHTML = '<span>🔄 重新选择或切换文件夹</span>';
  } else {
    if (badge) {
      badge.textContent = '未连接';
      badge.style.background = 'rgba(255, 255, 255, 0.1)';
      badge.style.color = 'var(--text-dim)';
    }
    if (pathInfo) pathInfo.style.display = 'none';
    if (btnDisconnect) btnDisconnect.style.display = 'none';
    if (btnPick) btnPick.innerHTML = '<span>📂 授权/选择本地知识库文件夹</span>';
  }
}

function getTauriInvoke() {
  if (typeof window === 'undefined') return null;
  return window.__TAURI_INTERNALS__?.invoke || window.__TAURI__?.core?.invoke || null;
}

const NativeTauriFs = {
  async exists(path) {
    const invoke = getTauriInvoke();
    if (!invoke) return false;
    try {
      return await invoke('plugin:fs|exists', { path });
    } catch (e) {
      console.warn('NativeTauriFs exists error:', e);
      return false;
    }
  },
  async readDir(path) {
    const invoke = getTauriInvoke();
    if (!invoke) return [];
    try {
      return await invoke('plugin:fs|read_dir', { path });
    } catch (e) {
      console.warn('NativeTauriFs readDir error:', path, e);
      return [];
    }
  },
  async readTextFile(path) {
    const invoke = getTauriInvoke();
    if (!invoke) throw new Error('Tauri invoke unavailable');
    const arr = await invoke('plugin:fs|read_text_file', { path });
    const bytes = arr instanceof ArrayBuffer ? arr : Uint8Array.from(arr);
    return new TextDecoder('utf-8').decode(bytes);
  },
  async readFile(path) {
    const invoke = getTauriInvoke();
    if (!invoke) throw new Error('Tauri invoke unavailable');
    const arr = await invoke('plugin:fs|read_file', { path });
    return arr instanceof ArrayBuffer ? new Uint8Array(arr) : Uint8Array.from(arr);
  },
  async writeTextFile(path, text) {
    const invoke = getTauriInvoke();
    if (!invoke) throw new Error('Tauri invoke unavailable');
    const encoder = new TextEncoder();
    await invoke('plugin:fs|write_text_file', encoder.encode(text), {
      headers: {
        path: encodeURIComponent(path),
        options: JSON.stringify({})
      }
    });
    return true;
  },
  async mkdir(path) {
    const invoke = getTauriInvoke();
    if (!invoke) return false;
    try {
      await invoke('plugin:fs|mkdir', { path, options: { recursive: true } });
      return true;
    } catch (e) {
      console.warn('NativeTauriFs mkdir error:', path, e);
      return false;
    }
  },
  async remove(path) {
    const invoke = getTauriInvoke();
    if (!invoke) return false;
    try {
      await invoke('plugin:fs|remove', { path, options: { recursive: true } });
      return true;
    } catch (e) {
      console.warn('NativeTauriFs remove error:', path, e);
      return false;
    }
  },
  async stat(path) {
    const invoke = getTauriInvoke();
    if (!invoke) return null;
    try {
      return await invoke('plugin:fs|stat', { path });
    } catch (e) {
      return null;
    }
  },
  async writeBinary(path, bytes) {
    const invoke = getTauriInvoke();
    if (!invoke) throw new Error('Tauri invoke unavailable');
    await invoke('plugin:fs|write_file', bytes, {
      headers: {
        path: encodeURIComponent(path),
        options: JSON.stringify({})
      }
    });
    return true;
  },
  async openDialog(options) {
    const invoke = getTauriInvoke();
    if (!invoke) return null;
    try {
      return await invoke('plugin:dialog|open', { options });
    } catch (e) {
      console.warn('NativeTauriFs openDialog error:', e);
      return null;
    }
  }
};

const StorageDriver = {
  mode: 'auto', // 'fsa' | 'server' | 'tauri' | 'electron'
  dirHandle: null,
  dirName: '',
  tauriFs: null,
  tauriDialog: null,
  tauriRoot: '',
  activeBlobUrls: new Set(),

  async init() {
    // 1. Detect Desktop Shells (Tauri v2 / Electron)
    if (window.__TAURI__ || window.__TAURI_INTERNALS__ || window.__TAURI_METADATA__) {
      this.mode = 'tauri';
      console.log('StorageDriver: Detected Tauri runtime.');
      await this.initTauri();
      updateStorageStatusUI();
      return;
    }
    if (window.electronAPI || (window.process && window.process.versions && window.process.versions.electron)) {
      this.mode = 'electron';
      console.log('StorageDriver: Detected Electron runtime.');
      return;
    }

    // 2. Check if a previously authorized File System Access handle exists in IndexedDB
    const savedHandle = await getSavedFsaHandle();
    if (savedHandle) {
      try {
        let perm = await savedHandle.queryPermission({ mode: 'readwrite' });
        if (perm === 'prompt') {
          perm = await savedHandle.requestPermission({ mode: 'readwrite' });
        }
        if (perm === 'granted') {
          this.dirHandle = savedHandle;
          this.dirName = savedHandle.name;
          this.mode = 'fsa';
          console.log('StorageDriver: Restored local directory handle via File System Access API:', savedHandle.name);
          updateStorageStatusUI();
          return;
        }
      } catch (e) {
        console.warn('StorageDriver: Saved handle verification warning:', e);
      }
    }

    // 3. Fallback to server REST API
    this.mode = 'server';
    updateStorageStatusUI();
  },

  async initTauri() {
    this.tauriFs = NativeTauriFs;
    this.tauriDialog = {
      open: (opts) => NativeTauriFs.openDialog(opts)
    };

    const defaultPath = 'd:\\新建文件夹\\knowledge_base';
    let saved = localStorage.getItem('ai_kb_tauri_root_path') || defaultPath;

    let pathExists = false;
    try {
      pathExists = await this.tauriFs.exists(saved);
    } catch (e) {
      console.warn('Tauri check exists warning:', e);
    }

    if (pathExists) {
      this.tauriRoot = saved;
      this.dirName = saved.split('\\').pop() || saved;
      localStorage.setItem('ai_kb_tauri_root_path', saved);
      console.log('StorageDriver: Auto-loaded remembered Tauri directory:', this.tauriRoot);
    } else {
      // Fallback directly to defaultPath
      this.tauriRoot = defaultPath;
      this.dirName = 'knowledge_base';
      localStorage.setItem('ai_kb_tauri_root_path', defaultPath);
      console.log('StorageDriver: Defaulted to directory:', this.tauriRoot);
    }
  },

  async pickDirectoryTauri() {
    if (!this.tauriDialog) return false;
    try {
      const selected = await this.tauriDialog.open({
        directory: true,
        multiple: false,
        title: '选择本地知识库文件夹 (如 d:\\新建文件夹\\knowledge_base)'
      });
      if (selected && typeof selected === 'string') {
        this.tauriRoot = selected;
        this.dirName = selected.split('\\').pop() || selected;
        localStorage.setItem('ai_kb_tauri_root_path', selected);
        showToast(`已加载本地知识库：${this.dirName}`);
        updateStorageStatusUI();
        await loadTree();
        await loadFile('INDEX.md');
        if (typeof refreshShelfWithTree === 'function') refreshShelfWithTree();
        return true;
      }
    } catch (e) {
      console.warn('Tauri dialog failed:', e);
    }
    return false;
  },

  async pickDirectory() {
    if (this.mode === 'tauri') {
      return await this.pickDirectoryTauri();
    }
    if (!('showDirectoryPicker' in window)) {
      alert('您的浏览器不支持 File System Access API，建议使用最新版 Google Chrome 或 Microsoft Edge 浏览器。');
      return false;
    }
    try {
      const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
      if (handle) {
        this.dirHandle = handle;
        this.dirName = handle.name;
        this.mode = 'fsa';
        await saveFsaHandle(handle);
        showToast(`已直连本地文件夹：${handle.name}（零后端模式就绪）`);
        updateStorageStatusUI();
        await loadTree();
        await loadFile('INDEX.md');
        if (typeof refreshShelfWithTree === 'function') refreshShelfWithTree();
        return true;
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        showToast('选择文件夹失败: ' + err.message, 'error');
      }
      return false;
    }
  },

  async disconnectFsa() {
    await clearSavedFsaHandle();
    this.dirHandle = null;
    this.dirName = '';
    this.mode = 'server';
    showToast('已断开本地直连，切换至服务器 API 模式');
    updateStorageStatusUI();
    await loadTree();
  },

  async scanDirectoryTauri(rootPath, relPath = '') {
    if (!this.tauriFs) return [];
    const fullDirPath = relPath ? `${rootPath}\\${relPath.replace(/\//g, '\\')}` : rootPath;
    const entries = await this.tauriFs.readDir(fullDirPath);
    const result = [];
    const IGNORED = new Set(['.git', '.DS_Store', 'node_modules', '.idea', '.vscode', 'Thumbs.db']);

    for (const entry of entries) {
      if (IGNORED.has(entry.name)) continue;
      const itemRelPath = relPath ? `${relPath}/${entry.name}` : entry.name;
      const fullItemPath = `${rootPath}\\${itemRelPath.replace(/\//g, '\\')}`;

      if (entry.isDirectory) {
        const children = await this.scanDirectoryTauri(rootPath, itemRelPath);
        result.push({
          id: itemRelPath,
          name: entry.name,
          path: itemRelPath,
          relPath: itemRelPath,
          type: 'directory',
          children
        });
      } else if (entry.isFile) {
        const ext = '.' + entry.name.split('.').pop().toLowerCase();
        let size = 0;
        let mtime = new Date().toISOString();
        try {
          const s = await this.tauriFs.stat(fullItemPath);
          if (s) {
            size = s.size || 0;
            if (s.mtime) mtime = new Date(s.mtime).toISOString();
          }
        } catch (e) {}

        const isPdf = ext === '.pdf';
        const isImg = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico'].includes(ext);
        const type = isPdf ? 'pdf' : (isImg ? 'image' : (['.py', '.js', '.ts', '.css', '.html', '.sh', '.json'].includes(ext) ? 'code' : 'markdown'));

        result.push({
          id: itemRelPath,
          name: entry.name,
          path: itemRelPath,
          relPath: itemRelPath,
          type,
          size,
          mtime,
          ext
        });
      }
    }

    result.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh-CN');
    });
    return result;
  },

  async getTree() {
    if (this.mode === 'tauri' && this.tauriFs && this.tauriRoot) {
      return await this.scanDirectoryTauri(this.tauriRoot);
    }
    if (this.mode === 'fsa' && this.dirHandle) {
      return await scanDirectoryFSA(this.dirHandle);
    }
    const res = await safeFetch(apiUrl('/api/tree'), {}, 8000);
    const data = await res.json();
    return data.tree || [];
  },

  async readFile(relPath) {
    if (this.mode === 'tauri' && this.tauriFs && this.tauriRoot) {
      try {
        const fullPath = `${this.tauriRoot}\\${relPath.replace(/\//g, '\\')}`;
        const ext = '.' + relPath.split('.').pop().toLowerCase();
        const isBinary = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.pdf', '.webp', '.ico'].includes(ext);

        if (isBinary) {
          const bytes = await this.tauriFs.readFile(fullPath);
          let mime = 'application/octet-stream';
          if (ext === '.pdf') mime = 'application/pdf';
          else if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico'].includes(ext)) {
            mime = ext === '.svg' ? 'image/svg+xml' : `image/${ext.replace('.', '')}`;
          }
          const blob = new Blob([bytes], { type: mime });
          const url = URL.createObjectURL(blob);
          this.activeBlobUrls.add(url);
          return {
            success: true,
            name: relPath.split('/').pop(),
            path: relPath,
            ext,
            size: bytes.byteLength,
            binary: true,
            bytes,
            url
          };
        } else {
          const content = await this.tauriFs.readTextFile(fullPath);
          return {
            success: true,
            name: relPath.split('/').pop(),
            path: relPath,
            ext,
            size: content.length,
            content,
            binary: false
          };
        }
      } catch (err) {
        return { success: false, error: err.message };
      }
    }

    if (this.mode === 'fsa' && this.dirHandle) {
      try {
        const fileHandle = await getFsaHandleByPath(this.dirHandle, relPath);
        const file = await fileHandle.getFile();
        const ext = '.' + file.name.split('.').pop().toLowerCase();
        const isBinary = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.pdf', '.webp', '.ico'].includes(ext);

        if (isBinary) {
          const url = URL.createObjectURL(file);
          return {
            success: true,
            name: file.name,
            path: relPath,
            ext,
            size: file.size,
            binary: true,
            url
          };
        } else {
          const content = await file.text();
          return {
            success: true,
            name: file.name,
            path: relPath,
            ext,
            size: file.size,
            content,
            binary: false
          };
        }
      } catch (err) {
        return { success: false, error: err.message };
      }
    }

    const res = await safeFetch(apiUrl(`/api/file?path=${encodeURIComponent(relPath)}`), {}, 10000);
    return await res.json();
  },

  async writeFile(relPath, content) {
    if (this.mode === 'tauri' && this.tauriFs && this.tauriRoot) {
      try {
        const fullPath = `${this.tauriRoot}\\${relPath.replace(/\//g, '\\')}`;
        const lastSlash = Math.max(fullPath.lastIndexOf('\\'), fullPath.lastIndexOf('/'));
        if (lastSlash > 0) {
          const parentDir = fullPath.substring(0, lastSlash);
          const exists = await this.tauriFs.exists(parentDir);
          if (!exists) {
            await this.tauriFs.mkdir(parentDir, { recursive: true });
          }
        }
        if (content instanceof Uint8Array) {
          await this.tauriFs.writeBinary(fullPath, content);
        } else {
          await this.tauriFs.writeTextFile(fullPath, content);
        }
        return { success: true, savedPath: relPath };
      } catch (err) {
        return { success: false, error: err.message };
      }
    }

    if (this.mode === 'fsa' && this.dirHandle) {
      try {
        const fileHandle = await getFsaHandleByPath(this.dirHandle, relPath, true);
        const writable = await fileHandle.createWritable();
        await writable.write(content);
        await writable.close();
        return { success: true, savedPath: relPath };
      } catch (err) {
        return { success: false, error: err.message };
      }
    }

    const res = await safeFetch(apiUrl('/api/file'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: relPath, content })
    });
    return await res.json();
  },

  async deleteFile(relPath) {
    if (this.mode === 'tauri' && this.tauriFs && this.tauriRoot) {
      try {
        const fullPath = `${this.tauriRoot}\\${relPath.replace(/\//g, '\\')}`;
        await this.tauriFs.remove(fullPath, { recursive: true });
        return { success: true, deleted: relPath };
      } catch (err) {
        return { success: false, error: err.message };
      }
    }

    if (this.mode === 'fsa' && this.dirHandle) {
      try {
        const parts = relPath.replace(/\\/g, '/').split('/').filter(Boolean);
        let current = this.dirHandle;
        for (let i = 0; i < parts.length - 1; i++) {
          current = await current.getDirectoryHandle(parts[i]);
        }
        await current.removeEntry(parts[parts.length - 1]);
        return { success: true, deleted: relPath };
      } catch (err) {
        return { success: false, error: err.message };
      }
    }

    const res = await safeFetch(apiUrl(`/api/file?path=${encodeURIComponent(relPath)}`), {
      method: 'DELETE'
    });
    return await res.json();
  }
};

if (typeof window !== 'undefined') {
  window.StorageDriver = StorageDriver;
}

// 1. Initialize Server Status & QR Info
async function initStatus() {
  if (StorageDriver.mode === 'tauri') {
    serverInfo = { primaryIp: '127.0.0.1 (本地直读)', mobileUrl: 'Tauri 原生桌面端' };
    const badgeIp = document.getElementById('badgeIp');
    if (badgeIp) badgeIp.textContent = '本地桌面直读';
    const badgeIpTop = document.getElementById('badgeIpTop');
    if (badgeIpTop) badgeIpTop.textContent = '本地桌面直读';
    const btnServerStatusTop = document.getElementById('btnServerStatusTop');
    if (btnServerStatusTop) btnServerStatusTop.onclick = () => openModal('serverConfigModal');
    return;
  }
  try {
    const res = await safeFetch(apiUrl('/api/status'));
    const data = await res.json();
    serverInfo = data;
    const badgeIp = document.getElementById('badgeIp');
    if (badgeIp) badgeIp.textContent = data.primaryIp || '云端已就绪';
    const badgeIpTop = document.getElementById('badgeIpTop');
    if (badgeIpTop) badgeIpTop.textContent = data.primaryIp || '局域网就绪';
    const btnServerStatusTop = document.getElementById('btnServerStatusTop');
    if (btnServerStatusTop) btnServerStatusTop.onclick = () => openModal('qrModal');
    const qrImg = document.getElementById('qrCodeImg');
    if (qrImg) qrImg.src = data.qrCodeDataUrl;
    const qrText = document.getElementById('qrUrlText');
    if (qrText) qrText.textContent = data.mobileUrl;
  } catch (err) {
    console.warn('Failed to fetch status:', err.message);
  }
}

// 2. Render Tree
function renderTreeNode(node, query = '') {
  const isFolder = node.type === 'folder' || node.type === 'directory';
  if (isFolder) {
    const wrapper = document.createElement('div');
    wrapper.className = 'tree-node';

    const titleEl = document.createElement('div');
    titleEl.className = 'tree-folder-title';
    titleEl.innerHTML = `
      <span class="folder-arrow expanded">▶</span>
      <span>📁</span>
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${node.name}</span>
    `;

    const childrenContainer = document.createElement('div');
    childrenContainer.className = 'tree-children';
    childrenContainer.style.paddingLeft = '14px';

    let hasMatch = false;
    if (node.children && Array.isArray(node.children)) {
      for (const child of node.children) {
        const childEl = renderTreeNode(child, query);
        if (childEl) {
          childrenContainer.appendChild(childEl);
          hasMatch = true;
        }
      }
    }

    if (query && !hasMatch && !node.name.toLowerCase().includes(query.toLowerCase())) {
      return null;
    }

    titleEl.onclick = () => {
      const arrow = titleEl.querySelector('.folder-arrow');
      const isHidden = childrenContainer.style.display === 'none';
      childrenContainer.style.display = isHidden ? 'block' : 'none';
      if (arrow) arrow.classList.toggle('expanded', isHidden);
    };

    wrapper.appendChild(titleEl);
    wrapper.appendChild(childrenContainer);
    return wrapper;
  } else {
    // File
    if (query && !node.name.toLowerCase().includes(query.toLowerCase())) {
      return null;
    }

    const targetPath = node.path || node.relPath || node.name;
    const itemEl = document.createElement('div');
    itemEl.className = `tree-file-item ${targetPath === currentPath ? 'active' : ''}`;
    
    const ext = node.ext || (node.name.includes('.') ? ('.' + node.name.split('.').pop()) : '');
    let icon = '📝';
    if (node.type === 'pdf' || ext === '.pdf') icon = '📕';
    else if (node.type === 'image' || ['.png', '.jpg', '.jpeg', '.svg', '.webp'].includes(ext)) icon = '🖼️';
    else if (node.type === 'code' || ['.py', '.js', '.ts', '.css', '.html', '.sh', '.json'].includes(ext)) icon = '💻';

    itemEl.innerHTML = `
      <div class="file-name-group">
        <span>${icon}</span>
        <span title="${node.name}">${node.name}</span>
      </div>
      <span class="file-ext-badge">${ext.replace('.', '') || 'DOC'}</span>
    `;

    itemEl.onclick = () => {
      loadFile(targetPath);
      closeMobileSidebar();
      const dockTreePanel = document.getElementById('dockTreePanel');
      if (dockTreePanel) dockTreePanel.style.display = 'none';
      const dockSearchPanel = document.getElementById('dockSearchPanel');
      if (dockSearchPanel) dockSearchPanel.style.display = 'none';
    };

    return itemEl;
  }
}

function renderAllTrees(query = '') {
  const containers = [
    document.getElementById('fileTreeContainer'),
    document.getElementById('dockTreeBody')
  ].filter(Boolean);

  containers.forEach(container => {
    container.innerHTML = '';
    if (treeData && treeData.length > 0) {
      for (const item of treeData) {
        const el = renderTreeNode(item, query);
        if (el) container.appendChild(el);
      }
    } else {
      container.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-dim);font-size:13px;">暂无文件</div>';
    }
  });
}

// 访客/免登录模式初始知识树
const DEFAULT_GUEST_TREE = [
  {
    name: '00_README.md',
    path: '00_README.md',
    type: 'file',
    ext: '.md',
    size: 1820,
    mtime: new Date().toISOString()
  },
  {
    name: 'INDEX.md',
    path: 'INDEX.md',
    type: 'file',
    ext: '.md',
    size: 2450,
    mtime: new Date().toISOString()
  },
  {
    name: '01_Notes_and_Docs',
    path: '01_Notes_and_Docs',
    type: 'folder',
    children: [
      {
        name: 'spec.md',
        path: '01_Notes_and_Docs/spec.md',
        type: 'file',
        ext: '.md',
        size: 3120,
        mtime: new Date().toISOString()
      },
      {
        name: 'architecture.md',
        path: '01_Notes_and_Docs/architecture.md',
        type: 'file',
        ext: '.md',
        size: 2840,
        mtime: new Date().toISOString()
      }
    ]
  },
  {
    name: '05_Assets_and_Images',
    path: '05_Assets_and_Images',
    type: 'folder',
    children: [
      {
        name: 'system_diagram.png',
        path: '05_Assets_and_Images/system_diagram.png',
        type: 'file',
        ext: '.png',
        size: 14200,
        mtime: new Date().toISOString()
      }
    ]
  }
];

// 访客/演示文档初始模板库
const GUEST_DEFAULT_DOCS = {
  'INDEX.md': `# 📚 AI 通用知识库 (Leon Vasari Curved Archive)

欢迎使用全栈 **AI 通用知识库**！当前为**访客体验模式**。

---

### ✨ 核心功能亮点
- 🗂️ **多层级文档管理**：支持 Markdown、私有 PDF 与多格式图片，结构清晰。
- 🔍 **毫秒级全文检索**：支持对文件名、文本内容及向量混合秒级检索。
- 🤖 **AI 深度问答**：右侧抽屉集成 Gemini / DeepSeek 智能对话与文档回写。
- 🔐 **云端安全同步**：基于 JWT 双令牌无感刷新，隔离多用户私有工作区。

> 💡 **提示**：点击顶部右上角 **[👤 登录 / 注册]** 或底部控制坞最左侧 **[👤 用户中心]**，即可注册个人账号并开启云端实时持久化存储！
`,
  '00_README.md': `# 📖 系统快速指南

本系统是基于 Leon Vasari 3D 弧形陈列美学构建的跨端个人/团队智能知识库。

### 🚀 快速上手
1. 点击右上角 **[👤 登录 / 注册]** 登录个人账号。
2. 登录后在左侧或底部点击 **[➕ 新建文档]** 或 **[📤 上传]**。
3. 点击右下角 **[🤖 AI 智能对话]** 即可围绕知识库展开深度研读与问答。
`,
  '01_Notes_and_Docs/spec.md': `# 📐 技术规格说明书 (Spec)

## 系统架构
- **前端**：响应式 SPA + Leon Vasari 3D Curved Shelf + Smart Magnifying Dock
- **后端**：Express + Prisma ORM (SQLite / PostgreSQL) + JWT Auth Guard
- **AI 引擎**：OpenAI 协议兼容接口 (Google Gemini 1.5 Flash / DeepSeek)
- **容器与部署**：多阶段 Dockerfile + Render Cloud Web Service
`,
  '01_Notes_and_Docs/architecture.md': `# 🏛️ 系统架构设计与分层规范

### 1. 数据存储层 (Data Layer)
- Prisma ORM 统一管理数据库模型（User, Workspace, File, ChatSession, ChatMessage）。
- 本地开发采用 SQLite，云端生产支持 PostgreSQL。

### 2. 安全与鉴权层 (Security & Auth)
- JWT Access Token (短效 15m) + Refresh Token (长效 7d)。
- 前端请求拦截器支持 401 静默换发无感刷新。
`
};

async function loadTree(query = '') {
  const treeContainers = [
    document.getElementById('fileTreeContainer'),
    document.getElementById('dockTreeBody')
  ].filter(Boolean);

  // Loading skeleton state
  if (!treeData || treeData.length === 0) {
    treeContainers.forEach(container => {
      container.innerHTML = `
        <div class="data-loading-box">
          <div class="loading-spinner"></div>
          <span>正在加载知识库目录树...</span>
        </div>
      `;
    });
  }

  // Offline-first cache fallback
  const cachedTreeStr = localStorage.getItem('ai_kb_cached_tree');
  if (cachedTreeStr && (!treeData || treeData.length === 0)) {
    try {
      treeData = JSON.parse(cachedTreeStr);
      renderAllTrees(query);
      if (typeof refreshShelfWithTree === 'function') {
        refreshShelfWithTree();
      }
    } catch (e) {
      console.warn('Cached tree parse error:', e);
    }
  }

  try {
    let tree = null;
    if (StorageDriver && (StorageDriver.mode === 'tauri' || StorageDriver.mode === 'fsa')) {
      tree = await StorageDriver.getTree();
    } else {
      // Call unified KnowledgeApi
      try {
        const res = await KnowledgeApi.getFileTree(query);
        if (res && res.code === 200 && Array.isArray(res.data)) {
          tree = res.data;
        }
      } catch (apiErr) {
        console.warn('KnowledgeApi.getFileTree failed:', apiErr);
      }
    }
    if (tree && Array.isArray(tree) && tree.length > 0) {
      treeData = tree;
      localStorage.setItem('ai_kb_cached_tree', JSON.stringify(treeData));
      renderAllTrees(query);
      if (typeof refreshShelfWithTree === 'function') {
        refreshShelfWithTree();
      }
    } else if (!treeData || treeData.length === 0) {
      // 访客/免登录模式下自动提供默认知识树骨架，确保目录不为空白
      treeData = [...DEFAULT_GUEST_TREE];
      renderAllTrees(query);
      if (typeof refreshShelfWithTree === 'function') {
        refreshShelfWithTree();
      }
    }
  } catch (err) {
    console.warn('Failed to load tree:', err.message);
    if (!treeData || treeData.length === 0) {
      treeData = [...DEFAULT_GUEST_TREE];
      renderAllTrees(query);
      if (typeof refreshShelfWithTree === 'function') {
        refreshShelfWithTree();
      }
    }
  }
}

// 3. Load & Render File
async function loadFile(relPath) {
  if (isDirty) {
    if (!confirm('当前文档有未保存的修改，确定要切换吗？')) return;
  }

  // Offline cache display for instant startup without waiting
  const cachedDoc = localStorage.getItem(`ai_kb_doc_${relPath}`);
  if (cachedDoc && (!currentContent || currentPath !== relPath)) {
    currentPath = relPath;
    if (currentFileName) currentFileName.textContent = relPath.split('/').pop();
    if (breadcrumbArea) breadcrumbArea.innerHTML = `<span>知识库</span> <span>/</span> <span class="current">${relPath}</span>`;
    if (fileEditor) {
      fileEditor.disabled = false;
      fileEditor.value = cachedDoc;
      currentContent = cachedDoc;
    }
    updatePreview();
  }

  // Visual Loading indicator in preview area
  if (previewContent && (!cachedDoc || currentPath !== relPath)) {
    previewContent.innerHTML = `
      <div class="data-loading-box">
        <div class="loading-spinner"></div>
        <span>正在读取文档内容 [${relPath}]...</span>
      </div>
    `;
  }

  try {
    let doc = null;
    if (StorageDriver && (StorageDriver.mode === 'tauri' || StorageDriver.mode === 'fsa')) {
      const fileRes = await StorageDriver.readFile(relPath);
      if (fileRes && fileRes.success) {
        const isPdf = fileRes.ext === '.pdf';
        const isImg = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'].includes(fileRes.ext);
        doc = {
          id: relPath,
          name: fileRes.name,
          path: relPath,
          type: isPdf ? 'pdf' : (isImg ? 'image' : 'markdown'),
          content: fileRes.content || '',
          fileUrl: fileRes.url || '',
          size: fileRes.size || 0,
          updatedAt: fileRes.mtime || new Date().toISOString()
        };
      } else {
        showToast(fileRes?.error || '无法读取文件', 'error');
        return;
      }
    } else {
      // Phase 08: Unified KnowledgeApi asynchronous data fetch
      let res = null;
      try {
        res = await KnowledgeApi.getDocument(relPath);
      } catch (fetchErr) {
        console.warn('KnowledgeApi.getDocument fetch exception:', fetchErr);
      }

      if (res && res.code === 200 && res.data) {
        doc = res.data;
      } else {
        // Fallback: 访客演示或离线状态，避免预览区永久卡死在 loading spinner
        const fileName = relPath.split('/').pop() || relPath;
        const fallbackText = GUEST_DEFAULT_DOCS[relPath] || GUEST_DEFAULT_DOCS[fileName] || GUEST_DEFAULT_DOCS['INDEX.md'] || `# 📄 ${fileName}\n\n该文档当前处于离线/访客演示状态。\n\n请点击右上角 **[👤 登录 / 注册]** 建立个人私有知识库。`;
        doc = {
          id: relPath,
          name: fileName,
          path: relPath,
          type: relPath.endsWith('.pdf') ? 'pdf' : (relPath.match(/\.(png|jpg|jpeg|gif|webp)$/i) ? 'image' : 'markdown'),
          content: fallbackText,
          fileUrl: '',
          size: fallbackText.length,
          updatedAt: new Date().toISOString()
        };
      }
    }

    currentPath = doc.path;
    addRecentDoc(currentPath);
    const fileName = currentPath.split('/').pop() || currentPath;
    if (currentFileName) currentFileName.textContent = fileName;
    if (breadcrumbArea) breadcrumbArea.innerHTML = `<span>知识库</span> <span>/</span> <span class="current">${currentPath}</span>`;

    // Highlight active in tree
    document.querySelectorAll('.tree-file-item').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tree-file-item').forEach(el => {
      if (el.textContent.includes(fileName)) el.classList.add('active');
    });

    clearCurrentPreviewBlobs();

    if (doc.type === 'pdf') {
      const rawPdfUrl = doc.fileUrl || resolvePdfUrl(doc.path || fileName);
      if (fileEditor) {
        fileEditor.value = `[PDF 文献文档]: ${fileName}\n路径: ${doc.path}\n预览地址: ${rawPdfUrl}`;
        fileEditor.disabled = true;
      }
      if (previewContent) {
        previewContent.innerHTML = `
          <h2>📕 PDF 文件预览</h2>
          <p>文件已存储在：<code>${doc.path}</code></p>
          <div id="pdfLoadingNotice" style="padding: 24px; text-align: center; color: var(--text-dim);">
            <div class="pulse-dot" style="display:inline-block; margin-right:8px;"></div>正在安全获取私有 PDF 授权数据流...
          </div>
          <iframe id="pdfPreviewIframe" style="width:100%; height:600px; border:1px solid var(--border-color); border-radius:8px; display:none;"></iframe>
        `;

        (async () => {
          try {
            const blobUrl = await fetchAuthenticatedBlobUrl(rawPdfUrl);
            currentPreviewBlobUrl = blobUrl;
            const iframe = document.getElementById('pdfPreviewIframe');
            const notice = document.getElementById('pdfLoadingNotice');
            if (iframe) {
              iframe.src = blobUrl;
              iframe.style.display = 'block';
            }
            if (notice) notice.style.display = 'none';
          } catch (err) {
            const notice = document.getElementById('pdfLoadingNotice');
            if (notice) {
              notice.innerHTML = `<span style="color:var(--error, #e74c3c)">❌ 私有 PDF 鉴权加载失败: ${err.message}</span>`;
            }
          }
        })();
      }
      isDirty = false;
      updateSaveIndicator();
      return;
    }

    if (doc.type === 'image') {
      const rawImgUrl = doc.fileUrl || resolveImageUrl(doc.path || fileName);
      if (fileEditor) {
        fileEditor.value = `[图片媒体文件]: ${fileName}\n路径: ${doc.path}\n预览地址: ${rawImgUrl}`;
        fileEditor.disabled = true;
      }
      if (previewContent) {
        previewContent.innerHTML = `
          <h2>🖼️ 图片预览</h2>
          <p>相对引用路径：<code>${doc.path}</code></p>
          <div id="imgLoadingNotice" style="padding: 24px; text-align: center; color: var(--text-dim);">
            <div class="pulse-dot" style="display:inline-block; margin-right:8px;"></div>正在安全获取私有图片授权数据流...
          </div>
          <img id="imgPreviewEl" style="max-width:100%; border-radius:8px; display:none;" />
        `;

        (async () => {
          try {
            const blobUrl = await fetchAuthenticatedBlobUrl(rawImgUrl);
            currentPreviewBlobUrl = blobUrl;
            const imgEl = document.getElementById('imgPreviewEl');
            const notice = document.getElementById('imgLoadingNotice');
            if (imgEl) {
              imgEl.src = blobUrl;
              imgEl.style.display = 'block';
            }
            if (notice) notice.style.display = 'none';
          } catch (err) {
            const notice = document.getElementById('imgLoadingNotice');
            if (notice) {
              notice.innerHTML = `<span style="color:var(--error, #e74c3c)">❌ 私有图片鉴权加载失败: ${err.message}</span>`;
            }
          }
        })();
      }
      isDirty = false;
      updateSaveIndicator();
      return;
    }

    if (fileEditor) {
      fileEditor.disabled = false;
      currentContent = doc.content || '';
      fileEditor.value = currentContent;
      try {
        localStorage.setItem(`ai_kb_doc_${relPath}`, currentContent);
      } catch (e) {}
    }
    isDirty = false;
    updateSaveIndicator();
    updatePreview();

    if (window.innerWidth <= 820) {
      setMobileView('preview');
    }
  } catch (err) {
    console.warn('loadFile error:', err);
    const hasToken = typeof localStorage !== 'undefined' && !!localStorage.getItem('accessToken');
    if (hasToken) {
      showToast('未能连接到知识库服务: ' + err.message, 'error');
    }
    // 即使发生异常也降级渲染本地模板，清空 previewContent 的加载转圈
    if (previewContent && previewContent.innerHTML.includes('loading-spinner')) {
      const fileName = relPath.split('/').pop() || relPath;
      const fallbackText = GUEST_DEFAULT_DOCS[relPath] || GUEST_DEFAULT_DOCS[fileName] || GUEST_DEFAULT_DOCS['INDEX.md'] || `# 📄 ${fileName}\n\n该文档当前处于离线/访客演示状态。`;
      if (fileEditor) {
        fileEditor.value = fallbackText;
        fileEditor.disabled = false;
      }
      currentContent = fallbackText;
      updatePreview();
      updateSaveIndicator();
    }
  }
}

// Universal Document Deletion with confirmation and auto-refresh
async function deleteDocument(relPath) {
  if (!relPath) return;
  const fileName = relPath.split('/').pop();
  if (fileName === 'INDEX.md' || fileName === 'AGENTS.md') {
    showToast(`知识库根文件 ${fileName} 是系统核心，不可删除`, 'warning');
    return;
  }

  const confirmed = confirm(`⚠️ 确定要删除此文档吗？\n\n文档名称：${fileName}\n文件路径：${relPath}\n\n此操作将永久移除该文件，无法撤销！`);
  if (!confirmed) return;

  try {
    let success = false;
    if (StorageDriver && (StorageDriver.mode === 'tauri' || StorageDriver.mode === 'fsa')) {
      const delRes = await StorageDriver.deleteFile(relPath);
      success = !!(delRes && delRes.success);
    } else {
      const res = await KnowledgeApi.deleteDocument(relPath);
      success = !!(res && res.code === 200);
    }
    if (success) {
      showToast(`已成功删除文档：${fileName}`);
      try {
        localStorage.removeItem(`ai_kb_doc_${relPath}`);
      } catch (e) {}

      // Close detail sheet if open
      if (typeof closeDetailSheet === 'function') {
        closeDetailSheet(true);
      }

      // Smooth 3D shelf index safe adjust
      if (typeof shelfCurrentIndex !== 'undefined' && typeof shelfDocs !== 'undefined' && shelfDocs.length > 1) {
        shelfCurrentIndex = Math.max(0, Math.min(shelfCurrentIndex, shelfDocs.length - 2));
        shelfTargetPos = shelfCurrentIndex;
      }

      await loadTree();
      if (typeof refreshShelfWithTree === 'function') {
        refreshShelfWithTree();
      }

      // If deleted active file, fallback safely to INDEX.md
      if (currentPath === relPath) {
        await loadFile('INDEX.md');
      }
    } else {
      showToast(res?.message || '删除失败', 'error');
    }
  } catch (err) {
    showToast('删除请求发生异常: ' + err.message, 'error');
  }
}

function renderConnectionGuideCard() {
  if (!previewContent) return;
  previewContent.innerHTML = `
    <div style="text-align: center; padding: 24px 12px; max-width: 580px; margin: 0 auto;">
      <div style="font-size: 46px; margin-bottom: 12px;">📁</div>
      <h2 style="color: #f0f6fc; font-size: 19px; margin-bottom: 8px;">存储源与连接引导</h2>
      
      <!-- 推荐: 浏览器原生 File System Access API 零后端直连 -->
      <div style="background: rgba(96, 165, 250, 0.1); border: 1px solid rgba(96, 165, 250, 0.35); border-radius: 12px; padding: 16px; margin: 16px 0; text-align: left; line-height: 1.6;">
        <div style="font-size: 15px; font-weight: 700; color: #60a5fa; margin-bottom: 6px; display: flex; align-items: center; gap: 6px;">
          <span>⚡</span> 推荐：纯网页 / 零后端本地直连模式
        </div>
        <div style="font-size: 12.5px; color: var(--text-color); margin-bottom: 12px;">
          无需启动任何 Node.js 命令行黑框或后端服务！基于浏览器原生 <b>File System Access API</b>，点击下方按钮授权选择本地 <code>knowledge_base</code> 文件夹，纯静态网页即可直接增删改查本地所有笔记。
        </div>
        <button class="btn-action primary" id="btnConnectFsaGuide" style="width: 100%; justify-content: center; padding: 11px; font-size: 14px; font-weight: 600;">
          📂 授权并打开本地知识库文件夹 (零后端模式)
        </button>
      </div>

      <div style="background: rgba(255, 255, 255, 0.04); border-radius: 8px; padding: 14px; text-align: left; font-size: 13px; color: var(--text-muted); line-height: 1.7; margin-bottom: 16px;">
        <b>💡 云端公网连接 (手机跨端同步)：</b><br>
        <code>https://ai-knowledge-base-drro.onrender.com</code><br>
        适合手机在 4G/5G 或非同一局域网下访问。
      </div>
      <div style="display: flex; gap: 10px;">
        <button class="btn-action" id="btnGuideRetry" style="flex: 1; justify-content: center; padding: 10px; font-size: 13px;">
          🔄 连接云端公网服务
        </button>
        <button class="btn-action" id="btnGuideChangeIp" style="flex: 1; justify-content: center; padding: 10px; font-size: 13px;">
          ⚙️ 配置局域网 IP
        </button>
      </div>
    </div>
  `;

  const btnFsaGuide = document.getElementById('btnConnectFsaGuide');
  if (btnFsaGuide) {
    btnFsaGuide.onclick = async () => {
      await StorageDriver.pickDirectory();
    };
  }

  const btnRetry = document.getElementById('btnGuideRetry');
  if (btnRetry) {
    btnRetry.onclick = async () => {
      API_BASE = 'https://ai-knowledge-base-drro.onrender.com';
      localStorage.setItem('ai_kb_server_url', API_BASE);
      showToast('正在连接云端服务器...');
      await StorageDriver.init();
      await initStatus();
      await loadTree();
      await loadFile('INDEX.md');
    };
  }
  const btnChange = document.getElementById('btnGuideChangeIp');
  if (btnChange) {
    btnChange.onclick = openServerConfigModal;
  }
}

// 4. Update Markdown Preview
function updatePreview() {
  if (!fileEditor || !previewContent) return;
  const raw = fileEditor.value;
  // Phase 09: Dynamic asset url resolution for images and references in markdown
  const staticBase = getStaticFileBaseUrl().replace(/\/+$/, '');
  const processed = raw
    .replace(/\.\.\/05_Assets_and_Images\//g, `${staticBase}/images/`)
    .replace(/\/assets\//g, `${staticBase}/images/`)
    .replace(/\/raw_pdfs\//g, `${staticBase}/pdfs/`);

  if (window.marked) {
    try {
      previewContent.innerHTML = window.marked.parse(processed);
    } catch (e) {
      previewContent.textContent = raw;
    }
  } else {
    previewContent.textContent = raw;
  }

  updateDocStats(raw);
  enhanceCodeBlocks();
  generateToc();

  // 阶段 16: 异步将 Markdown 内渲染的私有图片转为带鉴权头的 Blob URL
  if (currentMarkdownBlobUrls && currentMarkdownBlobUrls.length > 0) {
    currentMarkdownBlobUrls.forEach((url) => {
      revokeAuthenticatedBlobUrl(url);
    });
    currentMarkdownBlobUrls = [];
  }
  const renderedImgs = previewContent.querySelectorAll('img');
  renderedImgs.forEach(async (img) => {
    const src = img.getAttribute('src');
    if (src && !src.startsWith('blob:') && !src.startsWith('data:') && !src.startsWith('http://') && !src.startsWith('https://')) {
      try {
        const bUrl = await fetchAuthenticatedBlobUrl(src);
        currentMarkdownBlobUrls.push(bUrl);
        img.src = bUrl;
      } catch (e) {
        // 保持原 src
      }
    }
  });
}

// 4.1 Document Stats (Word Count & Reading Time)
function updateDocStats(text) {
  const statWordCount = document.getElementById('statWordCount');
  const statReadTime = document.getElementById('statReadTime');
  if (!statWordCount || !statReadTime) return;
  if (!text) {
    statWordCount.textContent = '📊 0 字';
    statReadTime.textContent = '⏱️ 0 分钟';
    return;
  }
  const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  const englishWords = (text.replace(/[\u4e00-\u9fa5]/g, ' ').match(/[a-zA-Z0-9_-]+/g) || []).length;
  const totalWords = chineseChars + englishWords;
  const minutes = Math.max(1, Math.ceil(totalWords / 300));
  statWordCount.textContent = `📊 ${totalWords.toLocaleString()} 字`;
  statReadTime.textContent = `⏱️ 约 ${minutes} 分钟`;
}

// 4.2 Code Block Copy Buttons (Mac OS Traffic Light Style)
function enhanceCodeBlocks() {
  if (!previewContent) return;
  const preElements = previewContent.querySelectorAll('pre');
  preElements.forEach((pre) => {
    if (pre.parentElement && pre.parentElement.classList.contains('code-block-wrapper')) return;
    const codeEl = pre.querySelector('code');
    if (!codeEl) return;

    let lang = 'CODE';
    const className = codeEl.className || '';
    const match = className.match(/language-([a-zA-Z0-9_-]+)/);
    if (match && match[1]) {
      lang = match[1].toUpperCase();
    }

    const wrapper = document.createElement('div');
    wrapper.className = 'code-block-wrapper';

    const headerBar = document.createElement('div');
    headerBar.className = 'code-header-bar';
    headerBar.innerHTML = `
      <div class="code-header-left">
        <div class="code-dots">
          <span class="code-dot red" title="关闭"></span>
          <span class="code-dot yellow" title="最小化"></span>
          <span class="code-dot green" title="最大化"></span>
        </div>
        <span class="code-lang-label">${lang}</span>
      </div>
      <button class="code-copy-btn" title="复制代码至剪贴板">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
        </svg>
        <span>复制</span>
      </button>
    `;

    const copyBtn = headerBar.querySelector('.code-copy-btn');
    copyBtn.onclick = async (e) => {
      e.stopPropagation();
      try {
        await navigator.clipboard.writeText(codeEl.innerText || codeEl.textContent);
        copyBtn.innerHTML = `
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
          <span style="color:#34D399;">已复制</span>
        `;
        copyBtn.classList.add('copied');
        showToast('代码已复制到剪贴板');
        setTimeout(() => {
          copyBtn.innerHTML = `
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
            <span>复制</span>
          `;
          copyBtn.classList.remove('copied');
        }, 2000);
      } catch (err) {
        showToast('复制失败，请手动选取代码', 'error');
      }
    };

    pre.parentNode.insertBefore(wrapper, pre);
    wrapper.appendChild(headerBar);
    wrapper.appendChild(pre);
  });
}

// 4.3 Table of Contents (TOC)
function generateToc() {
  const tocList = document.getElementById('tocList');
  if (!tocList || !previewContent) return;
  const headings = previewContent.querySelectorAll('h1, h2, h3');
  if (!headings || headings.length === 0) {
    tocList.innerHTML = '<div class="toc-empty">当前文档暂无层级大纲</div>';
    return;
  }

  tocList.innerHTML = '';
  headings.forEach((heading, idx) => {
    const level = heading.tagName.toLowerCase();
    const levelNum = level.replace('h', '');
    const text = heading.textContent.trim();
    if (!text) return;

    const id = `heading-${idx}`;
    heading.id = id;

    const item = document.createElement('a');
    item.className = `toc-item level-${levelNum}`;
    item.textContent = text;
    item.href = `#${id}`;
    item.onclick = (e) => {
      e.preventDefault();
      heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (window.innerWidth <= 820) {
        closeToc();
      }
    };
    tocList.appendChild(item);
  });
}

function toggleToc() {
  const drawer = document.getElementById('tocDrawer');
  if (drawer) drawer.classList.toggle('open');
}

function closeToc() {
  const drawer = document.getElementById('tocDrawer');
  if (drawer) drawer.classList.remove('open');
}

// 4.4 Recent Documents Tabs
const RECENT_DOCS_KEY = 'ai_kb_recent_docs';

function getRecentDocs() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_DOCS_KEY)) || ['INDEX.md'];
  } catch (e) {
    return ['INDEX.md'];
  }
}

function saveRecentDocs(list) {
  localStorage.setItem(RECENT_DOCS_KEY, JSON.stringify(list.slice(0, 8)));
}

function addRecentDoc(relPath) {
  if (!relPath) return;
  let list = getRecentDocs();
  list = list.filter(p => p !== relPath);
  list.unshift(relPath);
  saveRecentDocs(list);
  renderRecentTabs();
}

function removeRecentDoc(relPath, e) {
  if (e) e.stopPropagation();
  let list = getRecentDocs();
  list = list.filter(p => p !== relPath);
  if (list.length === 0) list = ['INDEX.md'];
  saveRecentDocs(list);
  renderRecentTabs();
  if (currentPath === relPath) {
    loadFile(list[0]);
  }
}

function renderRecentTabs() {
  const container = document.getElementById('recentTabsContainer');
  if (!container) return;
  const list = getRecentDocs();
  container.innerHTML = '';
  list.forEach((path) => {
    const tab = document.createElement('div');
    tab.className = `recent-tab ${path === currentPath ? 'active' : ''}`;
    const fileName = path.split('/').pop();
    tab.innerHTML = `
      <span>📄</span>
      <span>${fileName}</span>
      <span class="recent-tab-close" title="关闭标签">✕</span>
    `;
    tab.onclick = () => {
      if (path !== currentPath) loadFile(path);
    };
    const closeBtn = tab.querySelector('.recent-tab-close');
    closeBtn.onclick = (e) => removeRecentDoc(path, e);
    container.appendChild(tab);
  });
}

// 4.5 Theme Switcher (Dark / Light)
function initTheme() {
  const saved = localStorage.getItem('ai_kb_theme');
  const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
  const theme = saved || (prefersLight ? 'light' : 'dark');
  setTheme(theme);

  const btnToggle = document.getElementById('btnToggleTheme');
  if (btnToggle) {
    btnToggle.onclick = toggleTheme;
  }
}

function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('ai_kb_theme', theme);
  const icon = document.getElementById('themeIcon');
  if (icon) {
    icon.textContent = theme === 'light' ? '☀️' : '🌙';
  }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  const next = current === 'light' ? 'dark' : 'light';
  setTheme(next);
  showToast(`已切换为${next === 'light' ? '浅色明亮' : '深色沉浸'}主题`);
}

// 4.6 Document Export Center
function setupExportCenter() {
  const btnOpen = document.getElementById('btnOpenExportModal');
  if (btnOpen) {
    btnOpen.onclick = () => openModal('exportModal');
  }

  const btnMd = document.getElementById('btnExportMarkdown');
  if (btnMd) {
    btnMd.onclick = () => {
      const blob = new Blob([fileEditor ? fileEditor.value : currentContent], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = currentPath.split('/').pop() || 'document.md';
      a.click();
      URL.revokeObjectURL(url);
      showToast('已开始下载 Markdown 文档');
      closeModal('exportModal');
    };
  }

  const btnPdf = document.getElementById('btnPrintPdf');
  if (btnPdf) {
    btnPdf.onclick = () => {
      closeModal('exportModal');
      setTimeout(() => {
        window.print();
      }, 300);
    };
  }

  const btnRich = document.getElementById('btnCopyRichText');
  if (btnRich) {
    btnRich.onclick = async () => {
      try {
        const html = previewContent ? previewContent.innerHTML : '';
        const blob = new Blob([html], { type: 'text/html' });
        const plainBlob = new Blob([fileEditor ? fileEditor.value : ''], { type: 'text/plain' });
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': blob,
            'text/plain': plainBlob
          })
        ]);
        showToast('富文本格式已复制，可直接粘贴进 Word 或飞书！');
        closeModal('exportModal');
      } catch (e) {
        showToast('浏览器限制富文本直接写入，已复制纯文本', 'warning');
        navigator.clipboard.writeText(fileEditor ? fileEditor.value : currentContent);
        closeModal('exportModal');
      }
    };
  }

  const btnRel = document.getElementById('btnCopyRelativePath');
  if (btnRel) {
    btnRel.onclick = async () => {
      const relPath = `knowledge_base/${currentPath}`;
      await navigator.clipboard.writeText(relPath);
      showToast(`已复制路径: ${relPath}`);
      closeModal('exportModal');
    };
  }
}

// 4.7 AI Prompt Preset Chips
function setupPromptChips() {
  document.querySelectorAll('.prompt-chip').forEach((chip) => {
    chip.onclick = () => {
      const prompt = chip.dataset.prompt;
      const textarea = document.getElementById('aiPromptCustom');
      if (textarea && prompt) {
        textarea.value = prompt;
        textarea.focus();
        showToast('已填入提示词模板！');
      }
    };
  });
}

// 5. Save File
async function saveFile() {
  if (!fileEditor || fileEditor.disabled) return;
  const hasToken = typeof localStorage !== 'undefined' && !!localStorage.getItem('accessToken');
  if (!hasToken && StorageDriver?.mode !== 'tauri' && StorageDriver?.mode !== 'fsa') {
    showToast('访客模式下无法同步至云端，请先登录账号', 'warning');
    if (saveIndicator) saveIndicator.textContent = '访客演示模式';
    if (typeof openAuthModal === 'function') openAuthModal();
    return;
  }
  try {
    if (saveIndicator) saveIndicator.textContent = '保存中...';
    let saved = false;
    if (StorageDriver && (StorageDriver.mode === 'tauri' || StorageDriver.mode === 'fsa')) {
      const writeRes = await StorageDriver.writeFile(currentPath, fileEditor.value);
      saved = !!(writeRes && writeRes.success);
    } else {
      // Phase 08: Unified KnowledgeApi asynchronous save
      const res = await KnowledgeApi.saveDocument(currentPath, fileEditor.value);
      saved = !!(res && res.code === 200);
    }
    if (saved) {
      currentContent = fileEditor.value;
      isDirty = false;
      updateSaveIndicator();
      showToast('文件保存成功！本地磁盘已同步写入');
      loadTree(searchInput ? searchInput.value : '');

      // GitHub 私有仓库自动静默云备份 (若已配置)
      if (githubSyncService.isConfigured() && githubSyncService.getConfig().autoSyncOnSave) {
        githubSyncService.pushFileToGitHub(currentPath, fileEditor.value).catch(e => {
          console.warn('GitHub 静默同步警告:', e);
        });
      }
    } else {
      showToast('保存失败', 'error');
      if (saveIndicator) saveIndicator.textContent = '保存出错';
    }
  } catch (err) {
    showToast('保存失败: ' + err.message, 'error');
    if (saveIndicator) saveIndicator.textContent = '保存出错';
  }
}

function updateSaveIndicator() {
  if (!saveIndicator) return;
  if (isDirty) {
    saveIndicator.textContent = '● 有未保存改动';
    saveIndicator.style.color = 'var(--warning)';
  } else {
    saveIndicator.textContent = '已是最新';
    saveIndicator.style.color = 'var(--text-dim)';
  }
}

// 6. View Mode Switching
function setViewMode(mode) {
  currentViewMode = mode;
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  const workspaceContainer = document.querySelector('.workspace-container');
  const docSubbar = document.querySelector('.doc-subbar');
  const shelfWorkspace = document.getElementById('shelfWorkspace');
  const smartDock = document.getElementById('smartDockWrapper');
  const btnDeleteDoc = document.getElementById('btnDeleteCurrentDoc');
  const viewToggleTooltip = document.getElementById('dockViewToggleTooltip');
  const viewToggleSvg = document.getElementById('dockViewToggleSvg');

  if (mode === 'shelf') {
    if (workspaceContainer) workspaceContainer.style.display = 'none';
    if (docSubbar) docSubbar.style.display = 'none';
    if (shelfWorkspace) {
      shelfWorkspace.style.display = 'block';
      if (typeof activateShelfLoop === 'function') activateShelfLoop();
    }
    if (smartDock) {
      smartDock.classList.remove('dock-mode-left', 'dock-revealed');
      smartDock.classList.add('dock-mode-bottom');
    }
    if (btnDeleteDoc) btnDeleteDoc.style.display = 'none';
    if (viewToggleTooltip) viewToggleTooltip.textContent = '进入文档工作台';
    if (viewToggleSvg) {
      viewToggleSvg.innerHTML = '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="9" y1="3" x2="9" y2="21"/>';
    }
    return;
  }

  // File viewing / editing modes
  if (shelfWorkspace) shelfWorkspace.style.display = 'none';
  if (workspaceContainer) workspaceContainer.style.display = 'flex';
  if (docSubbar) docSubbar.style.display = 'flex';
  if (smartDock) {
    smartDock.classList.remove('dock-mode-bottom');
    smartDock.classList.add('dock-mode-left');
  }
  if (btnDeleteDoc) btnDeleteDoc.style.display = 'inline-flex';
  if (viewToggleTooltip) viewToggleTooltip.textContent = '返回 3D 陈列';
  if (viewToggleSvg) {
    viewToggleSvg.innerHTML = '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="12" r="2"/>';
  }

  if (!editorPane || !previewPane) return;
  if (mode === 'edit') {
    editorPane.style.display = 'flex';
    previewPane.style.display = 'none';
  } else if (mode === 'preview') {
    editorPane.style.display = 'none';
    previewPane.style.display = 'block';
  } else {
    // split
    editorPane.style.display = 'flex';
    previewPane.style.display = 'block';
  }
}

// 7. Mobile Navigation
function setMobileView(view) {
  if (window.innerWidth > 768) return;
  document.querySelectorAll('.mobile-nav-item').forEach(item => item.classList.remove('active'));
  if (editorPane) editorPane.classList.remove('mobile-active');
  if (previewPane) previewPane.classList.remove('mobile-hidden');

  if (view === 'tree') {
    const el = document.getElementById('mNavTree');
    if (el) el.classList.add('active');
    if (sidebar) sidebar.classList.add('open');
    if (sidebarBackdrop) sidebarBackdrop.classList.add('open');
  } else if (view === 'edit') {
    const el = document.getElementById('mNavEdit');
    if (el) el.classList.add('active');
    closeMobileSidebar();
    if (editorPane) editorPane.classList.add('mobile-active');
    if (previewPane) previewPane.classList.add('mobile-hidden');
  } else if (view === 'preview') {
    const el = document.getElementById('mNavPreview');
    if (el) el.classList.add('active');
    closeMobileSidebar();
    setViewMode('preview');
    updatePreview();
  } else if (view === 'shelf') {
    const el = document.getElementById('mNavShelf');
    if (el) el.classList.add('active');
    closeMobileSidebar();
    setViewMode('shelf');
  } else if (view === 'ai') {
    const el = document.getElementById('mNavAi');
    if (el) el.classList.add('active');
    closeMobileSidebar();
    openAiBridgeModal();
  } else if (view === 'setting') {
    const el = document.getElementById('mNavSetting');
    if (el) el.classList.add('active');
    closeMobileSidebar();
    openServerConfigModal();
  }
}

function closeMobileSidebar() {
  if (sidebar) sidebar.classList.remove('open');
  if (sidebarBackdrop) sidebarBackdrop.classList.remove('open');
}

// 8. Editor Shortcuts & Toolbar
function insertAtCursor(before, after = '') {
  if (!fileEditor) return;
  const start = fileEditor.selectionStart;
  const end = fileEditor.selectionEnd;
  const text = fileEditor.value;
  const selected = text.substring(start, end);

  fileEditor.value = text.substring(0, start) + before + selected + after + text.substring(end);
  fileEditor.selectionStart = start + before.length;
  fileEditor.selectionEnd = start + before.length + selected.length;
  fileEditor.focus();
  isDirty = true;
  updateSaveIndicator();
  updatePreview();
}

function setupEditor() {
  if (!fileEditor) return;
  fileEditor.addEventListener('input', () => {
    isDirty = fileEditor.value !== currentContent;
    updateSaveIndicator();
    updatePreview();
  });

  fileEditor.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      insertAtCursor('  ');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveFile();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      insertAtCursor('**', '**');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      insertAtCursor('*', '*');
    }
  });

  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.onclick = () => {
      const cmd = btn.dataset.cmd;
      if (cmd === 'bold') insertAtCursor('**', '**');
      else if (cmd === 'italic') insertAtCursor('*', '*');
      else if (cmd === 'h1') insertAtCursor('# ');
      else if (cmd === 'h2') insertAtCursor('## ');
      else if (cmd === 'h3') insertAtCursor('### ');
      else if (cmd === 'quote') insertAtCursor('> ');
      else if (cmd === 'code') insertAtCursor('`', '`');
      else if (cmd === 'codeblock') insertAtCursor('```\n', '\n```');
      else if (cmd === 'table') insertAtCursor('\n| 列1 | 列2 |\n| :--- | :--- |\n| 内容1 | 内容2 |\n');
      else if (cmd === 'link') insertAtCursor('[链接文字](', ')');
      else if (cmd === 'image') openModal('uploadImgModal');
      else if (cmd === 'copy-rel') {
        const name = currentFileName ? currentFileName.textContent : '文档';
        navigator.clipboard.writeText(`[${name}](${currentPath})`);
        showToast('已复制文档相对路径引用');
      }
    };
  });

  fileEditor.addEventListener('dragover', (e) => e.preventDefault());
  fileEditor.addEventListener('drop', async (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith('image/')) {
        await uploadImageFile(file, file.name);
      }
    }
  });

  fileEditor.addEventListener('paste', async (e) => {
    if (e.clipboardData && e.clipboardData.items) {
      for (const item of e.clipboardData.items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            await uploadImageFile(file, '剪贴板插图');
          }
        }
      }
    }
  });

  // Intercept Markdown Links to Prevent White Screen Navigation Bug
  if (previewContent) {
    previewContent.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (!link) return;
      const href = link.getAttribute('href');
      if (!href) return;

      // External links
      if (/^(https?:|\/\/|mailto:|tel:)/i.test(href)) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        return;
      }

      // In-page hash link
      if (href.startsWith('#')) return;

      // Internal document links: intercept to avoid browser 404 navigation!
      e.preventDefault();
      const targetPath = decodeURIComponent(href.replace(/^\.?\//, ''));
      if (targetPath.startsWith('assets/') || targetPath.includes('images/') || targetPath.match(/\.(png|jpe?g|gif|svg|webp)$/i)) {
        window.open(resolveImageUrl(targetPath), '_blank');
        return;
      }
      if (targetPath.startsWith('raw_pdfs/') || targetPath.includes('pdfs/') || targetPath.endsWith('.pdf')) {
        window.open(resolvePdfUrl(targetPath), '_blank');
        return;
      }
      loadFile(targetPath);
      if (currentViewMode === 'shelf') {
        setViewMode('split');
      }
    });
  }
}

// 9. Modals Management
function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.add('open');
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove('open');
}

document.querySelectorAll('[data-close]').forEach(btn => {
  btn.onclick = () => closeModal(btn.dataset.close);
});

document.querySelectorAll('.modal-overlay').forEach(modal => {
  modal.onclick = (e) => {
    if (e.target === modal) closeModal(modal.id);
  };
});

// 10. AI Bridge Logic
function openAiBridgeModal() {
  const targetDocsInput = document.getElementById('aiTargetDocs');
  if (targetDocsInput) targetDocsInput.value = currentPath;
  openModal('aiBridgeModal');
  if (typeof window.refreshChatModalState === 'function') {
    window.refreshChatModalState();
  }
}

function setupAiBridge() {
  const tabChat = document.querySelector('[data-tab="tabChat"]');
  const tabPackage = document.querySelector('[data-tab="tabPackage"]');
  const tabWriteback = document.querySelector('[data-tab="tabWriteback"]');
  const tabChatContent = document.getElementById('tabChatContent');
  const tabPackageContent = document.getElementById('tabPackageContent');
  const tabWritebackContent = document.getElementById('tabWritebackContent');
  const aiBridgeFooter = document.getElementById('aiBridgeFooter');
  const btnCopyAiContext = document.getElementById('btnCopyAiContext');
  const btnSaveAiDraft = document.getElementById('btnSaveAiDraft');
  const btnOverwriteCurrent = document.getElementById('btnOverwriteCurrent');

  // Chat Elements
  const chatMessagesContainer = document.getElementById('chatMessagesContainer');
  const chatInputMessage = document.getElementById('chatInputMessage');
  const btnSendChatMessage = document.getElementById('btnSendChatMessage');
  const btnStopChatStream = document.getElementById('btnStopChatStream');
  const btnNewChatSession = document.getElementById('btnNewChatSession');
  const chatSessionListContainer = document.getElementById('chatSessionListContainer');
  const toggleRagSearch = document.getElementById('toggleRagSearch');
  const chatRefDocSelect = document.getElementById('chatRefDocSelect');
  const chatQuickChips = document.getElementById('chatQuickChips');

  let activeChatSessionId = null;
  let chatAbortController = null;
  let isChatGenerating = false;

  // 1. 选项卡切换
  function switchTab(target) {
    [tabChat, tabPackage, tabWriteback].forEach(t => t?.classList.remove('active'));
    if (tabChatContent) tabChatContent.style.display = 'none';
    if (tabPackageContent) tabPackageContent.style.display = 'none';
    if (tabWritebackContent) tabWritebackContent.style.display = 'none';

    if (target === 'tabChat') {
      tabChat?.classList.add('active');
      if (tabChatContent) tabChatContent.style.display = 'flex';
      if (aiBridgeFooter) aiBridgeFooter.style.display = 'none';
      setTimeout(() => chatInputMessage?.focus(), 100);
    } else if (target === 'tabPackage') {
      tabPackage?.classList.add('active');
      if (tabPackageContent) tabPackageContent.style.display = 'block';
      if (aiBridgeFooter) aiBridgeFooter.style.display = 'flex';
      if (btnCopyAiContext) btnCopyAiContext.style.display = 'inline-block';
      if (btnSaveAiDraft) btnSaveAiDraft.style.display = 'none';
      if (btnOverwriteCurrent) btnOverwriteCurrent.style.display = 'none';
    } else if (target === 'tabWriteback') {
      tabWriteback?.classList.add('active');
      if (tabWritebackContent) tabWritebackContent.style.display = 'block';
      if (aiBridgeFooter) aiBridgeFooter.style.display = 'flex';
      if (btnCopyAiContext) btnCopyAiContext.style.display = 'none';
      if (btnSaveAiDraft) btnSaveAiDraft.style.display = 'inline-block';
      if (btnOverwriteCurrent) btnOverwriteCurrent.style.display = 'inline-block';
    }
  }

  if (tabChat) tabChat.onclick = () => switchTab('tabChat');
  if (tabPackage) tabPackage.onclick = () => switchTab('tabPackage');
  if (tabWriteback) tabWriteback.onclick = () => switchTab('tabWriteback');

  // 2. 动态填充文档参考下拉框
  async function populateDocSelect() {
    if (!chatRefDocSelect) return;
    try {
      const res = await KnowledgeApi.getFileTree();
      const files = [];
      const collect = (nodes) => {
        for (const n of nodes) {
          if (n.type !== 'folder') files.push(n);
          if (n.children) collect(n.children);
        }
      };
      if (res && res.data) collect(res.data);

      chatRefDocSelect.innerHTML = `<option value="">(全知识库智能检索)</option>` +
        files.map(f => `<option value="${f.id}" ${f.path === currentPath ? 'selected' : ''}>📄 ${f.name} (${f.path})</option>`).join('');
    } catch (e) {
      console.warn('Failed to populate doc select:', e);
    }
  }

  // 3. 动态加载会话列表
  async function loadSessions() {
    if (!chatSessionListContainer) return;
    try {
      const res = await (window.ChatApi ? window.ChatApi.getChatSessions() : KnowledgeApi.getAiHistory());
      if (res && res.data && Array.isArray(res.data)) {
        chatSessionListContainer.innerHTML = res.data.map(s => `
          <div class="chat-session-item ${s.id === activeChatSessionId ? 'active' : ''}" data-id="${s.id}">
            <span class="chat-session-title" title="${s.title}">${s.title || '无标题会话'}</span>
            <button class="chat-session-del-btn" title="删除会话" data-del="${s.id}">✕</button>
          </div>
        `).join('');

        chatSessionListContainer.querySelectorAll('.chat-session-item').forEach(item => {
          item.onclick = (e) => {
            if (e.target.classList.contains('chat-session-del-btn')) return;
            selectSession(item.getAttribute('data-id'));
          };
        });

        chatSessionListContainer.querySelectorAll('.chat-session-del-btn').forEach(btn => {
          btn.onclick = async (e) => {
            e.stopPropagation();
            const sid = btn.getAttribute('data-del');
            if (confirm('确定要删除这条对话记录吗？')) {
              await (window.ChatApi ? window.ChatApi.deleteChatSession(sid) : Promise.resolve());
              if (activeChatSessionId === sid) {
                resetChatMessages();
              }
              await loadSessions();
            }
          };
        });
      }
    } catch (err) {
      console.warn('加载会话列表失败:', err);
    }
  }

  // 4. 重置/新建对话
  function resetChatMessages() {
    activeChatSessionId = null;
    if (chatSessionListContainer) {
      chatSessionListContainer.querySelectorAll('.chat-session-item').forEach(i => i.classList.remove('active'));
    }
    if (chatMessagesContainer) {
      chatMessagesContainer.innerHTML = `
        <div class="chat-welcome-notice">
          <div class="notice-icon">🤖</div>
          <div class="notice-text">
            <strong>欢迎使用全平台 AI 知识库对话引擎</strong>
            <p>基于私有 Markdown、PDF 文献与代码的智能问答与多轮对话。回答中引用的资料用 <code>[[文件名]]</code> 标注，点击来源胶囊可直接定位打开对应文档。</p>
          </div>
        </div>
      `;
    }
  }

  if (btnNewChatSession) {
    btnNewChatSession.onclick = resetChatMessages;
  }

  // 5. 选中并加载单条会话历史
  async function selectSession(sessionId) {
    activeChatSessionId = sessionId;
    if (chatSessionListContainer) {
      chatSessionListContainer.querySelectorAll('.chat-session-item').forEach(i => {
        i.classList.toggle('active', i.getAttribute('data-id') === sessionId);
      });
    }

    try {
      const res = await (window.ChatApi ? window.ChatApi.getSessionDetail(sessionId) : Promise.resolve({ data: null }));
      if (res && res.data && chatMessagesContainer) {
        chatMessagesContainer.innerHTML = '';
        const messages = res.data.messages || [];
        for (const msg of messages) {
          appendMessageBubble(msg.role, msg.content, msg.sources);
        }
        scrollChatToBottom();
      }
    } catch (err) {
      showToast('加载历史会话失败: ' + err.message, 'error');
    }
  }

  // 辅助渲染消息气泡
  function appendMessageBubble(role, content, sources = []) {
    if (!chatMessagesContainer) return null;
    const row = document.createElement('div');
    row.className = `chat-message-row ${role}`;

    const bubble = document.createElement('div');
    bubble.className = 'chat-message-bubble';

    if (role === 'user') {
      bubble.textContent = content;
    } else {
      bubble.innerHTML = window.marked ? window.marked.parse(content || '') : content;
    }
    row.appendChild(bubble);

    // 渲染来源引用胶囊标签
    if (role === 'assistant' && sources && sources.length > 0) {
      const sourcesRow = document.createElement('div');
      sourcesRow.className = 'chat-sources-row';
      sourcesRow.innerHTML = `<span class="sources-label">📚 参考来源:</span>` +
        sources.map(s => `<span class="source-ref-pill" data-path="${s.path}" title="${s.snippet || s.path}">📄 ${s.name}</span>`).join('');
      row.appendChild(sourcesRow);

      sourcesRow.querySelectorAll('.source-ref-pill').forEach(pill => {
        pill.onclick = () => {
          const docPath = pill.getAttribute('data-path');
          if (docPath) {
            closeModal('aiBridgeModal');
            if (typeof loadFile === 'function') {
              loadFile(docPath);
            }
          }
        };
      });
    }

    chatMessagesContainer.appendChild(row);
    scrollChatToBottom();
    return bubble;
  }

  function scrollChatToBottom() {
    if (chatMessagesContainer) {
      chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
    }
  }

  // 6. 执行流式提问
  async function sendMessage(customPrompt) {
    const rawText = customPrompt || (chatInputMessage ? chatInputMessage.value.trim() : '');
    if (!rawText || isChatGenerating) return;

    if (chatInputMessage) chatInputMessage.value = '';

    // 渲染用户提问气泡
    appendMessageBubble('user', rawText);

    // 创建 Assistant 占位气泡
    const assistantRow = document.createElement('div');
    assistantRow.className = 'chat-message-row assistant';
    const assistantBubble = document.createElement('div');
    assistantBubble.className = 'chat-message-bubble';
    assistantBubble.innerHTML = `<span class="ai-typing-cursor"></span>`;
    assistantRow.appendChild(assistantBubble);
    chatMessagesContainer.appendChild(assistantRow);
    scrollChatToBottom();

    // 切换按钮状态
    isChatGenerating = true;
    if (btnSendChatMessage) btnSendChatMessage.style.display = 'none';
    if (btnStopChatStream) btnStopChatStream.style.display = 'inline-flex';

    chatAbortController = new AbortController();
    let accumulatedText = '';
    let currentSources = [];

    const selectedFileId = chatRefDocSelect ? chatRefDocSelect.value : '';
    const enableRag = toggleRagSearch ? toggleRagSearch.checked : true;

    try {
      await (window.ChatApi ? window.ChatApi.streamChat : KnowledgeApi.streamChat)(
        {
          sessionId: activeChatSessionId || undefined,
          message: rawText,
          referencedFileIds: selectedFileId ? [selectedFileId] : undefined,
          enableRag
        },
        {
          onMeta: (meta) => {
            activeChatSessionId = meta.sessionId;
            currentSources = meta.sources || [];
            // 更新会话列表选中状态
            loadSessions();
          },
          onDelta: (delta) => {
            accumulatedText += delta;
            if (window.marked) {
              assistantBubble.innerHTML = window.marked.parse(accumulatedText) + `<span class="ai-typing-cursor"></span>`;
            } else {
              assistantBubble.textContent = accumulatedText;
            }
            scrollChatToBottom();
          },
          onDone: (full) => {
            if (window.marked) {
              assistantBubble.innerHTML = window.marked.parse(full || accumulatedText);
            } else {
              assistantBubble.textContent = full || accumulatedText;
            }

            // 渲染来源胶囊
            if (currentSources.length > 0) {
              const sourcesRow = document.createElement('div');
              sourcesRow.className = 'chat-sources-row';
              sourcesRow.innerHTML = `<span class="sources-label">📚 参考来源:</span>` +
                currentSources.map(s => `<span class="source-ref-pill" data-path="${s.path}" title="${s.snippet || s.path}">📄 ${s.name}</span>`).join('');
              assistantRow.appendChild(sourcesRow);

              sourcesRow.querySelectorAll('.source-ref-pill').forEach(pill => {
                pill.onclick = () => {
                  const docPath = pill.getAttribute('data-path');
                  if (docPath) {
                    closeModal('aiBridgeModal');
                    if (typeof loadFile === 'function') loadFile(docPath);
                  }
                };
              });
            }
            scrollChatToBottom();
            loadSessions();
          },
          onError: (err) => {
            assistantBubble.innerHTML = `<span style="color: #ef4444;">⚠️ 生成中断或异常: ${err.message}</span>`;
            scrollChatToBottom();
          }
        },
        chatAbortController.signal
      );
    } catch (err) {
      if (!chatAbortController.signal.aborted) {
        assistantBubble.innerHTML = `<span style="color: #ef4444;">⚠️ 发生异常: ${err.message}</span>`;
      }
    } finally {
      isChatGenerating = false;
      if (btnSendChatMessage) btnSendChatMessage.style.display = 'inline-flex';
      if (btnStopChatStream) btnStopChatStream.style.display = 'none';
      setTimeout(() => chatInputMessage?.focus(), 50);
    }
  }

  if (btnSendChatMessage) {
    btnSendChatMessage.onclick = () => sendMessage();
  }

  if (btnStopChatStream) {
    btnStopChatStream.onclick = () => {
      if (chatAbortController) {
        chatAbortController.abort();
      }
    };
  }

  if (chatInputMessage) {
    chatInputMessage.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    };
  }

  // 快捷 Prompt 芯片
  if (chatQuickChips) {
    chatQuickChips.querySelectorAll('.chip-item').forEach(chip => {
      chip.onclick = () => {
        const p = chip.getAttribute('data-prompt');
        if (p) sendMessage(p);
      };
    });
  }

  // 暴露模态框刷新触发钩子
  window.refreshChatModalState = () => {
    populateDocSelect();
    loadSessions();
    switchTab('tabChat');
  };

  // 7. 预设 Prompt 芯片与上下文复制 (Tab 1)
  async function loadPromptChips() {
    const wrapper = document.getElementById('aiPromptChipsWrapper');
    if (!wrapper) return;
    try {
      const res = await KnowledgeApi.getAiPrompts();
      if (res && res.code === 200 && Array.isArray(res.data)) {
        wrapper.innerHTML = res.data.map(p => 
          `<span class="prompt-chip" data-prompt="${p.prompt}">${p.label || p.title}</span>`
        ).join('');

        wrapper.querySelectorAll('.prompt-chip').forEach(chip => {
          chip.onclick = () => {
            const promptInput = document.getElementById('aiPromptCustom');
            if (promptInput) {
              promptInput.value = chip.getAttribute('data-prompt');
              promptInput.focus();
            }
          };
        });
      }
    } catch (e) {
      console.warn('Failed to load AI prompt chips via KnowledgeApi:', e);
    }
  }

  loadPromptChips();

  if (btnCopyAiContext) {
    btnCopyAiContext.onclick = async () => {
      try {
        const promptInput = document.getElementById('aiPromptCustom');
        const userPrompt = promptInput ? promptInput.value.trim() : '';
        btnCopyAiContext.disabled = true;
        btnCopyAiContext.textContent = '打包中...';

        const res = await KnowledgeApi.packageAiContext([currentPath], userPrompt);
        btnCopyAiContext.disabled = false;
        btnCopyAiContext.textContent = '📋 打包并复制上下文';

        if (res && res.code === 200 && res.data) {
          await navigator.clipboard.writeText(res.data.context);
          showToast('已复制完整 Context！可直接粘贴进 DeepSeek/豆包等');
          closeModal('aiBridgeModal');
        } else {
          showToast(res?.message || '打包失败', 'error');
        }
      } catch (err) {
        btnCopyAiContext.disabled = false;
        btnCopyAiContext.textContent = '📋 打包并复制上下文';
        showToast('打包上下文失败: ' + err.message, 'error');
      }
    };
  }

  // 8. 回写与草稿 (Tab 2)
  async function handleWriteback(mode) {
    const respArea = document.getElementById('aiResponseText');
    const content = respArea ? respArea.value.trim() : '';
    if (!content) {
      showToast('请先粘贴 AI 回复的内容', 'error');
      return;
    }
    const titleInput = document.getElementById('aiDraftTitle');
    const title = (titleInput && titleInput.value.trim()) || 'AI回复草稿';
    const modelInput = document.getElementById('aiModelName');
    const aiModel = (modelInput && modelInput.value.trim()) || 'DeepSeek-R1';

    try {
      if (mode === 'overwrite') {
        const res = await KnowledgeApi.saveDocument(currentPath, content);
        if (res && res.code === 200) {
          showToast('已成功覆盖当前文档！');
          closeModal('aiBridgeModal');
          if (respArea) respArea.value = '';
          await loadTree();
          await loadFile(currentPath);
        } else {
          showToast(res?.message || '覆盖保存失败', 'error');
        }
      } else {
        const res = await KnowledgeApi.saveAiDraft(title, content, aiModel);
        if (res && res.code === 200) {
          showToast(res.message);
          closeModal('aiBridgeModal');
          if (respArea) respArea.value = '';
          await loadTree();
          await loadFile(res.data.savedPath);
        } else {
          showToast(res?.message || '入库草稿箱失败', 'error');
        }
      }
    } catch (err) {
      showToast('回写入库网络异常: ' + err.message, 'error');
    }
  }

  if (btnSaveAiDraft) btnSaveAiDraft.onclick = () => handleWriteback('draft');
  if (btnOverwriteCurrent) {
    btnOverwriteCurrent.onclick = () => {
      if (confirm(`确定要直接覆盖当前文档（${currentPath}）吗？建议重大改动先存为草稿。`)) {
        handleWriteback('overwrite');
      }
    };
  }
}

// 11. Image Upload Helper
async function uploadImageFile(file, desc = '', tags = '') {
  try {
    showToast('正在上传图片并登记索引...', 'success');
    const res = await KnowledgeApi.uploadFile(file, desc, tags);
    if (res && res.code === 200 && res.data) {
      insertAtCursor(`\n${res.data.markdownSnippet}\n`);
      showToast('图片上传成功并已插入光标处！');
      loadTree();
    } else {
      showToast(res?.message || '图片上传失败', 'error');
    }
  } catch (err) {
    showToast('图片上传出错: ' + err.message, 'error');
  }
}

// 12. Setup Modals & Buttons
function setupModals() {
  // Dynamically load folder options from KnowledgeApi
  async function populateFolderOptions() {
    const folderEl = document.getElementById('newDocFolder');
    if (!folderEl) return;
    try {
      const res = await KnowledgeApi.getFolderOptions();
      if (res && res.code === 200 && Array.isArray(res.data)) {
        folderEl.innerHTML = res.data.map(f => `<option value="${f}">${f}</option>`).join('');
      }
    } catch (e) {
      console.warn('Failed to load folder options via KnowledgeApi:', e);
    }
  }
  populateFolderOptions();

  const btnNewDoc = document.getElementById('btnNewDoc');
  if (btnNewDoc) {
    btnNewDoc.onclick = () => {
      populateFolderOptions();
      openModal('newDocModal');
    };
  }

  const btnConfirmCreateDoc = document.getElementById('btnConfirmCreateDoc');
  if (btnConfirmCreateDoc) {
    btnConfirmCreateDoc.onclick = async () => {
      const folderEl = document.getElementById('newDocFolder');
      const folder = folderEl ? folderEl.value : '01_Notes_and_Docs/projects';
      const fileInput = document.getElementById('newDocFilename');
      let filename = fileInput ? fileInput.value.trim() : '';
      if (!filename) {
        showToast('请输入文件名', 'error');
        return;
      }
      if (!filename.endsWith('.md')) filename += '.md';
      const descInput = document.getElementById('newDocDesc');
      const desc = descInput ? descInput.value.trim() : '';
      const contentInput = document.getElementById('newDocContent');
      const customContent = contentInput ? contentInput.value.trim() : '';

      try {
        btnConfirmCreateDoc.disabled = true;
        btnConfirmCreateDoc.textContent = '创建中...';
        // Phase 08: Unified KnowledgeApi document creation
        const res = await KnowledgeApi.createDocument(folder, filename, customContent, desc);
        btnConfirmCreateDoc.disabled = false;
        btnConfirmCreateDoc.textContent = '创建并打开';

        if (res && res.code === 200) {
          closeModal('newDocModal');
          if (fileInput) fileInput.value = '';
          if (descInput) descInput.value = '';
          if (contentInput) contentInput.value = '';
          showToast(`新建文档成功：${res.data.path}`);
          await loadTree();
          if (typeof refreshShelfWithTree === 'function') {
            refreshShelfWithTree();
          }
          await loadFile(res.data.path);
          setViewMode('split');
        } else {
          showToast(res?.message || '新建失败', 'error');
        }
      } catch (e) {
        btnConfirmCreateDoc.disabled = false;
        btnConfirmCreateDoc.textContent = '创建并打开';
        showToast('新建失败: ' + e.message, 'error');
      }
    };
  }

  // Delete current opened document button (top bar)
  const btnDeleteCurrent = document.getElementById('btnDeleteCurrentDoc');
  if (btnDeleteCurrent) {
    btnDeleteCurrent.onclick = () => {
      deleteDocument(currentPath);
    };
  }

  // Delete document button from detail sheet
  const btnDeleteSheet = document.getElementById('btnDeleteFromSheet');
  if (btnDeleteSheet) {
    btnDeleteSheet.onclick = () => {
      if (shelfDocs && shelfDocs[shelfCurrentIndex]) {
        deleteDocument(shelfDocs[shelfCurrentIndex].path);
      }
    };
  }

  const btnUploadImg = document.getElementById('btnUploadImg');
  if (btnUploadImg) btnUploadImg.onclick = () => openModal('uploadImgModal');

  const btnConfirmUploadImg = document.getElementById('btnConfirmUploadImg');
  if (btnConfirmUploadImg) {
    btnConfirmUploadImg.onclick = async () => {
      const fileInput = document.getElementById('imageFileInput');
      if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
        showToast('请选择要上传的图片', 'error');
        return;
      }
      const descInput = document.getElementById('imageDescInput');
      const desc = descInput ? descInput.value.trim() : '';
      const tagsInput = document.getElementById('imageTagsInput');
      const tags = tagsInput ? tagsInput.value.trim() : '';
      await uploadImageFile(fileInput.files[0], desc, tags);
      closeModal('uploadImgModal');
      fileInput.value = '';
      if (descInput) descInput.value = '';
    };
  }

  const btnUploadPdf = document.getElementById('btnUploadPdf');
  if (btnUploadPdf) btnUploadPdf.onclick = () => openModal('uploadPdfModal');

  const btnConfirmUploadPdf = document.getElementById('btnConfirmUploadPdf');
  if (btnConfirmUploadPdf) {
    btnConfirmUploadPdf.onclick = async () => {
      const fileInput = document.getElementById('pdfFileInput');
      if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
        showToast('请选择 PDF 文件', 'error');
        return;
      }

      try {
        showToast('正在上传并自动解析 PDF 为纯文本 Markdown...', 'success');
        const res = await KnowledgeApi.uploadFile(fileInput.files[0], 'PDF 文献参考', 'pdf,reference');
        if (res && res.code === 200 && res.data) {
          showToast('PDF 上传并登记索引成功！');
          closeModal('uploadPdfModal');
          fileInput.value = '';
          await loadTree();
          loadFile(res.data.path);
        } else {
          showToast(res?.message || 'PDF 解析遇到问题', 'error');
        }
      } catch (err) {
        showToast('PDF 上传发生错误: ' + err.message, 'error');
      }
    };
  }

  const btnServerStatus = document.getElementById('btnServerStatus');
  if (btnServerStatus) btnServerStatus.onclick = () => openModal('qrModal');
  const btnOpenQrModal = document.getElementById('btnOpenQrModal');
  if (btnOpenQrModal) btnOpenQrModal.onclick = () => openModal('qrModal');
  const qrCopyLink = document.getElementById('qrCopyLink');
  if (qrCopyLink) {
    qrCopyLink.onclick = () => {
      const qrUrl = document.getElementById('qrUrlText');
      if (qrUrl) navigator.clipboard.writeText(qrUrl.textContent);
      showToast('已复制手机访问地址');
    };
  }

  const btnOpenAiBridge = document.getElementById('btnOpenAiBridge');
  if (btnOpenAiBridge) btnOpenAiBridge.onclick = openAiBridgeModal;
  const btnTriggerAi = document.getElementById('btnTriggerAiForThis');
  if (btnTriggerAi) btnTriggerAi.onclick = openAiBridgeModal;

  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.onclick = () => setViewMode(btn.dataset.mode);
  });

  // Mobile Bottom Nav
  const mNavTree = document.getElementById('mNavTree');
  if (mNavTree) mNavTree.onclick = () => setMobileView('tree');
  const mNavEdit = document.getElementById('mNavEdit');
  if (mNavEdit) mNavEdit.onclick = () => setMobileView('edit');
  const mNavPreview = document.getElementById('mNavPreview');
  if (mNavPreview) mNavPreview.onclick = () => setMobileView('preview');
  const mNavAi = document.getElementById('mNavAi');
  if (mNavAi) mNavAi.onclick = () => setMobileView('ai');
  const mNavSetting = document.getElementById('mNavSetting');
  if (mNavSetting) mNavSetting.onclick = () => setMobileView('setting');
  if (sidebarBackdrop) sidebarBackdrop.onclick = closeMobileSidebar;

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      loadTree(searchInput.value.trim());
    });
  }

  if (btnSaveFile) btnSaveFile.onclick = saveFile;
}

// 13. Server Config Modal
function openServerConfigModal() {
  const input = document.getElementById('serverUrlInput');
  if (input) input.value = API_BASE || localStorage.getItem('ai_kb_server_url') || 'https://ai-knowledge-base-drro.onrender.com';
  const resultDiv = document.getElementById('serverConnTestResult');
  if (resultDiv) resultDiv.innerHTML = '';
  openModal('serverConfigModal');
}

function setupServerConfigModal() {
  const btnOpen = document.getElementById('btnOpenServerConfig');
  if (btnOpen) btnOpen.onclick = openServerConfigModal;

  const btnSave = document.getElementById('btnSaveServerConfig');
  const input = document.getElementById('serverUrlInput');
  const resultDiv = document.getElementById('serverConnTestResult');

  if (btnSave && input) {
    btnSave.onclick = async () => {
      let target = input.value.trim().replace(/\/+$/, '');
      if (!target) {
        showToast('请输入服务器地址', 'error');
        return;
      }
      if (!target.startsWith('http://') && !target.startsWith('https://')) {
        target = 'https://' + target;
      }

      if (resultDiv) resultDiv.innerHTML = `<span style="color: #60a5fa;">⏳ 正在测试连接 ${target}...</span>`;

      try {
        const testRes = await safeFetch(`${target}/api/status`, {}, 4000);
        const data = await testRes.json();
        if (data.status === 'ok' || data.code === 200 || data.data?.status === 'ok') {
          if (resultDiv) resultDiv.innerHTML = `<span style="color: var(--success);">✅ 成功连接到资料库服务！</span>`;
          API_BASE = target;
          localStorage.setItem('ai_kb_server_url', target);
          showToast('服务器连接成功！');
          setTimeout(() => {
            closeModal('serverConfigModal');
            loadTree();
            loadFile('INDEX.md');
          }, 800);
        } else {
          if (resultDiv) resultDiv.innerHTML = `<span style="color: var(--danger);">❌ 服务器返回异常响应</span>`;
        }
      } catch (err) {
        if (resultDiv) {
          resultDiv.innerHTML = `
            <div style="color: var(--danger); line-height: 1.5;">
              ❌ 无法连接 (${err.message})<br>
              <span style="font-size:11px; color:var(--text-muted);">建议填写云端地址：https://ai-knowledge-base-drro.onrender.com</span>
            </div>
          `;
        }
      }
    };
  }
  // File System Access API buttons
  const btnPickFsa = document.getElementById('btnPickFsaDirectory');
  if (btnPickFsa) {
    btnPickFsa.onclick = async () => {
      await StorageDriver.pickDirectory();
    };
  }

  const btnDisconnectFsa = document.getElementById('btnDisconnectFsa');
  if (btnDisconnectFsa) {
    btnDisconnectFsa.onclick = async () => {
      await StorageDriver.disconnectFsa();
    };
  }
}

// 13.5 GitHub Private Repo Cloud Sync UI & Git Version History
function setupGitHubSyncUI() {
  const ghTokenInput = document.getElementById('ghTokenInput');
  const ghOwnerInput = document.getElementById('ghOwnerInput');
  const ghRepoInput = document.getElementById('ghRepoInput');
  const ghBranchInput = document.getElementById('ghBranchInput');
  const ghAutoSyncCheckbox = document.getElementById('ghAutoSyncCheckbox');
  const btnToggleTokenVis = document.getElementById('btnToggleTokenVis');
  const btnTestGitHub = document.getElementById('btnTestGitHub');
  const btnSyncNow = document.getElementById('btnSyncNow');
  const ghTestResult = document.getElementById('ghTestResult');
  const githubStatusBadge = document.getElementById('githubStatusBadge');
  const btnCloudSync = document.getElementById('btnCloudSync');
  const syncIcon = document.getElementById('syncIcon');
  const syncLabel = document.getElementById('syncLabel');
  const btnDocHistory = document.getElementById('btnDocHistory');

  // Load existing config
  const cfg = githubSyncService.getConfig();
  if (ghTokenInput) ghTokenInput.value = cfg.token || '';
  if (ghOwnerInput) ghOwnerInput.value = cfg.owner || '';
  if (ghRepoInput) ghRepoInput.value = cfg.repo || '';
  if (ghBranchInput) ghBranchInput.value = cfg.branch || 'main';
  if (ghAutoSyncCheckbox) ghAutoSyncCheckbox.checked = cfg.autoSyncOnSave !== false;

  function updateBadge() {
    if (!githubStatusBadge) return;
    if (githubSyncService.isConfigured()) {
      const c = githubSyncService.getConfig();
      githubStatusBadge.textContent = `${c.owner}/${c.repo} (${c.branch})`;
      githubStatusBadge.style.background = 'rgba(52, 211, 153, 0.2)';
      githubStatusBadge.style.color = '#34d399';
    } else {
      githubStatusBadge.textContent = '未配置';
      githubStatusBadge.style.background = 'rgba(255, 255, 255, 0.1)';
      githubStatusBadge.style.color = 'var(--text-dim)';
    }
  }
  updateBadge();

  // Toggle token visibility
  if (btnToggleTokenVis && ghTokenInput) {
    btnToggleTokenVis.onclick = () => {
      const isPwd = ghTokenInput.type === 'password';
      ghTokenInput.type = isPwd ? 'text' : 'password';
      btnToggleTokenVis.textContent = isPwd ? '🙈' : '👁️';
    };
  }

  // Save on input change
  function saveCurrentInputs() {
    if (!ghTokenInput || !ghOwnerInput || !ghRepoInput) return;
    githubSyncService.saveConfig({
      token: ghTokenInput.value.trim(),
      owner: ghOwnerInput.value.trim(),
      repo: ghRepoInput.value.trim(),
      branch: (ghBranchInput ? ghBranchInput.value.trim() : '') || 'main',
      autoSyncOnSave: ghAutoSyncCheckbox ? ghAutoSyncCheckbox.checked : true
    });
    updateBadge();
  }

  [ghTokenInput, ghOwnerInput, ghRepoInput, ghBranchInput, ghAutoSyncCheckbox].forEach(el => {
    if (el) {
      el.addEventListener('change', saveCurrentInputs);
      el.addEventListener('blur', saveCurrentInputs);
    }
  });

  // Test connection
  if (btnTestGitHub) {
    btnTestGitHub.onclick = async () => {
      saveCurrentInputs();
      if (ghTestResult) {
        ghTestResult.innerHTML = '<span style="color:#60a5fa;">⏳ 连接测试中...</span>';
      }
      const testRes = await githubSyncService.testConnection();
      if (ghTestResult) {
        ghTestResult.innerHTML = testRes.success
          ? `<span style="color:#34d399;">${testRes.message}</span>`
          : `<span style="color:#f87171;">❌ ${testRes.message}</span>`;
      }
      showToast(testRes.success ? 'GitHub 仓库连接成功！' : testRes.message, testRes.success ? 'success' : 'error');
    };
  }

  // Full two-way sync
  if (btnSyncNow) {
    btnSyncNow.onclick = async () => {
      saveCurrentInputs();
      if (!githubSyncService.isConfigured()) {
        showToast('请先填写 GitHub Token、Owner 与 Repo', 'error');
        return;
      }
      btnSyncNow.disabled = true;
      btnSyncNow.innerHTML = '<span>⏳ 正在同步...</span>';
      const res = await githubSyncService.syncWorkspace(StorageDriver, (status) => {
        if (ghTestResult) ghTestResult.innerHTML = `<span style="color:#60a5fa;">${status.message}</span>`;
      });
      btnSyncNow.disabled = false;
      btnSyncNow.innerHTML = '<span>🔄 立即双向同步全库</span>';
      if (res.success) {
        showToast(`云同步成功！拉取 ${res.pulled} 个，上传 ${res.pushed} 个`, 'success');
        await loadTree();
        await loadFile(currentPath);
      } else {
        showToast(`云同步完成 (部分异常): ${res.errors.join('; ')}`, 'warning');
      }
    };
  }

  // Top-bar Cloud Sync button
  if (btnCloudSync) {
    btnCloudSync.onclick = async () => {
      if (!githubSyncService.isConfigured()) {
        openServerConfigModal();
        showToast('请先配置 GitHub 私有仓库凭证', 'info');
        return;
      }
      showToast('开始与 GitHub 云端双向同步...', 'info');
      const res = await githubSyncService.syncWorkspace(StorageDriver);
      if (res.success) {
        showToast(`云同步成功！拉取 ${res.pulled} 个，上传 ${res.pushed} 个`, 'success');
        await loadTree();
        await loadFile(currentPath);
      } else {
        showToast(`云同步完成: ${res.errors.join('; ')}`, 'warning');
      }
    };
  }

  // Listen to sync state changes for top bar pill
  githubSyncService.onStateChange((evt) => {
    if (!btnCloudSync || !syncIcon || !syncLabel) return;
    if (evt.state === 'syncing') {
      syncIcon.textContent = '🔄';
      syncIcon.style.display = 'inline-block';
      syncLabel.textContent = '同步中...';
      btnCloudSync.style.borderColor = '#60a5fa';
      btnCloudSync.style.color = '#60a5fa';
    } else if (evt.state === 'success') {
      syncIcon.textContent = '☁️';
      syncLabel.textContent = '已同步';
      btnCloudSync.style.borderColor = '#34d399';
      btnCloudSync.style.color = '#34d399';
      setTimeout(() => {
        if (syncLabel.textContent === '已同步') {
          syncLabel.textContent = '云同步';
          btnCloudSync.style.borderColor = '';
          btnCloudSync.style.color = '';
        }
      }, 4000);
    } else if (evt.state === 'error') {
      syncIcon.textContent = '⚠️';
      syncLabel.textContent = '同步异常';
      btnCloudSync.style.borderColor = '#f87171';
      btnCloudSync.style.color = '#f87171';
    } else {
      syncIcon.textContent = '☁️';
      syncLabel.textContent = '云同步';
      btnCloudSync.style.borderColor = '';
      btnCloudSync.style.color = '';
    }
  });

  // Setup Document Version History Modal
  if (btnDocHistory) {
    btnDocHistory.onclick = async () => {
      if (!githubSyncService.isConfigured()) {
        openServerConfigModal();
        showToast('请先配置 GitHub 私有仓库凭证以查看 Git 版本历史', 'info');
        return;
      }
      openModal('versionHistoryModal');
      const docPathInfo = document.getElementById('historyDocPathInfo');
      const listContainer = document.getElementById('historyListContainer');
      if (docPathInfo) docPathInfo.textContent = `当前文档：${currentPath}`;
      if (listContainer) {
        listContainer.innerHTML = '<div style="padding: 24px; text-align: center; color: var(--text-dim);">⏳ 正在查询 GitHub Git 提交记录...</div>';
      }

      const history = await githubSyncService.getFileHistory(currentPath);
      if (!listContainer) return;

      if (!history || history.length === 0) {
        listContainer.innerHTML = `
          <div style="padding: 32px 16px; text-align: center; color: var(--text-dim);">
            <div style="font-size: 24px; margin-bottom: 8px;">📜</div>
            <div>云端暂无 <b>${currentPath}</b> 的历史提交记录</div>
            <div style="font-size: 11px; margin-top: 6px; color: var(--text-muted);">保存文档或点击“立即双向同步”后即可生成 Git 版本</div>
          </div>
        `;
        return;
      }

      listContainer.innerHTML = '';
      history.forEach((item, idx) => {
        const row = document.createElement('div');
        row.style.cssText = `
          padding: 12px 14px;
          margin-bottom: 8px;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.08);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        `;

        const isLatest = idx === 0;
        const dateStr = item.date ? new Date(item.date).toLocaleString('zh-CN') : '';

        row.innerHTML = `
          <div style="flex: 1; overflow: hidden;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
              <code style="background: rgba(96, 165, 250, 0.15); color: #60a5fa; padding: 2px 6px; border-radius: 4px; font-size: 11px;">${item.shortSha}</code>
              ${isLatest ? '<span style="font-size: 10px; background: rgba(52, 211, 153, 0.2); color: #34d399; padding: 1px 6px; border-radius: 10px;">最新提交</span>' : ''}
              <span style="font-size: 11px; color: var(--text-muted);">${item.author} · ${dateStr}</span>
            </div>
            <div style="font-size: 13px; color: var(--text-main); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              ${item.message}
            </div>
          </div>
          <div style="display: flex; gap: 6px; flex-shrink: 0;">
            <button class="btn-action btn-sm btn-rollback" data-sha="${item.sha}" style="font-size: 11px; padding: 4px 10px;">
              <span>⏪ 回退到此版</span>
            </button>
          </div>
        `;

        const btnRollback = row.querySelector('.btn-rollback');
        if (btnRollback) {
          btnRollback.onclick = async () => {
            if (!confirm(`确定要将当前文档回退至版本 [${item.shortSha}] 吗？\n提交信息: ${item.message}`)) return;
            btnRollback.textContent = '读取中...';
            try {
              const oldContent = await githubSyncService.getFileContentAtCommit(currentPath, item.sha);
              if (fileEditor) {
                fileEditor.value = oldContent;
                currentContent = oldContent;
                updatePreview();
              }
              await StorageDriver.writeFile(currentPath, oldContent);
              closeModal('versionHistoryModal');
              showToast(`已成功将文档回退至版本 [${item.shortSha}]`, 'success');
            } catch (err) {
              showToast(`回退版本失败: ${err.message}`, 'error');
              btnRollback.textContent = '⏪ 回退到此版';
            }
          };
        }

        listContainer.appendChild(row);
      });
    };
  }
}

// ============================================
// 13.5 用户身份认证中心 (Authentication Modal Logic)
// ============================================
function updateAuthUI() {
  const token = localStorage.getItem('accessToken');
  let user = null;
  try {
    user = JSON.parse(localStorage.getItem('currentUser') || 'null');
  } catch (e) {
    user = null;
  }

  const btnUserAuth = document.getElementById('btnUserAuth');
  const userAuthLabel = document.getElementById('userAuthLabel');
  const userAuthIcon = document.getElementById('userAuthIcon');
  const dockUserTooltip = document.getElementById('dockUserTooltip');
  const authUnloggedView = document.getElementById('authUnloggedView');
  const authLoggedInView = document.getElementById('authLoggedInView');
  const authLoggedUsername = document.getElementById('authLoggedUsername');
  const authLoggedEmail = document.getElementById('authLoggedEmail');

  if (token && user) {
    if (userAuthLabel) userAuthLabel.textContent = user.username || user.email || '个人中心';
    if (userAuthIcon) userAuthIcon.textContent = '👤';
    if (btnUserAuth) {
      btnUserAuth.title = `已登录: ${user.username || user.email} (点击管理账号)`;
      btnUserAuth.style.borderColor = '#34d399';
    }
    if (dockUserTooltip) dockUserTooltip.textContent = `个人中心: ${user.username || user.email}`;
    if (authUnloggedView) authUnloggedView.style.display = 'none';
    if (authLoggedInView) authLoggedInView.style.display = 'block';
    if (authLoggedUsername) authLoggedUsername.textContent = user.username || '知识库用户';
    if (authLoggedEmail) authLoggedEmail.textContent = user.email || '';
  } else {
    if (userAuthLabel) userAuthLabel.textContent = '登录 / 注册';
    if (userAuthIcon) userAuthIcon.textContent = '👤';
    if (btnUserAuth) {
      btnUserAuth.title = '用户登录 / 注册 / 个人中心';
      btnUserAuth.style.borderColor = 'rgba(31,63,176,0.3)';
    }
    if (dockUserTooltip) dockUserTooltip.textContent = '用户登录 / 注册';
    if (authUnloggedView) authUnloggedView.style.display = 'block';
    if (authLoggedInView) authLoggedInView.style.display = 'none';
  }
}

function openAuthModal() {
  updateAuthUI();
  openModal('authModal');
}

function setupAuthModal() {
  const btnUserAuth = document.getElementById('btnUserAuth');
  if (btnUserAuth) {
    btnUserAuth.onclick = openAuthModal;
  }

  const tabLogin = document.getElementById('authTabLogin');
  const tabReg = document.getElementById('authTabRegister');
  const formLogin = document.getElementById('authLoginForm');
  const formReg = document.getElementById('authRegisterForm');
  const errLogin = document.getElementById('authLoginError');
  const errReg = document.getElementById('authRegError');

  if (tabLogin && tabReg && formLogin && formReg) {
    tabLogin.onclick = () => {
      tabLogin.classList.add('active');
      tabReg.classList.remove('active');
      formLogin.style.display = 'block';
      formReg.style.display = 'none';
      if (errLogin) errLogin.style.display = 'none';
    };
    tabReg.onclick = () => {
      tabReg.classList.add('active');
      tabLogin.classList.remove('active');
      formLogin.style.display = 'none';
      formReg.style.display = 'block';
      if (errReg) errReg.style.display = 'none';
    };
  }

  // 提交登录
  const btnSubmitLogin = document.getElementById('btnSubmitLogin');
  const emailInput = document.getElementById('authLoginEmail');
  const pwdInput = document.getElementById('authLoginPassword');

  async function handleLogin() {
    const email = emailInput?.value.trim();
    const password = pwdInput?.value.trim();
    if (!email || !password) {
      if (errLogin) {
        errLogin.textContent = '请完整填写邮箱与密码';
        errLogin.style.display = 'block';
      }
      return;
    }
    if (errLogin) errLogin.style.display = 'none';
    if (btnSubmitLogin) {
      btnSubmitLogin.disabled = true;
      btnSubmitLogin.textContent = '⏳ 正在登录并连接...';
    }

    try {
      const res = await safeFetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      }, 8000);

      const json = await res.json();
      if (res.ok && (json.code === 200 || json.data?.accessToken)) {
        const payload = json.data || json;
        localStorage.setItem('accessToken', payload.accessToken);
        if (payload.refreshToken) localStorage.setItem('refreshToken', payload.refreshToken);
        if (payload.user) localStorage.setItem('currentUser', JSON.stringify(payload.user));

        updateAuthUI();
        closeModal('authModal');
        showToast(`欢迎回来，${payload.user?.username || '用户'}！`, 'success');

        // 重新拉取用户私有知识库
        await loadTree();
        if (currentPath) {
          await loadFile(currentPath);
        } else {
          await loadFile('INDEX.md');
        }
        if (typeof initShelfEngine === 'function') {
          await initShelfEngine();
        }
      } else {
        if (errLogin) {
          errLogin.textContent = json.message || '登录失败，请核对账号与密码';
          errLogin.style.display = 'block';
        }
      }
    } catch (err) {
      if (errLogin) {
        errLogin.textContent = `网络错误: ${err.message}`;
        errLogin.style.display = 'block';
      }
    } finally {
      if (btnSubmitLogin) {
        btnSubmitLogin.disabled = false;
        btnSubmitLogin.textContent = '立即登录并同步';
      }
    }
  }

  if (formLogin) {
    formLogin.onsubmit = (e) => {
      e.preventDefault();
      handleLogin();
    };
  }
  if (btnSubmitLogin) {
    btnSubmitLogin.onclick = handleLogin;
  }

  // 提交注册
  const btnSubmitReg = document.getElementById('btnSubmitRegister');
  const regUserInput = document.getElementById('authRegUsername');
  const regEmailInput = document.getElementById('authRegEmail');
  const regPwdInput = document.getElementById('authRegPassword');

  async function handleRegister() {
    const username = regUserInput?.value.trim();
    const email = regEmailInput?.value.trim();
    const password = regPwdInput?.value.trim();
    if (!username || !email || !password) {
      if (errReg) {
        errReg.textContent = '请完整填写昵称、邮箱与密码';
        errReg.style.display = 'block';
      }
      return;
    }
    if (password.length < 6) {
      if (errReg) {
        errReg.textContent = '密码长度至少需 6 位';
        errReg.style.display = 'block';
      }
      return;
    }
    if (errReg) errReg.style.display = 'none';
    if (btnSubmitReg) {
      btnSubmitReg.disabled = true;
      btnSubmitReg.textContent = '⏳ 正在创建知识库账号...';
    }

    try {
      const res = await safeFetch(apiUrl('/api/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password })
      }, 8000);

      const json = await res.json();
      if (res.ok && (json.code === 200 || json.code === 201 || json.data?.accessToken)) {
        const payload = json.data || json;
        localStorage.setItem('accessToken', payload.accessToken);
        if (payload.refreshToken) localStorage.setItem('refreshToken', payload.refreshToken);
        if (payload.user) localStorage.setItem('currentUser', JSON.stringify(payload.user));

        updateAuthUI();
        closeModal('authModal');
        showToast(`注册成功！欢迎加入知识库，${payload.user?.username || username}！`, 'success');

        await loadTree();
        await loadFile('INDEX.md');
        if (typeof initShelfEngine === 'function') {
          await initShelfEngine();
        }
      } else {
        if (errReg) {
          errReg.textContent = json.message || '注册失败，该邮箱可能已被占用';
          errReg.style.display = 'block';
        }
      }
    } catch (err) {
      if (errReg) {
        errReg.textContent = `网络错误: ${err.message}`;
        errReg.style.display = 'block';
      }
    } finally {
      if (btnSubmitReg) {
        btnSubmitReg.disabled = false;
        btnSubmitReg.textContent = '注册新账号并登录';
      }
    }
  }

  if (formReg) {
    formReg.onsubmit = (e) => {
      e.preventDefault();
      handleRegister();
    };
  }
  if (btnSubmitReg) {
    btnSubmitReg.onclick = handleRegister;
  }

  // 访客跳过
  const btnGuest = document.getElementById('btnGuestContinue');
  if (btnGuest) {
    btnGuest.onclick = () => {
      closeModal('authModal');
      showToast('已进入访客体验模式，随时可在右上角登录', 'info');
    };
  }

  // 登出
  const btnLogout = document.getElementById('btnLogoutUser');
  if (btnLogout) {
    btnLogout.onclick = () => {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('currentUser');
      updateAuthUI();
      closeModal('authModal');
      showToast('已安全退出，进入访客演示模式', 'info');
      loadTree();
      loadFile('INDEX.md');
    };
  }

  // 切换账号
  const btnSwitch = document.getElementById('btnSwitchAccount');
  if (btnSwitch) {
    btnSwitch.onclick = () => {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('currentUser');
      updateAuthUI();
      if (tabLogin) tabLogin.click();
    };
  }

  // 监听无 Token 时 401 触发的登录要求事件
  window.addEventListener('ai_kb_require_auth', () => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      openAuthModal();
    }
  });

  updateAuthUI();
}

// 14. Auto Update Checker
let updateInfoCached = null;

async function checkForUpdates(manual = false) {
  const statusText = document.getElementById('updateCheckStatusText');
  if (manual && statusText) {
    statusText.textContent = '正在检测最新版本...';
  }

  if (StorageDriver.mode === 'tauri') {
    if (statusText) {
      statusText.textContent = `当前为本地原生桌面版 (v${CURRENT_VERSION}) · 状态良好`;
    }
    if (manual) {
      showToast(`当前本地桌面版 v${CURRENT_VERSION} 已是最新`);
    }
    return;
  }

  try {
    const res = await safeFetch(apiUrl('/api/version'), {}, 5000);
    const data = await res.json();
    updateInfoCached = data;

    const hasNew = compareVersions(data.version, CURRENT_VERSION) > 0;

    if (statusText) {
      statusText.textContent = hasNew 
        ? `发现新版本 v${data.version}！可点击立即升级` 
        : `当前已是最新版本 (v${CURRENT_VERSION}) · 状态良好`;
    }

    if (hasNew || manual) {
      const tag = document.getElementById('updateNewVersionTag');
      if (tag) {
        tag.textContent = `v${data.version} ${hasNew ? '(有新版可更新 🚀)' : '(当前已是最新版)'}`;
      }
      const releaseEl = document.getElementById('updateReleaseDate');
      if (releaseEl) {
        releaseEl.textContent = `发布日期: ${data.releaseDate || '2026-11-20'}`;
      }
      const sizeEl = document.getElementById('updateApkSize');
      if (sizeEl) {
        sizeEl.textContent = `安装包大小: ${data.apkSize || '8.34 MB'}`;
      }

      const changelogList = document.getElementById('updateChangelogList');
      if (changelogList) {
        changelogList.innerHTML = (data.changelog || [])
          .map(item => `<li>${item}</li>`)
          .join('');
      }

      const guideEl = document.getElementById('updatePlatformGuide');
      const isCapacitor = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
      const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      const publicDownloadUrl = (API_BASE || 'https://ai-knowledge-base-drro.onrender.com') + (data.apkDownloadUrl || '/api/download/apk');

      if (guideEl) {
        if (isCapacitor || isMobile) {
          guideEl.innerHTML = `
            📱 <b>手机端升级通道</b>：<br>
            • <b>方式 1 (原生应用)</b>：点击下方 <b>「🚀 下载 APK 升级」</b>，系统将自动调起手机下载器并提示覆盖安装；<br>
            • <b>方式 2</b>：点击 <b>「📋 复制下载直链」</b>，在手机任意浏览器（如 Chrome、小米浏览器）粘贴直接下载；<br>
            • <b>方式 3 (网页/PWA用户)</b>：点击 <b>「🔄 刷新重载」</b> 立即免安装热重载体验全部新功能！<br>
            <div style="margin-top:6px; font-size:11px; color:#60a5fa; word-break:break-all;">直链: <code>${publicDownloadUrl}</code></div>
          `;
        } else {
          guideEl.innerHTML = `💻 <b>电脑端/桌面客户端环境</b>：<br>点击下方“立即更新”将自动清除本地 ServiceWorker 缓存并热重载至最新版本；若为服务端升级亦可从 GitHub 拉取最新提交。`;
        }
      }

      const btnUpdate = document.getElementById('btnPerformUpdate');
      if (btnUpdate) {
        btnUpdate.textContent = (isCapacitor || isMobile) ? '🚀 下载 APK 升级' : (hasNew ? '🚀 立即升级更新' : '🔄 刷新重载客户端');
        btnUpdate.onclick = () => {
          if (isCapacitor || isMobile) {
            triggerMobileDownload(data.apkDownloadUrl || '/api/download/apk');
          } else {
            if ('caches' in window) {
              caches.keys().then(names => Promise.all(names.map(name => caches.delete(name))));
            }
            showToast('正在清理缓存并应用最新版本...');
            setTimeout(() => {
              window.location.reload(true);
            }, 600);
          }
        };
      }

      const btnCopyApk = document.getElementById('btnCopyApkUrl');
      if (btnCopyApk) {
        btnCopyApk.onclick = async () => {
          try {
            await navigator.clipboard.writeText(publicDownloadUrl);
            showToast('APK 下载直链已复制！可在手机任意浏览器粘贴下载');
          } catch (e) {
            prompt('请复制以下 APK 下载链接：', publicDownloadUrl);
          }
        };
      }

      const btnWebReload = document.getElementById('btnWebReloadUpdate');
      if (btnWebReload) {
        btnWebReload.onclick = () => {
          if ('caches' in window) {
            caches.keys().then(names => Promise.all(names.map(name => caches.delete(name))));
          }
          showToast('正在清理缓存并应用最新版本...');
          setTimeout(() => {
            window.location.reload(true);
          }, 500);
        };
      }

      if (hasNew || manual) {
        openModal('updateModal');
      }
    }
  } catch (err) {
    console.warn('Update check failed:', err);
    if (manual) {
      showToast(`检查更新失败: ${err.message}`, 'error');
      if (statusText) statusText.textContent = `检测失败: 网络超时或服务未就绪`;
    }
  }
}

function triggerMobileDownload(rawUrl) {
  let downloadUrl = rawUrl;
  if (!downloadUrl.startsWith('http://') && !downloadUrl.startsWith('https://')) {
    if (API_BASE) {
      downloadUrl = `${API_BASE}${rawUrl}`;
    } else if (window.location.origin && window.location.origin.startsWith('http')) {
      downloadUrl = `${window.location.origin}${rawUrl}`;
    } else {
      downloadUrl = `https://ai-knowledge-base-drro.onrender.com${rawUrl}`;
    }
  }

  showToast('正在调起系统下载器下载 APK...');

  try {
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.setAttribute('download', 'AI_Knowledge_App_v1.3.0.apk');
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 200);
  } catch (e) {}

  try {
    window.open(downloadUrl, '_system');
  } catch (e) {}

  try {
    window.open(downloadUrl, '_blank');
  } catch (e) {}

  setTimeout(() => {
    try {
      window.location.href = downloadUrl;
    } catch (e) {}
  }, 500);
}

function setupUpdateListeners() {
  const badge = document.getElementById('appCurrentVersionBadge');
  if (badge) badge.textContent = `v${CURRENT_VERSION}`;

  const btnManual = document.getElementById('btnManualCheckUpdate');
  if (btnManual) {
    btnManual.onclick = () => checkForUpdates(true);
  }

  const btnSidebar = document.getElementById('btnSidebarCheckUpdate');
  if (btnSidebar) {
    btnSidebar.onclick = () => checkForUpdates(true);
  }
}

// App Entry
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.log('SW reg error:', err);
    });
  });
}

async function initMainApp() {
  initTheme();
  setupEditor();
  setupModals();
  setupAiBridge();
  setupServerConfigModal();
  setupGitHubSyncUI();
  setupAuthModal();
  setupUpdateListeners();
  setupExportCenter();
  setupPromptChips();
  renderRecentTabs();

  // 1. Initialize Storage Engine FIRST so that native providers and paths are ready
  window.StorageDriver = StorageDriver;
  try {
    await StorageDriver.init();
  } catch (e) {
    console.warn('StorageDriver init warning:', e);
  }

  // 2. Initialize 3D Shelf Engine with ready storage driver
  try {
    await initShelfEngine();
  } catch (e) {
    console.warn('initShelfEngine warning:', e);
  }

  const btnToggleTocEl = document.getElementById('btnToggleToc');
  if (btnToggleTocEl) btnToggleTocEl.onclick = toggleToc;
  const btnCloseTocEl = document.getElementById('btnCloseToc');
  if (btnCloseTocEl) btnCloseTocEl.onclick = closeToc;

  try {
    await initStatus();
  } catch (e) {
    console.warn('initStatus warning:', e);
  }

  try {
    await loadTree();
  } catch (e) {
    console.warn('loadTree warning:', e);
  }

  // Check URL query parameters for direct file navigation (Fixes white screen & supports direct links)
  const urlParams = new URLSearchParams(window.location.search);
  const targetFile = urlParams.get('file');

  if (targetFile) {
    await loadFile(targetFile);
    if (window.innerWidth <= 820) {
      setMobileView('preview');
    } else {
      setViewMode('split');
    }
  } else {
    // Default entry: Direct 3D shelf view on desktop, preview on mobile
    await loadFile('INDEX.md');
    if (window.innerWidth <= 820) {
      setMobileView('shelf');
    } else {
      setViewMode('shelf');
    }
  }

  // Silent automatic update check after 2.5s
  setTimeout(() => {
    checkForUpdates(false);
  }, 2500);
}

// Safe bootstrap: if document already loaded, run immediately!
if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', initMainApp);
} else {
  initMainApp();
}



// =========================================================================
// LEON VASARI CURVED VHS ARCHIVE & 3D SHELF ENGINE FOR KNOWLEDGE BASE
// =========================================================================

// Phase 08: Default 3D Shelf Documents for immediate zero-latency visual rendering
const DEFAULT_SHELF_DOCS = [
  {
    id: 0,
    path: 'INDEX.md',
    year: 2026,
    title: 'INDEX',
    jpTitle: '知識',
    romaji: 'archive root index',
    category: 'ROOT',
    ext: '.md',
    size: '2.1 KB',
    palette: ["#1F3FB0", "#E67E22", "#FDFEFE"],
    accent: "#E67E22",
    synopsis: '知识库全局总索引文档。支持双栏实时编辑、全文毫秒级检索、离线存储与 AI 对话。',
    note: '档案编号 KB-2026-001。已通过安全哈希校验与本地离线缓存支持。'
  },
  {
    id: 1,
    path: 'AGENTS.md',
    year: 2026,
    title: 'AGENTS',
    jpTitle: '智能',
    romaji: 'ai agent prompt spec',
    category: 'PROMPTS',
    ext: '.md',
    size: '3.2 KB',
    palette: ["#781D1D", "#F39C12", "#F5EEF8"],
    accent: "#F39C12",
    synopsis: 'AI 协同智能体指令规范与角色定义。针对不同场景预设高精度系统 Prompt。',
    note: '档案编号 KB-2026-002。已通过安全哈希校验与本地离线缓存支持。'
  },
  {
    id: 2,
    path: '01_Notes_and_Docs/QUICKSTART.md',
    year: 2026,
    title: 'QUICKSTART',
    jpTitle: '規範',
    romaji: 'quick start guide',
    category: 'GUIDE',
    ext: '.md',
    size: '1.8 KB',
    palette: ["#14432A", "#2ECC71", "#E8F8F5"],
    accent: "#2ECC71",
    synopsis: '从零到一极速上手指南。涵盖本地快捷键、多端同步与双 Token 鉴权流程。',
    note: '档案编号 KB-2026-003。已通过安全哈希校验与本地离线缓存支持。'
  },
  {
    id: 3,
    path: '02_Code_and_Snippets/ARCHITECTURE.md',
    year: 2026,
    title: 'ARCHITECTURE',
    jpTitle: '基盤',
    romaji: 'system architecture',
    category: 'DESIGN',
    ext: '.md',
    size: '4.5 KB',
    palette: ["#1B2631", "#16A085", "#EAECEE"],
    accent: "#16A085",
    synopsis: '分层整洁系统架构设计白皮书。展示前端 UI、业务中间件与数据驱动关系。',
    note: '档案编号 KB-2026-004。已通过安全哈希校验与本地离线缓存支持。'
  },
  {
    id: 4,
    path: '01_Notes_and_Docs/SECURITY.md',
    year: 2026,
    title: 'SECURITY',
    jpTitle: '防衛',
    romaji: 'jwt auth guard',
    category: 'SECURITY',
    ext: '.md',
    size: '2.9 KB',
    palette: ["#3B2144", "#E74C3C", "#FADBD8"],
    accent: "#E74C3C",
    synopsis: '高安全防护机制与端到端访问控制。双令牌自动无感续期与防越权隔离。',
    note: '档案编号 KB-2026-005。已通过安全哈希校验与本地离线缓存支持。'
  },
  {
    id: 5,
    path: '02_Code_and_Snippets/API_SPEC.md',
    year: 2026,
    title: 'API SPEC',
    jpTitle: '論理',
    romaji: 'restful api spec',
    category: 'API',
    ext: '.md',
    size: '5.1 KB',
    palette: ["#4C110B", "#B03A2E", "#F9EBEA"],
    accent: "#B03A2E",
    synopsis: '前后端契约规范与 SSE 流式响应协议。包含完整的接口出入参定义。',
    note: '档案编号 KB-2026-006。已通过安全哈希校验与本地离线缓存支持。'
  },
  {
    id: 6,
    path: '01_Notes_and_Docs/DEPLOYMENT.md',
    year: 2026,
    title: 'DEPLOYMENT',
    jpTitle: '展開',
    romaji: 'docker render deploy',
    category: 'CLOUD',
    ext: '.md',
    size: '3.6 KB',
    palette: ["#5D4037", "#C59B27", "#F7F9F9"],
    accent: "#C59B27",
    synopsis: '多阶段 Docker 构建打包与 Render 云端生产环境部署指南。',
    note: '档案编号 KB-2026-007。已通过安全哈希校验与本地离线缓存支持。'
  },
  {
    id: 7,
    path: '03_Design_and_Mockups/DESIGN_SYSTEM.md',
    year: 2026,
    title: 'DESIGN SYSTEM',
    jpTitle: '美学',
    romaji: 'leon vasari style',
    category: 'UI',
    ext: '.md',
    size: '3.4 KB',
    palette: ["#1A365D", "#3182CE", "#EBF8FF"],
    accent: "#3182CE",
    synopsis: 'Leon Vasari 3D 弧形陈列架美学系统与悬浮控制坞响应式排版指南。',
    note: '档案编号 KB-2026-008。已通过安全哈希校验与本地离线缓存支持。'
  }
];

// Phase 08: Unified 3D Shelf Documents State (asynchronously populated via KnowledgeApi)
let shelfDocs = [...DEFAULT_SHELF_DOCS];

let shelfTargetPos = 0;
let shelfCurrentPos = 0;
let shelfCurrentIndex = 0;
let shelfLastSnapIndex = -1;
let shelfTapeElements = [];
let isShelfDragging = false;
let shelfDragStartX = 0;
let shelfDragStartPos = 0;
let isDetailSheetOpen = false;
let isShelfSoundEnabled = true;
let shelfRafId = null;
let shelfAudioCtx = null;

// Helper to flatten tree
function flattenTreeData(nodes, result = []) {
  if (!nodes || !Array.isArray(nodes)) return result;
  for (const node of nodes) {
    if (node.type === 'file') {
      result.push(node);
    }
    if (node.children) {
      flattenTreeData(node.children, result);
    }
  }
  return result;
}

function refreshShelfWithTree() {
  const files = flattenTreeData(treeData);
  if (!files || files.length === 0) return;

  const palettes = [
    ["#1F3FB0", "#E67E22", "#FDFEFE"],
    ["#781D1D", "#F39C12", "#F5EEF8"],
    ["#14432A", "#2ECC71", "#E8F8F5"],
    ["#1B2631", "#16A085", "#EAECEE"],
    ["#3B2144", "#E74C3C", "#FADBD8"],
    ["#4C110B", "#B03A2E", "#F9EBEA"],
    ["#5D4037", "#C59B27", "#F7F9F9"]
  ];

  const kanjiList = ["知識", "総覧", "筆記", "規範", "指示", "電算", "文献", "日誌", "基盤", "論理"];

  const converted = files.map((f, idx) => {
    const p = palettes[idx % palettes.length];
    const kanji = kanjiList[idx % kanjiList.length];
    const nameClean = f.name.replace(/\.[^/.]+$/, '');
    const folder = f.path.includes('/') ? f.path.split('/')[0] : 'ROOT';

    return {
      id: idx,
      path: f.path,
      year: 2026 - (idx % 35),
      title: nameClean.replace(/_/g, ' '),
      jpTitle: kanji,
      romaji: folder.toLowerCase().replace(/_/g, ' '),
      category: folder.toUpperCase(),
      ext: f.ext || ('.' + f.name.split('.').pop()),
      size: `${Math.max(1, Math.round(f.size / 1024) || 2)} KB`,
      palette: p,
      accent: p[1],
      synopsis: `AI 通用知识库归档文档：位于 ${f.path}。支持离线极速读取、双栏实时编辑、全文搜索及一键打包发给 AI。`,
      note: `档案编号 KB-2026-${String(idx + 1).padStart(3, '0')}。已通过安全哈希校验与本地离线缓存支持。`
    };
  });

  // If fewer than 20 files, pad with items from shelfDocs to preserve full 3D curved bowl depth
  if (converted.length < 20 && shelfDocs && shelfDocs.length > 0) {
    const padCount = 23 - converted.length;
    for (let i = 0; i < padCount; i++) {
      const sample = shelfDocs[i % shelfDocs.length];
      converted.push({
        ...sample,
        id: converted.length
      });
    }
  }

  shelfDocs = converted;
  buildShelfTapes();
  buildTimelineRuler();
}

// SVG Cover Artwork Generator - Structured Visual Card
function generateCoverSVG(doc) {
  const p = doc.palette || ["#1F3FB0", "#E67E22", "#FDFEFE"];
  const rawFileName = doc.path ? doc.path.split('/').pop() : (doc.title || 'ARCHIVE');
  const displayTitle = rawFileName.replace(/\.[^/.]+$/, '').toUpperCase().slice(0, 18);
  const displayJp = doc.jpTitle || '知識';
  const folder = doc.path && doc.path.includes('/') ? doc.path.split('/')[0].toUpperCase() : 'ROOT';
  const serial = String((doc.id || 0) + 1).padStart(2, '0');
  const ext = (doc.ext || '.md').replace('.', '').toUpperCase();

  // 2 structured lines of text preview
  const synopsisClean = (doc.synopsis || '知识库本地档案，秒级响应，离线就绪。').replace(/[#*`]/g, '');
  const previewLine1 = synopsisClean.slice(0, 22);
  const previewLine2 = synopsisClean.slice(22, 46) || `${doc.path || 'INDEX.MD'} 实时同步完成`;

  return `
    <svg viewBox="0 0 240 380" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <!-- Background base -->
      <rect width="240" height="380" fill="${p[0]}" rx="3" />
      
      <!-- Top Serial & Classification Header -->
      <rect x="0" y="0" width="240" height="32" fill="rgba(10,12,16,0.72)" />
      <rect x="12" y="7" width="56" height="18" fill="rgba(255,255,255,0.12)" rx="3" />
      <text x="40" y="20" font-family="'Inter Tight', sans-serif" font-size="9.5" font-weight="700" fill="#60A5FA" text-anchor="middle" letter-spacing="0.5">DOC #${serial}</text>
      
      <rect x="180" y="7" width="48" height="18" fill="rgba(255,255,255,0.08)" rx="3" />
      <text x="204" y="20" font-family="'Inter Tight', sans-serif" font-size="9" font-weight="700" fill="#EAEAEA" text-anchor="middle" letter-spacing="0.5">${ext}</text>
      <line x1="0" y1="32" x2="240" y2="32" stroke="rgba(255,255,255,0.14)" stroke-width="1" />

      <!-- Hero Visual Zone (File picture/symbol + Kanji graphic) -->
      <circle cx="120" cy="130" r="58" fill="${p[1]}" opacity="0.9" />
      <path d="M0,195 Q120,155 240,195 L240,380 L0,380 Z" fill="${p[2]}" opacity="0.14" />
      <text x="120" y="148" font-family="'Noto Sans JP', sans-serif" font-weight="800" font-size="44" fill="#FFFFFF" text-anchor="middle" letter-spacing="2">${displayJp}</text>
      
      <!-- Structured File Text Preview Card Zone -->
      <rect x="10" y="215" width="220" height="152" fill="#121316" rx="5" />
      <rect x="10" y="215" width="220" height="3.5" fill="${p[1]}" />
      
      <!-- File Title (Clean & single line) -->
      <text x="20" y="240" font-family="'Inter Tight', sans-serif" font-size="13" font-weight="700" fill="#FFFFFF" letter-spacing="0.3">${displayTitle}</text>
      <text x="20" y="255" font-family="'Inter Tight', sans-serif" font-size="8.5" font-weight="600" fill="rgba(255,255,255,0.45)" letter-spacing="0.5">${folder}</text>
      <line x1="20" y1="264" x2="220" y2="264" stroke="rgba(255,255,255,0.1)" stroke-width="1" />

      <!-- Text excerpt preview (2 structured lines) -->
      <text x="20" y="284" font-family="'Newsreader', Georgia, serif" font-size="10.5" fill="rgba(255,255,255,0.85)">${previewLine1}</text>
      <text x="20" y="302" font-family="'Newsreader', Georgia, serif" font-size="10" fill="rgba(255,255,255,0.55)">${previewLine2}</text>

      <!-- Footer specs pill -->
      <rect x="20" y="328" width="80" height="20" fill="rgba(255,255,255,0.08)" rx="3" />
      <text x="60" y="342" font-family="'Inter Tight', sans-serif" font-size="8.5" font-weight="600" fill="${p[1]}" text-anchor="middle">${doc.size || 'READY'}</text>

      <rect x="146" y="328" width="74" height="20" fill="#ECE8E0" rx="3" />
      <text x="183" y="342" font-family="'Inter Tight', sans-serif" font-size="8" font-weight="700" fill="#141414" text-anchor="middle">OFFLINE // SP</text>
    </svg>
  `;
}

// Web Audio Mechanical Sound Synthesizer
function getShelfAudioCtx() {
  if (!shelfAudioCtx) {
    shelfAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (shelfAudioCtx.state === 'suspended') {
    shelfAudioCtx.resume();
  }
  return shelfAudioCtx;
}

function playTapeClick() {
  if (!isShelfSoundEnabled) return;
  try {
    const ctx = getShelfAudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.045);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(840, now + 0.008);
    osc2.frequency.exponentialRampToValueAtTime(120, now + 0.038);
    gain2.gain.setValueAtTime(0.10, now + 0.008);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.008);
    osc2.stop(now + 0.04);
  } catch (e) {}
}

function playInspectLatchSound() {
  if (!isShelfSoundEnabled) return;
  try {
    const ctx = getShelfAudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.09);
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch (e) {}
}

// Build 3D Tapes in Shelf Stage
function buildShelfTapes() {
  const stage = document.getElementById('shelfStage');
  if (!stage) return;
  stage.innerHTML = '';
  shelfTapeElements = [];

  shelfDocs.forEach((doc, i) => {
    const tape = document.createElement('div');
    tape.className = 'vhs-tape';
    tape.dataset.index = i;

    tape.innerHTML = `
      <div class="vhs-floor-shadow"></div>
      <div class="vhs-front">
        <div class="paper-crease-overlay"></div>
        <div class="vhs-vintage-sticker">${doc.ext ? doc.ext.toUpperCase() : 'MD'}</div>
        ${generateCoverSVG(doc)}
        <div class="active-cover-badge">点击展开档案阅读 ▾</div>
      </div>
      <div class="vhs-spine">
        <div class="paper-crease-overlay"></div>
        <div class="vhs-spine-text">${(doc.title || 'ARCHIVE').toUpperCase()}</div>
        <div class="vhs-spine-kanji">${doc.jpTitle || '知識'}</div>
        <div class="vhs-spine-logo">KB // ${doc.year || 2026}</div>
      </div>
      <div class="vhs-top-cap"></div>
    `;

    tape.addEventListener('click', () => {
      const curNearest = Math.round(shelfTargetPos);
      if (curNearest === i) {
        openDetailSheet(i);
      } else {
        goToShelfIndex(i);
      }
    });

    stage.appendChild(tape);
    shelfTapeElements.push(tape);
  });
}

// Build Bottom Timeline Ruler
function buildTimelineRuler() {
  const ticksContainer = document.getElementById('shelfTimelineTicks');
  const ruler = document.getElementById('shelfTimelineRuler');
  if (!ticksContainer || !ruler) return;

  ticksContainer.innerHTML = '';
  // Remove existing pips
  ruler.querySelectorAll('.timeline-tape-pip').forEach(p => p.remove());

  const count = shelfDocs.length;
  const tickStep = Math.max(1, Math.round(count / 6));

  for (let i = 0; i < count; i += tickStep) {
    const unit = document.createElement('div');
    unit.className = 'timeline-tick-unit';
    unit.innerHTML = `
      <div class="tick-mark major"></div>
      <div class="tick-label" data-idx="${i}">#${String(i + 1).padStart(2, '0')}</div>
    `;
    ticksContainer.appendChild(unit);
  }

  // Add tape pips
  shelfDocs.forEach((doc, i) => {
    const pip = document.createElement('div');
    pip.className = 'timeline-tape-pip';
    pip.id = `shelf-pip-${i}`;
    const ratio = count > 1 ? i / (count - 1) : 0;
    pip.style.left = `${ratio * 100}%`;
    ruler.appendChild(pip);
  });

  ruler.onclick = (e) => {
    const rect = ruler.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetIdx = Math.round(ratio * (shelfDocs.length - 1));
    goToShelfIndex(targetIdx);
  };
}

// 3D Shelf Math & Transformation
function updateShelfTapeTransform(tape, index, pos) {
  const u = index - pos;
  const absU = Math.abs(u);

  const H = Math.min(window.innerHeight * 0.47, window.innerWidth * 0.33);
  const coverW = H * 0.58;
  const spineW = H * 0.125;

  let tx = 0, ty = 0, tz = 0, ry = 0, scale = 1, brightness = 1;
  let zIndex = 100 - Math.round(absU * 4);
  const badge = tape.querySelector('.active-cover-badge');

  if (absU < 0.55) {
    // Active Center Tape
    const t = absU / 0.55;
    const sign = u < 0 ? -1 : 1;
    tx = u * (coverW * 0.55 + 24);
    tz = 100 - (absU * 160);
    ry = sign * (t * 78);
    ty = absU * 8;
    scale = 1.0 - (absU * 0.06);
    brightness = 1.0;
    zIndex = 120;
    if (badge) badge.style.display = absU < 0.18 ? 'block' : 'none';
  } else {
    // Curved Shelf Spines (Receding shallow bowl)
    const sign = u < 0 ? -1 : 1;
    const k = absU - 0.55;
    const baseX = sign * (coverW * 0.48 + 18);
    const stepX = sign * (k * (spineW * 0.94) - (k * k * 0.35));
    tx = baseX + stepX;
    tz = -40 - (k * 36) - (Math.pow(k, 1.35) * 16);
    ty = Math.pow(k * 0.28, 2) * 18;
    ry = sign > 0 ? (-76 + Math.min(18, k * 1.6)) : (76 - Math.min(18, k * 1.6));
    scale = Math.max(0.66, 1.0 - (absU * 0.026));
    brightness = Math.max(0.42, 1.0 - (absU * 0.046));
    if (badge) badge.style.display = 'none';
  }

  tape.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, ${tz.toFixed(2)}px) rotateY(${ry.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
  tape.style.filter = `brightness(${brightness.toFixed(2)})`;
  tape.style.zIndex = zIndex;
}

function updateShelfTimeline(pos) {
  const dot = document.getElementById('shelfTimelineDot');
  const tag = document.getElementById('shelfTimelineYearTag');
  const ruler = document.getElementById('shelfTimelineRuler');
  if (!dot || !ruler || shelfDocs.length <= 1) return;

  const count = shelfDocs.length;
  const ratio = Math.max(0, Math.min(1, pos / (count - 1)));
  const rulerW = ruler.clientWidth;
  dot.style.transform = `translate(${ratio * rulerW}px, 0)`;

  const curIdx = Math.max(0, Math.min(count - 1, Math.round(pos)));
  if (tag) tag.textContent = `DOC ${String(curIdx + 1).padStart(2, '0')}`;

  shelfDocs.forEach((_, i) => {
    const pip = document.getElementById(`shelf-pip-${i}`);
    if (pip) {
      pip.classList.toggle('active', Math.abs(pos - i) < 0.4);
    }
  });
}

function updateShelfCaption(doc) {
  const titleEl = document.getElementById('shelfCapTitle');
  const subEl = document.getElementById('shelfCapSubtitle');
  const metaEl = document.getElementById('shelfCapMeta');
  if (!titleEl || !subEl || !metaEl) return;

  const wipeOut = [
    { clipPath: 'inset(0 0 0% 0)' },
    { clipPath: 'inset(0 0 100% 0)' }
  ];
  const wipeIn = [
    { clipPath: 'inset(100% 0 0% 0)' },
    { clipPath: 'inset(0 0 0% 0)' }
  ];
  const tOut = { duration: 150, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'forwards' };
  const tIn = { duration: 250, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'forwards' };

  const a = titleEl.animate(wipeOut, tOut);
  subEl.animate(wipeOut, tOut);
  metaEl.animate(wipeOut, tOut);

  a.onfinish = () => {
    // 标题精简：图片下方的主文字改为文件名称，单行截断
    const rawFileName = doc.path ? doc.path.split('/').pop() : (doc.title || 'INDEX.MD');
    titleEl.textContent = rawFileName;
    titleEl.title = rawFileName;

    // 简介排版：文件名称下方增加一行文件夹/文件内容简介，低饱和辅助色，单行或两行轻量补充
    const folder = doc.path && doc.path.includes('/') ? doc.path.split('/')[0] : 'ROOT';
    const cleanDesc = (doc.synopsis || '知识库归档文档，支持离线检索与双栏编辑。').replace(/[#*`]/g, '');
    subEl.textContent = `${folder} • ${cleanDesc}`;
    subEl.title = `${folder} • ${cleanDesc}`;

    const serial = String((doc.id || 0) + 1).padStart(2, '0');
    metaEl.textContent = `DOC #${serial} — ${doc.category || 'DOCUMENT'} // ${doc.size || 'READY'}`;

    titleEl.animate(wipeIn, tIn);
    subEl.animate(wipeIn, tIn);
    metaEl.animate(wipeIn, tIn);
  };
}

function goToShelfIndex(idx) {
  shelfTargetPos = Math.max(0, Math.min(shelfDocs.length - 1, idx));
}

// Single requestAnimationFrame Loop
function shelfRenderLoop() {
  const diff = shelfTargetPos - shelfCurrentPos;
  if (Math.abs(diff) > 0.0005) {
    shelfCurrentPos += diff * 0.125;
  } else {
    shelfCurrentPos = shelfTargetPos;
  }

  shelfTapeElements.forEach((tape, i) => {
    updateShelfTapeTransform(tape, i, shelfCurrentPos);
  });

  updateShelfTimeline(shelfCurrentPos);

  const nearestIdx = Math.round(shelfCurrentPos);
  if (nearestIdx !== shelfLastSnapIndex && Math.abs(shelfCurrentPos - nearestIdx) < 0.08) {
    shelfLastSnapIndex = nearestIdx;
    shelfCurrentIndex = nearestIdx;
    playTapeClick();
    if (shelfDocs[shelfCurrentIndex]) {
      updateShelfCaption(shelfDocs[shelfCurrentIndex]);
    }
  }

  shelfRafId = requestAnimationFrame(shelfRenderLoop);
}

function activateShelfLoop() {
  if (!shelfRafId) {
    shelfRafId = requestAnimationFrame(shelfRenderLoop);
  }
}

// Full-Screen Detail Sheet WAAPI Expansion
function openDetailSheet(docIndex) {
  if (isDetailSheetOpen) return;
  isDetailSheetOpen = true;
  playInspectLatchSound();

  const doc = shelfDocs[docIndex];
  const tape = shelfTapeElements[docIndex];
  const sheet = document.getElementById('detailSheet');
  const posterEl = document.getElementById('detailPosterArt');
  if (!sheet || !tape) return;

  const frontEl = tape.querySelector('.vhs-front');
  const rect = frontEl.getBoundingClientRect();

  // Populate data
  const catEl = document.getElementById('detailCatNum');
  if (catEl) catEl.textContent = `KB-${String(docIndex + 1).padStart(3, '0')}`;
  const titleEl = document.getElementById('detailTitle');
  if (titleEl) titleEl.textContent = (doc.title || 'DOCUMENT').toUpperCase();
  const kanjiEl = document.getElementById('detailKanji');
  if (kanjiEl) kanjiEl.textContent = `${doc.jpTitle || '知識'} (${doc.romaji || 'archive'}) • ${doc.category || 'Knowledge Base'}`;
  const folderEl = document.getElementById('detailFolder');
  if (folderEl) folderEl.textContent = doc.category || 'ROOT';
  const sizeEl = document.getElementById('detailSize');
  if (sizeEl) sizeEl.textContent = `${doc.size || '1.5 KB'} / ${doc.ext || '.md'}`;
  const dateEl = document.getElementById('detailDate');
  if (dateEl) dateEl.textContent = `${doc.year || 2026}-11-20`;
  const synEl = document.getElementById('detailSynopsis');
  if (synEl) synEl.textContent = doc.synopsis;
  const noteEl = document.getElementById('detailCuratorNote');
  if (noteEl) {
    noteEl.innerHTML = `
      "${doc.note}"
      <div class="curator-sign">— Leon Vasari × AI 知识库守护引擎</div>
    `;
  }

  if (posterEl) {
    posterEl.innerHTML = generateCoverSVG(doc);
  }

  sheet.style.display = 'block';

  // WAAPI clip-path expansion out of active tape rect
  const initClip = `polygon(${rect.left}px ${rect.top}px, ${rect.right}px ${rect.top}px, ${rect.right}px ${rect.bottom}px, ${rect.left}px ${rect.bottom}px)`;
  const finalClip = `polygon(0px 0px, 100vw 0px, 100vw 100vh, 0px 100vh)`;

  sheet.animate([
    { clipPath: initClip },
    { clipPath: finalClip }
  ], {
    duration: 620,
    easing: 'cubic-bezier(.2, .8, .2, 1)',
    fill: 'forwards'
  });

  // SVG turbulence displacement & radial bleed
  if (posterEl) {
    posterEl.animate([
      { clipPath: 'circle(0% at 50% 50%)', filter: 'url(#ink-bleed) contrast(200%)' },
      { clipPath: 'circle(125% at 50% 50%)', filter: 'url(#ink-bleed) contrast(100%)' }
    ], {
      duration: 850,
      delay: 150,
      easing: 'cubic-bezier(.16, 1, .3, 1)',
      fill: 'forwards'
    });
  }

  // Wire action buttons
  const btnOpen = document.getElementById('btnOpenInEditor');
  if (btnOpen) {
    btnOpen.onclick = () => {
      closeDetailSheet(true);
      if (doc.path) {
        loadFile(doc.path);
        setViewMode(window.innerWidth <= 820 ? 'preview' : 'split');
      }
    };
  }

  const btnAi = document.getElementById('btnTriggerAiFromSheet');
  if (btnAi) {
    btnAi.onclick = () => {
      closeDetailSheet(true);
      if (doc.path) {
        loadFile(doc.path).then(() => {
          openAiBridgeModal();
        });
      }
    };
  }

  const btnDeleteFromSheet = document.getElementById('btnDeleteFromSheet');
  if (btnDeleteFromSheet) {
    btnDeleteFromSheet.onclick = async () => {
      if (confirm(`确定要彻底删除该文档 (${doc.path}) 吗？此操作不可恢复。`)) {
        closeDetailSheet(true);
        await deleteDoc(doc.path);
      }
    };
  }
}

function closeDetailSheet(instant = false) {
  if (!isDetailSheetOpen) return;
  playTapeClick();
  const sheet = document.getElementById('detailSheet');
  if (!sheet) {
    isDetailSheetOpen = false;
    return;
  }
  if (instant) {
    sheet.style.display = 'none';
    isDetailSheetOpen = false;
    return;
  }
  const tape = shelfTapeElements[shelfCurrentIndex];
  if (!tape) {
    sheet.style.display = 'none';
    isDetailSheetOpen = false;
    return;
  }

  const frontEl = tape.querySelector('.vhs-front');
  if (!frontEl) {
    sheet.style.display = 'none';
    isDetailSheetOpen = false;
    return;
  }
  const rect = frontEl.getBoundingClientRect();
  const startClip = `polygon(0px 0px, 100vw 0px, 100vw 100vh, 0px 100vh)`;
  const endClip = `polygon(${rect.left}px ${rect.top}px, ${rect.right}px ${rect.top}px, ${rect.right}px ${rect.bottom}px, ${rect.left}px ${rect.bottom}px)`;

  const anim = sheet.animate([
    { clipPath: startClip },
    { clipPath: endClip }
  ], {
    duration: 350,
    easing: 'cubic-bezier(.2, .8, .2, 1)',
    fill: 'forwards'
  });

  anim.onfinish = () => {
    sheet.style.display = 'none';
    isDetailSheetOpen = false;
  };
}

// Initialize Shelf Engine & Controls
async function initShelfEngine() {
  const btnShelf = document.getElementById('btnViewShelf');
  if (btnShelf) {
    btnShelf.onclick = () => setViewMode('shelf');
  }

  const mNavShelf = document.getElementById('mNavShelf');
  if (mNavShelf) {
    mNavShelf.onclick = () => setMobileView('shelf');
  }

  const btnSound = document.getElementById('btnToggleSound');
  if (btnSound) {
    btnSound.onclick = () => {
      isShelfSoundEnabled = !isShelfSoundEnabled;
      const icon = document.getElementById('soundIcon');
      if (icon) icon.textContent = isShelfSoundEnabled ? '🔊' : '🔇';
      showToast(isShelfSoundEnabled ? '机械磁带音效已开启' : '音效已静音', 'info');
      if (isShelfSoundEnabled) playTapeClick();
    };
  }

  const prevBtn = document.getElementById('shelfPrevBtn');
  if (prevBtn) {
    prevBtn.onclick = () => goToShelfIndex(Math.round(shelfTargetPos) - 1);
  }

  const nextBtn = document.getElementById('shelfNextBtn');
  if (nextBtn) {
    nextBtn.onclick = () => goToShelfIndex(Math.round(shelfTargetPos) + 1);
  }

  const closeBtn = document.getElementById('closeDetailBtn');
  if (closeBtn) {
    closeBtn.onclick = closeDetailSheet;
  }

  // 1. Enter Workspace from Shelf Pill Button
  const btnEnterPill = document.getElementById('btnEnterWorkspacePill');
  if (btnEnterPill) {
    btnEnterPill.onclick = () => {
      const activeDoc = (shelfDocs && shelfDocs[shelfCurrentIndex]) || { path: 'INDEX.md' };
      const target = activeDoc.path || 'INDEX.md';
      loadFile(target);
      setViewMode(window.innerWidth <= 820 ? 'preview' : 'split');
    };
  }

  // 2. Click on Title or Subtitle in Shelf
  const capTitle = document.getElementById('shelfCapTitle');
  if (capTitle) {
    capTitle.style.cursor = 'pointer';
    capTitle.title = '点击直接进入双栏工作台阅读与编辑';
    capTitle.onclick = () => {
      const activeDoc = (shelfDocs && shelfDocs[shelfCurrentIndex]) || { path: 'INDEX.md' };
      const target = activeDoc.path || 'INDEX.md';
      loadFile(target);
      setViewMode(window.innerWidth <= 820 ? 'preview' : 'split');
    };
  }

  const capSub = document.getElementById('shelfCapSubtitle');
  if (capSub) {
    capSub.style.cursor = 'pointer';
    capSub.title = '点击直接进入双栏工作台';
    capSub.onclick = () => {
      const activeDoc = (shelfDocs && shelfDocs[shelfCurrentIndex]) || { path: 'INDEX.md' };
      const target = activeDoc.path || 'INDEX.md';
      loadFile(target);
      setViewMode(window.innerWidth <= 820 ? 'preview' : 'split');
    };
  }

  // 3. Click on Topbar Breadcrumb
  const breadcrumb = document.getElementById('breadcrumbArea');
  if (breadcrumb) {
    breadcrumb.style.cursor = 'pointer';
    breadcrumb.title = '点击展开工作台或切换文档';
    breadcrumb.onclick = () => {
      loadFile(currentPath || 'INDEX.md');
      setViewMode(window.innerWidth <= 820 ? 'preview' : 'split');
    };
  }

  // 4. Click on Timeline Ruler
  const ruler = document.getElementById('shelfTimelineRuler');
  if (ruler) {
    ruler.style.cursor = 'pointer';
    ruler.onclick = (e) => {
      const rect = ruler.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const count = (shelfDocs && shelfDocs.length) || 1;
      const targetIdx = Math.round(ratio * (count - 1));
      goToShelfIndex(targetIdx);
    };
  }

  // Mouse & Touch Drag Controls
  const viewport = document.getElementById('shelfViewport');
  if (viewport) {
    viewport.addEventListener('dblclick', () => {
      const activeDoc = (shelfDocs && shelfDocs[shelfCurrentIndex]) || { path: 'INDEX.md' };
      const target = activeDoc.path || 'INDEX.md';
      loadFile(target);
      setViewMode(window.innerWidth <= 820 ? 'preview' : 'split');
    });

    viewport.addEventListener('mousedown', (e) => {
      if (isDetailSheetOpen) return;
      isShelfDragging = true;
      shelfDragStartX = e.clientX;
      shelfDragStartPos = shelfTargetPos;
    });

    window.addEventListener('mousemove', (e) => {
      if (!isShelfDragging || isDetailSheetOpen) return;
      const dx = e.clientX - shelfDragStartX;
      const H = Math.min(window.innerHeight * 0.47, window.innerWidth * 0.33);
      const sens = 1.0 / (H * 0.55);
      shelfTargetPos = Math.max(0, Math.min(shelfDocs.length - 1, shelfDragStartPos - dx * sens));
    });

    window.addEventListener('mouseup', () => {
      if (isShelfDragging) {
        isShelfDragging = false;
        shelfTargetPos = Math.round(shelfTargetPos);
      }
    });

    // Touch
    viewport.addEventListener('touchstart', (e) => {
      if (isDetailSheetOpen || e.touches.length === 0) return;
      isShelfDragging = true;
      shelfDragStartX = e.touches[0].clientX;
      shelfDragStartPos = shelfTargetPos;
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      if (!isShelfDragging || isDetailSheetOpen || e.touches.length === 0) return;
      const dx = e.touches[0].clientX - shelfDragStartX;
      const H = Math.min(window.innerHeight * 0.47, window.innerWidth * 0.33);
      const sens = 1.0 / (H * 0.55);
      shelfTargetPos = Math.max(0, Math.min(shelfDocs.length - 1, shelfDragStartPos - dx * sens));
    }, { passive: true });

    window.addEventListener('touchend', () => {
      if (isShelfDragging) {
        isShelfDragging = false;
        shelfTargetPos = Math.round(shelfTargetPos);
      }
    });

    viewport.addEventListener('wheel', (e) => {
      if (isDetailSheetOpen) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      shelfTargetPos = Math.max(0, Math.min(shelfDocs.length - 1, shelfTargetPos + (delta > 0 ? 1 : -1)));
      e.preventDefault();
    }, { passive: false });
  }

  // Global Keyboard shortcuts & Navigation
  window.addEventListener('keydown', (e) => {
    // 1. Instant Global Search: Ctrl+K / Cmd+K
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const searchPanel = document.getElementById('dockSearchPanel');
      const searchInput = document.getElementById('dockSearchInput');
      const smartDock = document.getElementById('smartDockWrapper');
      if (searchPanel) {
        const isShown = searchPanel.style.display !== 'none' && searchPanel.style.display !== '';
        if (isShown) {
          searchPanel.style.display = 'none';
        } else {
          searchPanel.style.display = 'flex';
          searchPanel.style.animation = 'none';
          void searchPanel.offsetHeight;
          searchPanel.style.animation = '';
          if (smartDock && smartDock.classList.contains('dock-mode-left')) {
            smartDock.classList.add('dock-revealed', 'panel-open');
          }
          if (searchInput) {
            setTimeout(() => {
              searchInput.focus();
              searchInput.select();
            }, 60);
          }
        }
      }
      return;
    }

    // 2. Global Save: Ctrl+S / Cmd+S
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (typeof saveCurrentFile === 'function') {
        saveCurrentFile();
      } else if (typeof saveFile === 'function') {
        saveFile();
      }
      return;
    }

    // 3. Escape: Close modals, detail sheet, or dock panels
    if (e.key === 'Escape') {
      if (isDetailSheetOpen) {
        closeDetailSheet();
        return;
      }
      const openModalEl = document.querySelector('.modal-overlay.open');
      if (openModalEl) {
        if (typeof closeModal === 'function') {
          closeModal(openModalEl.id);
        } else {
          openModalEl.classList.remove('open');
        }
        return;
      }
      const searchPanel = document.getElementById('dockSearchPanel');
      if (searchPanel && searchPanel.style.display !== 'none') {
        searchPanel.style.display = 'none';
        return;
      }
      const treePanel = document.getElementById('dockTreePanel');
      if (treePanel && treePanel.style.display !== 'none') {
        treePanel.style.display = 'none';
        return;
      }
      const tocDrawer = document.getElementById('tocDrawer');
      if (tocDrawer && tocDrawer.classList.contains('open')) {
        tocDrawer.classList.remove('open');
        return;
      }
    }

    // 4. 3D Shelf Arrow & Enter navigation
    if (currentViewMode === 'shelf' && !isDetailSheetOpen) {
      if (e.key === 'ArrowLeft') {
        goToShelfIndex(Math.round(shelfTargetPos) - 1);
      } else if (e.key === 'ArrowRight') {
        goToShelfIndex(Math.round(shelfTargetPos) + 1);
      } else if (e.key === 'Enter') {
        openDetailSheet(shelfCurrentIndex);
      }
    }
  });

  // Phase 08: Unified KnowledgeApi asynchronous shelf fetch
  try {
    const shelfRes = await KnowledgeApi.getShelfDocuments();
    if (shelfRes && shelfRes.code === 200 && Array.isArray(shelfRes.data) && shelfRes.data.length > 0) {
      shelfDocs = shelfRes.data;
    }
  } catch (e) {
    console.warn('Failed to load shelf items via KnowledgeApi:', e);
  }

  // Initial build
  buildShelfTapes();
  buildTimelineRuler();
  if (shelfDocs[0]) {
    updateShelfCaption(shelfDocs[0]);
  }
  activateShelfLoop();
}



// ============================================
// SMART ADAPTIVE MAGNIFYING DOCK (Bottom Dock ↔ Auto-Hide Left Bar)
// ============================================
(function initDesktopDock() {
  const smartDock = document.getElementById('smartDockWrapper');
  const dock = document.getElementById('dockBar');
  if (!dock) return;

  const items = Array.from(dock.querySelectorAll('.dock-item'));
  if (!items.length) return;

  // Magnification parameters (Physical width & height resizing, zero transform scale overlap)
  const DOCK_BASE = 44;
  const DOCK_MAX = 68;
  const DOCK_SIGMA = 55;
  const DOCK_LERP = 0.16;

  // Current animated sizes
  const currentSizes = items.map(() => DOCK_BASE);
  const targetSizes = items.map(() => DOCK_BASE);
  let dockAnimating = false;
  let mouseInDock = false;

  // Get item center coordinates (X for horizontal bottom dock, Y for vertical left dock)
  function getItemCenters() {
    const isLeft = smartDock && smartDock.classList.contains('dock-mode-left');
    return items.map(item => {
      const rect = item.getBoundingClientRect();
      return isLeft ? (rect.top + rect.height / 2) : (rect.left + rect.width / 2);
    });
  }

  // Gaussian falloff
  function gaussian(dist, sigma) {
    return Math.exp(-(dist * dist) / (2 * sigma * sigma));
  }

  // Animation loop
  function animateDock() {
    let needsUpdate = false;
    for (let i = 0; i < items.length; i++) {
      const diff = targetSizes[i] - currentSizes[i];
      if (Math.abs(diff) > 0.25) {
        currentSizes[i] += diff * DOCK_LERP;
        needsUpdate = true;
      } else {
        currentSizes[i] = targetSizes[i];
      }
      const sz = Math.round(currentSizes[i] * 10) / 10;
      items[i].style.width = sz + 'px';
      items[i].style.height = sz + 'px';
    }
    if (needsUpdate) {
      dockAnimating = true;
      requestAnimationFrame(animateDock);
    } else {
      dockAnimating = false;
    }
  }

  function startAnim() {
    if (!dockAnimating) {
      dockAnimating = true;
      requestAnimationFrame(animateDock);
    }
  }

  // Mouse move handler (adaptive for bottom horizontal vs left vertical)
  dock.addEventListener('mousemove', (e) => {
    mouseInDock = true;
    const isLeft = smartDock && smartDock.classList.contains('dock-mode-left');
    const mouseCoord = isLeft ? e.clientY : e.clientX;
    const centers = getItemCenters();
    for (let i = 0; i < items.length; i++) {
      const dist = Math.abs(mouseCoord - centers[i]);
      const scale = DOCK_BASE + (DOCK_MAX - DOCK_BASE) * gaussian(dist, DOCK_SIGMA);
      targetSizes[i] = scale;
    }
    startAnim();
  });

  // Mouse leave handler
  dock.addEventListener('mouseleave', () => {
    mouseInDock = false;
    for (let i = 0; i < items.length; i++) {
      targetSizes[i] = DOCK_BASE;
    }
    startAnim();
  });

  // Left Edge Auto-Hide Triggers & Mouse Tracking
  const edgeTrigger = document.getElementById('dockEdgeTrigger');
  let dockHideTimeout = null;

  if (edgeTrigger) {
    edgeTrigger.addEventListener('mouseenter', () => {
      if (smartDock && smartDock.classList.contains('dock-mode-left')) {
        if (dockHideTimeout) {
          clearTimeout(dockHideTimeout);
          dockHideTimeout = null;
        }
        smartDock.classList.add('dock-revealed');
      }
    });
  }

  window.addEventListener('mousemove', (e) => {
    if (!smartDock || !smartDock.classList.contains('dock-mode-left')) return;
    if (e.clientX <= 36) {
      if (dockHideTimeout) {
        clearTimeout(dockHideTimeout);
        dockHideTimeout = null;
      }
      smartDock.classList.add('dock-revealed');
    } else if (e.clientX > 140) {
      const treePanel = document.getElementById('dockTreePanel');
      const searchPanel = document.getElementById('dockSearchPanel');
      const isPanelOpen = (treePanel && treePanel.style.display !== 'none') || (searchPanel && searchPanel.style.display !== 'none');
      if (!isPanelOpen && !smartDock.contains(e.target)) {
        if (!dockHideTimeout) {
          dockHideTimeout = setTimeout(() => {
            smartDock.classList.remove('dock-revealed');
            dockHideTimeout = null;
          }, 260);
        }
      }
    } else {
      if (dockHideTimeout) {
        clearTimeout(dockHideTimeout);
        dockHideTimeout = null;
      }
    }
  });

  if (smartDock) {
    smartDock.addEventListener('mouseenter', () => {
      if (dockHideTimeout) {
        clearTimeout(dockHideTimeout);
        dockHideTimeout = null;
      }
    });
    smartDock.addEventListener('mouseleave', () => {
      const treePanel = document.getElementById('dockTreePanel');
      const searchPanel = document.getElementById('dockSearchPanel');
      const isPanelOpen = (treePanel && treePanel.style.display !== 'none') || (searchPanel && searchPanel.style.display !== 'none');
      if (!isPanelOpen) {
        if (!dockHideTimeout) {
          dockHideTimeout = setTimeout(() => {
            smartDock.classList.remove('dock-revealed');
            dockHideTimeout = null;
          }, 260);
        }
      }
    });
  }

  // ---- 16 Full Feature Click handlers ----
  const dockActions = {
    'user-auth': () => {
      if (typeof openAuthModal === 'function') openAuthModal();
      else if (typeof openModal === 'function') openModal('authModal');
    },
    'toggle-view': () => {
      if (currentViewMode === 'shelf') {
        setViewMode('split');
        if (currentPath) {
          loadFile(currentPath);
        } else {
          loadFile('INDEX.md');
        }
      } else {
        setViewMode('shelf');
      }
    },
    'toggle-tree': () => {
      toggleDockPanel('dockTreePanel');
      closeDockPanel('dockSearchPanel');
    },
    'toggle-search': () => {
      toggleDockPanel('dockSearchPanel');
      closeDockPanel('dockTreePanel');
      setTimeout(() => {
        const inp = document.getElementById('dockSearchInput');
        if (inp) inp.focus();
      }, 100);
    },
    'new-doc': () => {
      if (typeof openModal === 'function') openModal('newDocModal');
    },
    'save-file': () => {
      if (typeof saveFile === 'function') {
        saveFile();
      }
    },
    'toggle-toc': () => {
      if (typeof toggleToc === 'function') {
        toggleToc();
      }
    },
    'export-file': () => {
      if (typeof openModal === 'function') openModal('exportModal');
    },
    'upload-pdf': () => {
      if (typeof openModal === 'function') openModal('uploadPdfModal');
    },
    'upload-img': () => {
      if (typeof openModal === 'function') openModal('uploadImgModal');
    },
    'ai-bridge': () => {
      if (typeof openAiBridgeModal === 'function') openAiBridgeModal();
      else if (typeof openModal === 'function') openModal('aiBridgeModal');
    },
    'open-qr': () => {
      if (typeof openModal === 'function') openModal('qrModal');
    },
    'install-app': () => {
      if (typeof openModal === 'function') openModal('installGuideModal');
      else {
        const btn = document.getElementById('btnInstallAppPrompt');
        if (btn) btn.click();
      }
    },
    'check-update': () => {
      if (typeof checkForUpdates === 'function') checkForUpdates(true);
    },
    'toggle-theme': () => {
      if (typeof toggleTheme === 'function') {
        toggleTheme();
      } else {
        const btn = document.getElementById('btnToggleTheme');
        if (btn) btn.click();
      }
    },
    'open-settings': () => {
      if (typeof openModal === 'function') openModal('serverConfigModal');
    }
  };

  items.forEach(item => {
    item.addEventListener('click', () => {
      const action = item.getAttribute('data-action');
      if (action && dockActions[action]) {
        dockActions[action]();
      }
    });
  });

  // ---- Panel toggle logic & active dots ----
  function updateDockActiveStates() {
    const treePanel = document.getElementById('dockTreePanel');
    const searchPanel = document.getElementById('dockSearchPanel');
    const isTreeOpen = treePanel && treePanel.style.display !== 'none' && treePanel.style.display !== '';
    const isSearchOpen = searchPanel && searchPanel.style.display !== 'none' && searchPanel.style.display !== '';

    if (smartDock) {
      if (isTreeOpen || isSearchOpen) {
        smartDock.classList.add('panel-open', 'dock-revealed');
      } else {
        smartDock.classList.remove('panel-open');
      }
    }

    items.forEach(item => {
      const act = item.getAttribute('data-action');
      if (act === 'toggle-tree') {
        item.classList.toggle('active', !!isTreeOpen);
      } else if (act === 'toggle-search') {
        item.classList.toggle('active', !!isSearchOpen);
      }
    });
  }

  function toggleDockPanel(panelId) {
    const panel = document.getElementById(panelId);
    if (!panel) return;
    const isHidden = panel.style.display === 'none' || !panel.style.display;
    if (isHidden) {
      panel.style.display = 'flex';
      panel.style.animation = 'none';
      void panel.offsetHeight; // force reflow
      panel.style.animation = '';
      if (panelId === 'dockTreePanel') {
        renderAllTrees(dockTreeSearch ? dockTreeSearch.value.trim() : '');
      } else if (panelId === 'dockSearchPanel') {
        const inp = document.getElementById('dockSearchInput');
        renderSearchResults(inp ? inp.value.trim() : '');
      }
    } else {
      panel.style.display = 'none';
    }
    updateDockActiveStates();
  }

  function closeDockPanel(panelId) {
    const panel = document.getElementById(panelId);
    if (panel) panel.style.display = 'none';
    updateDockActiveStates();
  }

  // Close buttons
  document.querySelectorAll('[data-close-panel]').forEach(btn => {
    btn.addEventListener('click', () => {
      closeDockPanel(btn.getAttribute('data-close-panel'));
    });
  });

  // ---- Dock tree search filter ----
  const dockTreeSearch = document.getElementById('dockTreeSearch');
  if (dockTreeSearch) {
    dockTreeSearch.addEventListener('input', () => {
      renderAllTrees(dockTreeSearch.value.trim());
    });
  }

  // ---- Dock search panel with direct result list ----
  function getAllFilesFromTree(nodes, list = []) {
    if (!nodes || !Array.isArray(nodes)) return list;
    for (const n of nodes) {
      if (n.type === 'directory' && n.children) {
        getAllFilesFromTree(n.children, list);
      } else if (n.type === 'file' || n.relPath) {
        list.push(n);
      }
    }
    return list;
  }

  async function renderSearchResults(query) {
    const container = document.getElementById('dockSearchResults');
    if (!container) return;
    if (!query) {
      container.innerHTML = '<div style="padding:24px 16px;text-align:center;color:var(--text-dim);font-size:13px;">🔍 输入关键词实时搜索知识库全部文档...</div>';
      return;
    }

    // Loading state for asynchronous search
    container.innerHTML = `
      <div class="data-loading-box">
        <div class="loading-spinner sm"></div>
        <span>正在全文检索知识库...</span>
      </div>
    `;

    try {
      // Phase 08: Unified KnowledgeApi asynchronous search
      const res = await KnowledgeApi.search(query);
      if (!res || res.code !== 200 || !Array.isArray(res.data) || res.data.length === 0) {
        container.innerHTML = `<div style="padding:24px 16px;text-align:center;color:var(--text-dim);font-size:13px;">未找到匹配 "${query}" 的文档</div>`;
        return;
      }

      const matched = res.data;
      const qLower = query.toLowerCase();
      container.innerHTML = '';
      matched.forEach(file => {
        const item = document.createElement('div');
        item.className = 'dock-search-result-item';
        const filePath = file.path || file.relPath || file.name;
        const fileExt = file.ext || (file.name.includes('.') ? ('.' + file.name.split('.').pop()) : '.md');
        let icon = '📝';
        if (file.type === 'pdf' || fileExt === '.pdf') icon = '📕';
        else if (file.type === 'image' || ['.png', '.jpg', '.jpeg', '.svg', '.webp'].includes(fileExt)) icon = '🖼️';
        else if (file.type === 'code' || ['.py', '.js', '.ts', '.css', '.html', '.sh', '.json'].includes(fileExt)) icon = '💻';

        // Highlight match in filename
        const idx = file.name.toLowerCase().indexOf(qLower);
        let nameHtml = file.name;
        if (idx >= 0) {
          const before = file.name.substring(0, idx);
          const match = file.name.substring(idx, idx + query.length);
          const after = file.name.substring(idx + query.length);
          nameHtml = `${before}<span style="color:#60a5fa;text-decoration:underline;">${match}</span>${after}`;
        }

        item.innerHTML = `
          <div style="display:flex;align-items:center;gap:10px;overflow:hidden;width:100%;">
            <span style="font-size:16px;flex-shrink:0;">${icon}</span>
            <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;">
              <div style="font-weight:600;color:#fff;font-size:13px;">${nameHtml}</div>
              <div style="font-size:11px;color:rgba(255,255,255,0.45);overflow:hidden;text-overflow:ellipsis;">${filePath}</div>
            </div>
            <span style="font-size:10px;color:rgba(255,255,255,0.4);text-transform:uppercase;padding:2px 6px;background:rgba(255,255,255,0.06);border-radius:4px;">${fileExt.replace('.', '') || 'DOC'}</span>
          </div>
        `;
        item.onclick = () => {
          loadFile(filePath);
          closeDockPanel('dockSearchPanel');
        };
        container.appendChild(item);
      });
    } catch (err) {
      container.innerHTML = `<div style="padding:24px 16px;text-align:center;color:var(--text-dim);font-size:13px;">检索出错: ${err.message}</div>`;
    }
  }

  const dockSearchInput = document.getElementById('dockSearchInput');
  if (dockSearchInput) {
    dockSearchInput.addEventListener('input', () => {
      renderSearchResults(dockSearchInput.value.trim());
    });
  }

  // ---- Close panels when clicking outside ----
  document.addEventListener('click', (e) => {
    const treePanel = document.getElementById('dockTreePanel');
    const searchPanel = document.getElementById('dockSearchPanel');
    const dockEl = document.getElementById('desktopDock');
    if (!dockEl) return;

    const clickedInDock = dockEl.contains(e.target);
    const clickedInTree = treePanel && treePanel.contains(e.target);
    const clickedInSearch = searchPanel && searchPanel.contains(e.target);

    if (!clickedInDock && !clickedInTree && !clickedInSearch) {
      if (treePanel) treePanel.style.display = 'none';
      if (searchPanel) searchPanel.style.display = 'none';
      updateDockActiveStates();
    }
  });

  // 阶段 16: 页面卸载时注销所有 Blob URL 释放内存
  window.addEventListener('beforeunload', () => {
    clearCurrentPreviewBlobs();
    revokeAllAuthenticatedBlobUrls();
  });

})();
