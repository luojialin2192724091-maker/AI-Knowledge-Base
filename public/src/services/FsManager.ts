import { FileNode, DocumentDetail } from '../types/knowledge.js';
import {
  TauriFsProvider,
  tauriFsProvider,
  isTauriEnvironment,
  BinaryFileResult
} from './TauriFsProvider.js';

export type FsDriverMode = 'tauri' | 'fsa' | 'server';

export interface FsDriverStatus {
  mode: FsDriverMode;
  path: string;
  isNative: boolean;
  canRememberPath: boolean;
}

/**
 * 统一文件抽象层工厂与管理器 (FsManager)
 * 自动识别并分发:
 * 1. Tauri 原生桌面模式 (无黑框、磁盘直读、记住路径无需反复授权)
 * 2. 浏览器原生 File System Access API 模式 (零后端纯网页)
 * 3. 局域网/跨端 RESTful 服务器模式 (手机与多端)
 */
export class FsManager {
  private static instance: FsManager;
  private currentMode: FsDriverMode = 'server';
  private tauriProvider: TauriFsProvider = tauriFsProvider;

  private constructor() {}

  static getInstance(): FsManager {
    if (!FsManager.instance) {
      FsManager.instance = new FsManager();
    }
    return FsManager.instance;
  }

  /**
   * 初始化文件系统管理器
   */
  async init(): Promise<FsDriverStatus> {
    // 1. 优先检测 Tauri 原生环境
    if (isTauriEnvironment()) {
      const ok = await this.tauriProvider.init();
      if (ok) {
        this.currentMode = 'tauri';
        console.log('FsManager: 激活 Tauri 原生直读驱动, 知识库路径:', this.tauriProvider.getRootPath());
        return this.getStatus();
      }
    }

    // 2. 降级为服务器或 Web 模式
    this.currentMode = 'server';
    return this.getStatus();
  }

  getMode(): FsDriverMode {
    return this.currentMode;
  }

  isTauri(): boolean {
    return this.currentMode === 'tauri';
  }

  getStatus(): FsDriverStatus {
    return {
      mode: this.currentMode,
      path: this.currentMode === 'tauri' ? this.tauriProvider.getRootPath() : '',
      isNative: this.currentMode === 'tauri',
      canRememberPath: this.currentMode === 'tauri'
    };
  }

  /**
   * 调起目录选择器（Tauri 原生对话框或浏览器 showDirectoryPicker）
   */
  async pickDirectory(): Promise<string | null> {
    if (this.currentMode === 'tauri' || isTauriEnvironment()) {
      const selected = await this.tauriProvider.pickDirectory();
      if (selected) {
        this.currentMode = 'tauri';
      }
      return selected;
    }
    return null;
  }

  /**
   * 获取目录树
   */
  async getTree(): Promise<FileNode[]> {
    if (this.currentMode === 'tauri') {
      return await this.tauriProvider.readDirTree();
    }
    return [];
  }

  /**
   * 读取文本文件 (Markdown / 代码)
   */
  async readFileText(relPath: string): Promise<string> {
    if (this.currentMode === 'tauri') {
      return await this.tauriProvider.readFileText(relPath);
    }
    throw new Error('当前非 Tauri 模式');
  }

  /**
   * 写入文本文件
   */
  async writeFile(relPath: string, content: string): Promise<boolean> {
    if (this.currentMode === 'tauri') {
      return await this.tauriProvider.writeFile(relPath, content);
    }
    throw new Error('当前非 Tauri 模式');
  }

  /**
   * 删除文件
   */
  async deleteFile(relPath: string): Promise<boolean> {
    if (this.currentMode === 'tauri') {
      return await this.tauriProvider.deleteFile(relPath);
    }
    throw new Error('当前非 Tauri 模式');
  }

  /**
   * 读取二进制文件 (PDF / 图片)
   */
  async readFileBinary(relPath: string): Promise<BinaryFileResult> {
    if (this.currentMode === 'tauri') {
      return await this.tauriProvider.readFileBinary(relPath);
    }
    throw new Error('当前非 Tauri 模式');
  }
}

export const fsManager = FsManager.getInstance();
