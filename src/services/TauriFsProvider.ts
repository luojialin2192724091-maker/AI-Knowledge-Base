import { FileNode, DocumentDetail } from '../types/knowledge.js';

export interface BinaryFileResult {
  blob: Blob;
  url: string;
  size: number;
  mimeType: string;
}

/**
 * 判断当前是否处于 Tauri 原生桌面外壳环境
 */
export function isTauriEnvironment(): boolean {
  return (
    typeof window !== 'undefined' &&
    (!!(window as any).__TAURI_INTERNALS__ ||
      !!(window as any).__TAURI__ ||
      !!(window as any).__TAURI_METADATA__)
  );
}

const TAURI_ROOT_KEY = 'ai_kb_tauri_root_path';
export const DEFAULT_KB_PATH = 'd:\\新建文件夹\\knowledge_base';

/**
 * 辅助：根据文件后缀识别类型与 MIME
 */
export function getFileTypeAndMime(fileName: string): { type: FileNode['type']; mime: string } {
  const ext = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';
  switch (ext) {
    case 'md':
    case 'markdown':
      return { type: 'markdown', mime: 'text/markdown' };
    case 'pdf':
      return { type: 'pdf', mime: 'application/pdf' };
    case 'png':
      return { type: 'image', mime: 'image/png' };
    case 'jpg':
    case 'jpeg':
      return { type: 'image', mime: 'image/jpeg' };
    case 'gif':
      return { type: 'image', mime: 'image/gif' };
    case 'svg':
      return { type: 'image', mime: 'image/svg+xml' };
    case 'webp':
      return { type: 'image', mime: 'image/webp' };
    case 'ico':
      return { type: 'image', mime: 'image/x-icon' };
    case 'js':
    case 'jsx':
      return { type: 'code', mime: 'application/javascript' };
    case 'ts':
    case 'tsx':
      return { type: 'code', mime: 'application/typescript' };
    case 'json':
      return { type: 'code', mime: 'application/json' };
    case 'html':
    case 'htm':
      return { type: 'code', mime: 'text/html' };
    case 'css':
      return { type: 'code', mime: 'text/css' };
    case 'c':
    case 'cpp':
    case 'h':
    case 'hpp':
      return { type: 'code', mime: 'text/x-c' };
    case 'py':
      return { type: 'code', mime: 'text/x-python' };
    case 'java':
      return { type: 'code', mime: 'text/x-java' };
    case 'rs':
      return { type: 'code', mime: 'text/x-rust' };
    case 'go':
      return { type: 'code', mime: 'text/x-go' };
    case 'sh':
    case 'bat':
    case 'ps1':
      return { type: 'code', mime: 'text/plain' };
    case 'txt':
      return { type: 'markdown', mime: 'text/plain' };
    default:
      return { type: 'other', mime: 'application/octet-stream' };
  }
}

/**
 * 规范化跨平台路径拼接（统一处理 Windows 反斜杠与正斜杠）
 */
export function joinFsPath(base: string, relative: string): string {
  const cleanBase = base.replace(/[/\\]+$/, '');
  const cleanRel = relative.replace(/^[/\\]+/, '').replace(/\//g, '\\');
  if (!cleanRel) return cleanBase;
  return `${cleanBase}\\${cleanRel}`;
}

/**
 * Tauri 原生文件系统直读驱动实现
 */
export class TauriFsProvider {
  private rootPath: string = '';
  private fs: typeof import('@tauri-apps/plugin-fs') | null = null;
  private dialog: typeof import('@tauri-apps/plugin-dialog') | null = null;
  private activeBlobUrls: Set<string> = new Set();

  constructor() {
    this.rootPath = localStorage.getItem(TAURI_ROOT_KEY) || DEFAULT_KB_PATH;
  }

  /**
   * 初始化驱动，按需加载 Tauri 插件模块并校验/记忆目录
   */
  async init(): Promise<boolean> {
    if (!isTauriEnvironment()) {
      return false;
    }

    try {
      this.fs = await import('@tauri-apps/plugin-fs');
      this.dialog = await import('@tauri-apps/plugin-dialog');
    } catch (err) {
      console.warn('TauriFsProvider: 模块动态加载回退', err);
      this.fs = (window as any).__TAURI__?.fs || (window as any).__TAURI_PLUGIN_FS__ || null;
      this.dialog = (window as any).__TAURI__?.dialog || (window as any).__TAURI_PLUGIN_DIALOG__ || null;
    }

    if (!this.fs) {
      console.error('TauriFsProvider: 未检测到 @tauri-apps/plugin-fs 实例');
      return false;
    }

    // 目录记忆与自动加载
    const savedPath = localStorage.getItem(TAURI_ROOT_KEY) || DEFAULT_KB_PATH;
    const pathExists = await this.exists(savedPath);

    if (pathExists) {
      this.rootPath = savedPath;
      localStorage.setItem(TAURI_ROOT_KEY, this.rootPath);
      console.log('TauriFsProvider: 已自动加载记住的知识库目录:', this.rootPath);
      return true;
    }

    // 若默认路径不存在，自动唤起原生系统弹窗选择
    console.log('TauriFsProvider: 默认路径不存在，唤起系统目录选择器...');
    const picked = await this.pickDirectory();
    return !!picked;
  }

  getRootPath(): string {
    return this.rootPath;
  }

  async exists(path: string): Promise<boolean> {
    if (!this.fs) return false;
    try {
      return await this.fs.exists(path);
    } catch {
      return false;
    }
  }

  /**
   * 调起原生目录选择对话框
   */
  async pickDirectory(): Promise<string | null> {
    if (!this.dialog) {
      try {
        this.dialog = await import('@tauri-apps/plugin-dialog');
      } catch {
        this.dialog = (window as any).__TAURI__?.dialog || null;
      }
    }
    if (!this.dialog) return null;

    try {
      const selected = await this.dialog.open({
        directory: true,
        multiple: false,
        title: '选择本地知识库文件夹 (如 d:\\新建文件夹\\knowledge_base)'
      });

      if (selected && typeof selected === 'string') {
        this.rootPath = selected;
        localStorage.setItem(TAURI_ROOT_KEY, selected);
        return selected;
      }
    } catch (e) {
      console.error('TauriFsProvider: 选择目录失败', e);
    }
    return null;
  }

  /**
   * 递归遍历目录树 (readDirTree)
   */
  async readDirTree(relSubDir = ''): Promise<FileNode[]> {
    if (!this.fs) throw new Error('Tauri FS 未初始化');
    const fullDirPath = joinFsPath(this.rootPath, relSubDir);
    const entries = await this.fs.readDir(fullDirPath);
    const nodes: FileNode[] = [];

    const IGNORED = new Set(['.git', '.DS_Store', 'node_modules', '.idea', '.vscode', 'Thumbs.db']);

    for (const entry of entries) {
      if (IGNORED.has(entry.name)) continue;

      const itemRelPath = relSubDir ? `${relSubDir}/${entry.name}` : entry.name;
      const fullItemPath = joinFsPath(this.rootPath, itemRelPath);

      if (entry.isDirectory) {
        const children = await this.readDirTree(itemRelPath);
        nodes.push({
          id: itemRelPath,
          name: entry.name,
          path: itemRelPath,
          type: 'folder',
          size: 0,
          updatedAt: new Date().toISOString(),
          children
        });
      } else if (entry.isFile) {
        const { type } = getFileTypeAndMime(entry.name);
        let size = 0;
        let updatedAt = new Date().toISOString();

        try {
          const fileStat = await this.fs.stat(fullItemPath);
          if (fileStat) {
            size = fileStat.size || 0;
            if (fileStat.mtime) {
              updatedAt = new Date(fileStat.mtime).toISOString();
            }
          }
        } catch {
          // 忽略单个文件的 stat 偶发警告
        }

        nodes.push({
          id: itemRelPath,
          name: entry.name,
          path: itemRelPath,
          type,
          size,
          updatedAt
        });
      }
    }

    // 目录优先，字母升序
    nodes.sort((a, b) => {
      if (a.type === 'folder' && b.type !== 'folder') return -1;
      if (a.type !== 'folder' && b.type === 'folder') return 1;
      return a.name.localeCompare(b.name, 'zh-CN');
    });

    return nodes;
  }

  /**
   * 读取文本文件 (Markdown / 代码等)
   */
  async readFileText(relPath: string): Promise<string> {
    if (!this.fs) throw new Error('Tauri FS 未初始化');
    const fullPath = joinFsPath(this.rootPath, relPath);
    return await this.fs.readTextFile(fullPath);
  }

  /**
   * 写入文本文件 (自动创建不存在的父目录)
   */
  async writeFile(relPath: string, content: string): Promise<boolean> {
    if (!this.fs) throw new Error('Tauri FS 未初始化');
    const fullPath = joinFsPath(this.rootPath, relPath);

    // 提取父目录并创建
    const lastSlash = Math.max(fullPath.lastIndexOf('\\'), fullPath.lastIndexOf('/'));
    if (lastSlash > 0) {
      const parentDir = fullPath.substring(0, lastSlash);
      const parentExists = await this.exists(parentDir);
      if (!parentExists) {
        await this.fs.mkdir(parentDir, { recursive: true });
      }
    }

    await this.fs.writeTextFile(fullPath, content);
    return true;
  }

  /**
   * 删除文件或目录
   */
  async deleteFile(relPath: string): Promise<boolean> {
    if (!this.fs) throw new Error('Tauri FS 未初始化');
    const fullPath = joinFsPath(this.rootPath, relPath);
    await this.fs.remove(fullPath, { recursive: true });
    return true;
  }

  /**
   * 读取二进制文件 (PDF / 图片) 并封装为 Blob 和 ObjectURL
   */
  async readFileBinary(relPath: string): Promise<BinaryFileResult> {
    if (!this.fs) throw new Error('Tauri FS 未初始化');
    const fullPath = joinFsPath(this.rootPath, relPath);
    const bytes = await this.fs.readFile(fullPath);
    const { mime } = getFileTypeAndMime(relPath);

    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    this.activeBlobUrls.add(url);

    return {
      blob,
      url,
      size: bytes.byteLength,
      mimeType: mime
    };
  }

  /**
   * 释放分配的 Object URLs 避免内存泄漏
   */
  releaseBlobUrls(): void {
    this.activeBlobUrls.forEach((url) => {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    });
    this.activeBlobUrls.clear();
  }
}

export const tauriFsProvider = new TauriFsProvider();
