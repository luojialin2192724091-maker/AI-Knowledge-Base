/**
 * 阶段 14: GitHub 私有仓库 REST API 云同步引擎 (JavaScript ES Module 版本)
 * 采用 Local-First 架构，为本地知识库提供安全无缝的云端备份、跨端拉取与 Git 提交版本历史
 */

const STORAGE_KEY = 'ai_kb_github_sync_config';

/**
 * 安全的 UTF-8 字符串转 Base64 (彻底避免 btoa Latin1 溢出错误)
 */
export function utf8ToBase64(str) {
  if (typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
  return btoa(unescape(encodeURIComponent(str)));
}

/**
 * 安全的 Base64 转 UTF-8 字符串
 */
export function base64ToUtf8(b64) {
  const cleanB64 = b64.replace(/\s+/g, '');
  const binary = atob(cleanB64);
  if (typeof TextDecoder !== 'undefined') {
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  }
  return decodeURIComponent(escape(binary));
}

/**
 * Uint8Array 二进制转 Base64 (用于 PDF / 图片)
 */
export function uint8ArrayToBase64(bytes) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Base64 转 Uint8Array (用于下载 PDF / 图片写入本地)
 */
export function base64ToUint8Array(b64) {
  const cleanB64 = b64.replace(/\s+/g, '');
  const binary = atob(cleanB64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getClientPlatform() {
  if (typeof window !== 'undefined') {
    if (window.__TAURI_INTERNALS__ || window.__TAURI__) {
      return 'Windows Desktop';
    }
    if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
      return 'Mobile Android';
    }
  }
  return 'Web App';
}

export class GitHubSyncService {
  constructor() {
    this.listeners = new Set();
    this.currentState = 'idle';
  }

  static getInstance() {
    if (!GitHubSyncService.instance) {
      GitHubSyncService.instance = new GitHubSyncService();
    }
    return GitHubSyncService.instance;
  }

  onStateChange(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  emitState(state, message, detail) {
    this.currentState = state;
    const evt = {
      state,
      message,
      timestamp: new Date().toISOString(),
      detail
    };
    for (const cb of this.listeners) {
      try { cb(evt); } catch {}
    }
  }

  getCurrentState() {
    return this.currentState;
  }

  getConfig() {
    const defaultCfg = {
      token: '',
      owner: '',
      repo: '',
      branch: 'main',
      autoSyncOnSave: true
    };
    if (typeof localStorage === 'undefined') return defaultCfg;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return { ...defaultCfg, ...JSON.parse(saved) };
      }
    } catch (e) {
      console.warn('GitHubSyncService: 读取配置失败', e);
    }
    return defaultCfg;
  }

  saveConfig(config) {
    if (typeof localStorage === 'undefined') return;
    const current = this.getConfig();
    const updated = { ...current, ...config };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  }

  isConfigured() {
    const cfg = this.getConfig();
    return !!(cfg.token && cfg.token.trim() && cfg.owner && cfg.owner.trim() && cfg.repo && cfg.repo.trim());
  }

  getAuthHeaders(cfg) {
    const config = cfg || this.getConfig();
    return {
      Authorization: `Bearer ${config.token.trim()}`,
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'AI-Knowledge-Base-Sync/1.3'
    };
  }

  async testConnection() {
    const cfg = this.getConfig();
    if (!cfg.token || !cfg.token.trim()) {
      return { success: false, message: '请填写 GitHub Personal Access Token (PAT)' };
    }
    if (!cfg.owner || !cfg.owner.trim() || !cfg.repo || !cfg.repo.trim()) {
      return { success: false, message: '请填写仓库所有者 (Owner) 与仓库名 (Repo)' };
    }

    try {
      const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner.trim())}/${encodeURIComponent(cfg.repo.trim())}`;
      const res = await fetch(url, {
        headers: this.getAuthHeaders(cfg)
      });

      if (res.status === 200) {
        const repo = await res.json();
        const permissions = repo.permissions || {};
        const canPush = permissions.push !== false;
        const visibility = repo.private ? '🔒 私有仓库' : '🌐 公开仓库';

        return {
          success: true,
          message: `连接成功！已连接到 ${visibility} (${repo.default_branch || cfg.branch}) · 具备写入权限: ${canPush ? '✅' : '❌ 无 Push 权限'}`,
          repoInfo: {
            fullName: repo.full_name,
            private: repo.private,
            defaultBranch: repo.default_branch,
            canPush,
            description: repo.description
          }
        };
      }

      if (res.status === 401) {
        return { success: false, message: 'Token 无效或已过期，请检查 Token 权限 (需要 repo 读写权限)' };
      }
      if (res.status === 404) {
        return { success: false, message: `找不到仓库 ${cfg.owner}/${cfg.repo}，请确认仓库名拼写正确且 Token 有权限访问私有仓库` };
      }
      if (res.status === 403) {
        return { success: false, message: 'GitHub API 访问被拒绝 (403)，可能是 Token 权限范围不足或触发了频次限制' };
      }

      const errText = await res.text().catch(() => '');
      return { success: false, message: `连接失败 (HTTP ${res.status}): ${errText.slice(0, 100)}` };
    } catch (err) {
      return { success: false, message: `网络连接异常: ${err.message || '无法连接 GitHub API'}` };
    }
  }

  async getRemoteFileSha(relativePath) {
    const cfg = this.getConfig();
    if (!this.isConfigured()) return null;

    const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodeURI(cleanPath)}?ref=${encodeURIComponent(cfg.branch || 'main')}`;

    try {
      const res = await fetch(url, {
        headers: this.getAuthHeaders(cfg)
      });
      if (res.status === 200) {
        const data = await res.json();
        return data.sha || null;
      }
      return null;
    } catch {
      return null;
    }
  }

  async pushFileToGitHub(relativePath, contentOrBinary, customCommitMessage) {
    if (!this.isConfigured()) {
      return { success: false, error: 'GitHub 云同步尚未配置' };
    }

    const cfg = this.getConfig();
    const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    this.emitState('syncing', `正在推送 [${cleanPath}] 至 GitHub...`);

    try {
      const existingSha = await this.getRemoteFileSha(cleanPath);

      let base64Content = '';
      if (typeof contentOrBinary === 'string') {
        base64Content = utf8ToBase64(contentOrBinary);
      } else if (contentOrBinary instanceof Uint8Array) {
        base64Content = uint8ArrayToBase64(contentOrBinary);
      } else if (contentOrBinary && contentOrBinary.buffer) {
        base64Content = uint8ArrayToBase64(new Uint8Array(contentOrBinary.buffer));
      } else {
        base64Content = utf8ToBase64(String(contentOrBinary || ''));
      }

      const commitMsg =
        customCommitMessage ||
        `docs: update ${cleanPath} from ${getClientPlatform()} (${new Date().toLocaleDateString('zh-CN')})`;

      const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodeURI(cleanPath)}`;
      const payload = {
        message: commitMsg,
        content: base64Content,
        branch: cfg.branch || 'main'
      };
      if (existingSha) {
        payload.sha = existingSha;
      }

      const res = await fetch(url, {
        method: 'PUT',
        headers: {
          ...this.getAuthHeaders(cfg),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (res.status === 200 || res.status === 201) {
        const result = await res.json();
        const newSha = result.content?.sha || result.commit?.sha;
        this.emitState('success', `[${cleanPath}] 已同步至 GitHub`, { sha: newSha });
        return { success: true, sha: newSha };
      }

      const errData = await res.json().catch(() => ({}));
      const errMsg = errData.message || `HTTP ${res.status}`;
      this.emitState('error', `推送 [${cleanPath}] 失败: ${errMsg}`);
      return { success: false, error: errMsg };
    } catch (err) {
      const errMsg = err.message || '网络请求错误';
      this.emitState('error', `推送异常: ${errMsg}`);
      return { success: false, error: errMsg };
    }
  }

  async fetchGitTree() {
    const cfg = this.getConfig();
    if (!this.isConfigured()) return [];

    const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/git/trees/${encodeURIComponent(cfg.branch || 'main')}?recursive=1`;
    const res = await fetch(url, {
      headers: this.getAuthHeaders(cfg)
    });

    if (!res.ok) {
      throw new Error(`获取云端目录树失败 (HTTP ${res.status})`);
    }

    const data = await res.json();
    if (!Array.isArray(data.tree)) {
      return [];
    }

    return data.tree.filter(item => item.type === 'blob' && !item.path.startsWith('.git/'));
  }

  async fetchRemoteBlob(sha) {
    const cfg = this.getConfig();
    const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/git/blobs/${encodeURIComponent(sha)}`;
    const res = await fetch(url, {
      headers: this.getAuthHeaders(cfg)
    });

    if (!res.ok) {
      throw new Error(`获取文件内容失败 (HTTP ${res.status})`);
    }

    const data = await res.json();
    return { base64: data.content || '' };
  }

  async getFileHistory(relativePath) {
    const cfg = this.getConfig();
    if (!this.isConfigured()) return [];

    const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/commits?path=${encodeURI(cleanPath)}&sha=${encodeURIComponent(cfg.branch || 'main')}&per_page=30`;

    try {
      const res = await fetch(url, {
        headers: this.getAuthHeaders(cfg)
      });

      if (!res.ok) return [];

      const commits = await res.json();
      if (!Array.isArray(commits)) return [];

      return commits.map(item => ({
        sha: item.sha,
        shortSha: item.sha ? item.sha.slice(0, 7) : '',
        message: item.commit?.message || 'Update file',
        author: item.commit?.author?.name || item.author?.login || '未知用户',
        date: item.commit?.author?.date || '',
        avatarUrl: item.author?.avatar_url
      }));
    } catch (e) {
      console.warn('获取文件版本历史失败:', e);
      return [];
    }
  }

  async getFileContentAtCommit(relativePath, commitSha) {
    const cfg = this.getConfig();
    if (!this.isConfigured()) throw new Error('GitHub 云同步尚未配置');

    const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodeURI(cleanPath)}?ref=${encodeURIComponent(commitSha)}`;

    const res = await fetch(url, {
      headers: this.getAuthHeaders(cfg)
    });

    if (!res.ok) {
      throw new Error(`读取历史版本失败 (HTTP ${res.status})`);
    }

    const data = await res.json();
    if (data.content && data.encoding === 'base64') {
      return base64ToUtf8(data.content);
    }
    return '';
  }

  async syncWorkspace(storageDriver, onProgress) {
    if (!this.isConfigured()) {
      return { success: false, pulled: 0, pushed: 0, errors: ['未配置 GitHub 私有仓库凭证'] };
    }
    if (!storageDriver) {
      return { success: false, pulled: 0, pushed: 0, errors: ['本地存储驱动未就绪'] };
    }

    this.emitState('syncing', '正在连接 GitHub 并分析文件差异...');
    const errors = [];
    let pulled = 0;
    let pushed = 0;

    try {
      onProgress && onProgress({ message: '获取云端文件索引中...', current: 0, total: 100 });
      const remoteTree = await this.fetchGitTree();
      const remoteMap = new Map();
      for (const item of remoteTree) {
        remoteMap.set(item.path, item);
      }

      onProgress && onProgress({ message: '扫描本地知识库文件...', current: 10, total: 100 });
      const localTree = await storageDriver.getTree();
      const localMap = new Map();

      function flatten(nodes) {
        if (!Array.isArray(nodes)) return;
        for (const n of nodes) {
          if (n.type !== 'folder' && n.type !== 'directory') {
            const p = (n.path || n.relPath || n.name || '').replace(/\\/g, '/').replace(/^\/+/, '');
            if (p) localMap.set(p, n);
          }
          if (n.children) flatten(n.children);
        }
      }
      flatten(localTree);

      const allPaths = new Set([...remoteMap.keys(), ...localMap.keys()]);
      const totalItems = allPaths.size;
      let processed = 0;

      // 1. 云端有而本地没有 -> 下载写入本地
      for (const [remPath, remItem] of remoteMap.entries()) {
        processed++;
        onProgress && onProgress({ message: `检查: ${remPath}`, current: processed, total: totalItems });

        if (!localMap.has(remPath)) {
          try {
            onProgress && onProgress({ message: `从云端下载: ${remPath}`, current: processed, total: totalItems });
            const blobData = await this.fetchRemoteBlob(remItem.sha);
            const ext = '.' + remPath.split('.').pop().toLowerCase();
            const isBinary = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.pdf', '.webp', '.ico'].includes(ext);

            if (isBinary) {
              const bytes = base64ToUint8Array(blobData.base64);
              await storageDriver.writeFile(remPath, bytes);
            } else {
              const text = base64ToUtf8(blobData.base64);
              await storageDriver.writeFile(remPath, text);
            }
            pulled++;
          } catch (e) {
            errors.push(`拉取 ${remPath} 失败: ${e.message}`);
          }
        }
      }

      // 2. 本地有而云端没有 -> 上传至云端
      for (const [locPath] of localMap.entries()) {
        if (!remoteMap.has(locPath)) {
          try {
            onProgress && onProgress({ message: `上传新文件至云端: ${locPath}`, current: processed, total: totalItems });
            const fileRes = await storageDriver.readFile(locPath);
            if (fileRes && fileRes.success) {
              const content = fileRes.binary ? (fileRes.bytes || fileRes.content) : fileRes.content;
              const pushRes = await this.pushFileToGitHub(locPath, content, `feat: add ${locPath} from ${getClientPlatform()}`);
              if (pushRes.success) {
                pushed++;
              } else {
                errors.push(`上传 ${locPath} 失败: ${pushRes.error}`);
              }
            }
          } catch (e) {
            errors.push(`上传 ${locPath} 异常: ${e.message}`);
          }
        }
      }

      const summaryMsg = `双向同步完成: 云端拉取 ${pulled} 个，本地上传 ${pushed} 个${errors.length ? ` (存在 ${errors.length} 个异常)` : ''}`;
      this.emitState(errors.length === 0 ? 'success' : 'error', summaryMsg);
      return {
        success: errors.length === 0,
        pulled,
        pushed,
        errors
      };
    } catch (err) {
      const errMsg = `全库同步中断: ${err.message || '网络连接超时'}`;
      this.emitState('error', errMsg);
      return {
        success: false,
        pulled,
        pushed,
        errors: [errMsg]
      };
    }
  }
}

export const githubSyncService = GitHubSyncService.getInstance();

if (typeof window !== 'undefined') {
  window.GitHubSyncService = GitHubSyncService;
  window.githubSyncService = githubSyncService;
}

export default githubSyncService;
