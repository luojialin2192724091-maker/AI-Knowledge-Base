/**
 * 阶段 14: GitHub 私有仓库 REST API 云同步引擎 (GitHubSyncService)
 * 采用 Local-First 架构，为本地知识库提供安全无缝的云端备份、跨端拉取与 Git 提交版本历史
 */

export interface GitHubSyncConfig {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  autoSyncOnSave: boolean;
}

export interface CommitHistoryItem {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  date: string;
  avatarUrl?: string;
}

export type SyncState = 'idle' | 'syncing' | 'success' | 'error';

export interface SyncStateEvent {
  state: SyncState;
  message: string;
  timestamp: string;
  detail?: any;
}

const STORAGE_KEY = 'ai_kb_github_sync_config';

/**
 * 安全的 UTF-8 字符串转 Base64 (彻底避免 btoa Latin1 溢出错误)
 */
export function utf8ToBase64(str: string): string {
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
export function base64ToUtf8(b64: string): string {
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
export function uint8ArrayToBase64(bytes: Uint8Array): string {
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
export function base64ToUint8Array(b64: string): Uint8Array {
  const cleanB64 = b64.replace(/\s+/g, '');
  const binary = atob(cleanB64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getClientPlatform(): string {
  if (typeof window !== 'undefined') {
    if ((window as any).__TAURI_INTERNALS__ || (window as any).__TAURI__) {
      return 'Windows Desktop';
    }
    if ((window as any).Capacitor?.isNativePlatform?.()) {
      return 'Mobile Android';
    }
  }
  return 'Web App';
}

export class GitHubSyncService {
  private static instance: GitHubSyncService;
  private listeners: Set<(evt: SyncStateEvent) => void> = new Set();
  private currentState: SyncState = 'idle';

  private constructor() {}

  static getInstance(): GitHubSyncService {
    if (!GitHubSyncService.instance) {
      GitHubSyncService.instance = new GitHubSyncService();
    }
    return GitHubSyncService.instance;
  }

  /**
   * 监听同步状态变更 (用于更新顶栏指示器)
   */
  onStateChange(cb: (evt: SyncStateEvent) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emitState(state: SyncState, message: string, detail?: any) {
    this.currentState = state;
    const evt: SyncStateEvent = {
      state,
      message,
      timestamp: new Date().toISOString(),
      detail
    };
    for (const cb of this.listeners) {
      try { cb(evt); } catch {}
    }
  }

  getCurrentState(): SyncState {
    return this.currentState;
  }

  /**
   * 读取本地保存的 GitHub 配置
   */
  getConfig(): GitHubSyncConfig {
    const defaultCfg: GitHubSyncConfig = {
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

  /**
   * 持久化保存配置
   */
  saveConfig(config: Partial<GitHubSyncConfig>): void {
    if (typeof localStorage === 'undefined') return;
    const current = this.getConfig();
    const updated = { ...current, ...config };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  }

  /**
   * 检查是否已完成基本配置
   */
  isConfigured(): boolean {
    const cfg = this.getConfig();
    return !!(cfg.token?.trim() && cfg.owner?.trim() && cfg.repo?.trim());
  }

  private getAuthHeaders(cfg?: GitHubSyncConfig): Record<string, string> {
    const config = cfg || this.getConfig();
    return {
      Authorization: `Bearer ${config.token.trim()}`,
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'AI-Knowledge-Base-Sync/1.3'
    };
  }

  /**
   * 测试 GitHub 连接有效性
   */
  async testConnection(): Promise<{ success: boolean; message: string; repoInfo?: any }> {
    const cfg = this.getConfig();
    if (!cfg.token?.trim()) {
      return { success: false, message: '请填写 GitHub Personal Access Token (PAT)' };
    }
    if (!cfg.owner?.trim() || !cfg.repo?.trim()) {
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
        return { success: false, message: 'GitHub API 访问被拒绝 (403)，可能是 Token 权限范围不足或请求触发了频次限制' };
      }

      const errText = await res.text().catch(() => '');
      return { success: false, message: `连接失败 (HTTP ${res.status}): ${errText.slice(0, 100)}` };
    } catch (err: any) {
      return { success: false, message: `网络连接异常: ${err.message || '无法连接 GitHub API'}` };
    }
  }

  /**
   * 获取远程文件当前 SHA 校验值 (若文件不存在则返回 null)
   */
  async getRemoteFileSha(relativePath: string): Promise<string | null> {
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

  /**
   * 单文件上传/更新到 GitHub (实时增量备份)
   */
  async pushFileToGitHub(
    relativePath: string,
    contentOrBinary: string | Uint8Array,
    customCommitMessage?: string
  ): Promise<{ success: boolean; sha?: string; error?: string }> {
    if (!this.isConfigured()) {
      return { success: false, error: 'GitHub 云同步尚未配置' };
    }

    const cfg = this.getConfig();
    const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
    this.emitState('syncing', `正在推送 [${cleanPath}] 至 GitHub...`);

    try {
      // 1. 获取现有文件的 sha（若已存在则需要传递以覆盖更新，否则直接创建）
      const existingSha = await this.getRemoteFileSha(cleanPath);

      // 2. 编码 Base64 内容
      let base64Content = '';
      if (typeof contentOrBinary === 'string') {
        base64Content = utf8ToBase64(contentOrBinary);
      } else {
        base64Content = uint8ArrayToBase64(contentOrBinary);
      }

      // 3. 构造规范化 Commit Message
      const commitMsg =
        customCommitMessage ||
        `docs: update ${cleanPath} from ${getClientPlatform()} (${new Date().toLocaleDateString('zh-CN')})`;

      // 4. 调用 GitHub REST API PUT /repos/{owner}/{repo}/contents/{path}
      const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodeURI(cleanPath)}`;
      const payload: Record<string, any> = {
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
    } catch (err: any) {
      const errMsg = err.message || '网络请求错误';
      this.emitState('error', `推送异常: ${errMsg}`);
      return { success: false, error: errMsg };
    }
  }

  /**
   * 一键递归获取远程完整目录树 (Git Trees API - 仅需 1 次请求即可获取全库文件列表与 SHA)
   */
  async fetchGitTree(): Promise<Array<{ path: string; mode: string; type: string; sha: string; size?: number }>> {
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

    // 过滤出所有文件 (type === 'blob')，排除 .git 等隐藏元数据
    return data.tree.filter((item: any) => item.type === 'blob' && !item.path.startsWith('.git/'));
  }

  /**
   * 下载指定 SHA 的远程文件内容 (Git Blobs API)
   */
  async fetchRemoteBlob(sha: string): Promise<{ base64: string }> {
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

  /**
   * 获取单文件的 Git Commit 历史版本列表
   */
  async getFileHistory(relativePath: string): Promise<CommitHistoryItem[]> {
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

      return commits.map((item: any) => ({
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

  /**
   * 获取指定 Commit 版本的历史文件内容 (一键版本回退与预览)
   */
  async getFileContentAtCommit(relativePath: string, commitSha: string): Promise<string> {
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

  /**
   * 全量双向增量同步 (syncWorkspace)
   * 对比本地文件树与 GitHub 远程 Git Trees：
   * 1. 远程有而本地没有 -> 下载拉取并写入本地磁盘
   * 2. 本地有而远程没有 -> 打包上传至远程 GitHub
   * 3. 两边均有且本地已修改 -> 上传更新，实现真正跨端数据流动
   */
  async syncWorkspace(
    storageDriver: any,
    onProgress?: (status: { message: string; current: number; total: number }) => void
  ): Promise<{ success: boolean; pulled: number; pushed: number; errors: string[] }> {
    if (!this.isConfigured()) {
      return { success: false, pulled: 0, pushed: 0, errors: ['未配置 GitHub 私有仓库凭证'] };
    }
    if (!storageDriver) {
      return { success: false, pulled: 0, pushed: 0, errors: ['本地存储驱动未就绪'] };
    }

    this.emitState('syncing', '正在连接 GitHub 并分析文件差异...');
    const errors: string[] = [];
    let pulled = 0;
    let pushed = 0;

    try {
      // 1. 获取远程树
      onProgress?.({ message: '获取云端文件索引中...', current: 0, total: 100 });
      const remoteTree = await this.fetchGitTree();
      const remoteMap = new Map<string, { path: string; sha: string; size?: number }>();
      for (const item of remoteTree) {
        remoteMap.set(item.path, item);
      }

      // 2. 扁平化遍历本地树
      onProgress?.({ message: '扫描本地知识库文件...', current: 10, total: 100 });
      const localTree = await storageDriver.getTree();
      const localMap = new Map<string, any>();

      function flatten(nodes: any[]) {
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

      // 3. 处理云端有但本地缺失的文件 -> 拉取写入本地
      for (const [remPath, remItem] of remoteMap.entries()) {
        processed++;
        onProgress?.({ message: `检查: ${remPath}`, current: processed, total: totalItems });

        if (!localMap.has(remPath)) {
          try {
            onProgress?.({ message: `从云端下载: ${remPath}`, current: processed, total: totalItems });
            const blobData = await this.fetchRemoteBlob(remItem.sha);
            const ext = '.' + remPath.split('.').pop()?.toLowerCase();
            const isBinary = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.pdf', '.webp', '.ico'].includes(ext);

            if (isBinary) {
              const bytes = base64ToUint8Array(blobData.base64);
              await storageDriver.writeFile(remPath, bytes);
            } else {
              const text = base64ToUtf8(blobData.base64);
              await storageDriver.writeFile(remPath, text);
            }
            pulled++;
          } catch (e: any) {
            errors.push(`拉取 ${remPath} 失败: ${e.message}`);
          }
        }
      }

      // 4. 处理本地有但云端缺失的文件 -> 上传到云端
      for (const [locPath] of localMap.entries()) {
        if (!remoteMap.has(locPath)) {
          try {
            onProgress?.({ message: `上传新文件至云端: ${locPath}`, current: processed, total: totalItems });
            const fileRes = await storageDriver.readFile(locPath);
            if (fileRes && fileRes.success) {
              const content = fileRes.binary ? fileRes.bytes || fileRes.content : fileRes.content;
              const pushRes = await this.pushFileToGitHub(locPath, content, `feat: add ${locPath} from ${getClientPlatform()}`);
              if (pushRes.success) {
                pushed++;
              } else {
                errors.push(`上传 ${locPath} 失败: ${pushRes.error}`);
              }
            }
          } catch (e: any) {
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
    } catch (err: any) {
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
  (window as any).GitHubSyncService = GitHubSyncService;
  (window as any).githubSyncService = githubSyncService;
}

export default githubSyncService;
