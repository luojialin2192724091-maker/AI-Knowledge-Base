import fs from 'fs';
import path from 'path';
import prisma from '../config/db.js';
import { ENV } from '../config/env.js';
import { FileNode, DocumentDetail } from '../types/knowledge.js';
import { CreateFileDTO, UpdateFileDTO } from '../types/dtos.js';
import { AppError } from '../middlewares/errorHandler.js';
import workspaceService from './workspaceService.js';

export class FileService {
  /**
   * 初始化检查：如果数据库中无节点，自动同步本地知识库或建立默认种子节点
   */
  async ensureInitialNodes(workspaceId: string): Promise<void> {
    const count = await prisma.fileNode.count({ where: { workspaceId } });
    if (count > 0) return;

    // 默认基础文件夹定义
    const defaultFolders = [
      '01_Notes_and_Docs',
      '02_Code_and_Snippets',
      '03_Design_and_Mockups',
      '04_PDF_and_References',
      '05_Assets_and_Images',
      '99_AI_Inbox'
    ];

    const folderMap = new Map<string, string>();

    for (const folder of defaultFolders) {
      const created = await prisma.fileNode.create({
        data: {
          workspaceId,
          name: folder,
          path: folder,
          type: 'folder',
          size: 0,
          storagePath: path.join(ENV.KB_DIR, folder),
          tags: JSON.stringify(['category'])
        }
      });
      folderMap.set(folder, created.id);
    }

    // 默认根文档 INDEX.md
    const indexContent = `# 📚 全平台 AI 通用知识库 (AI Universal Knowledge Base)\n\n> 版本：v1.3.0\n> 架构：前后端动静分离 + 三层架构 + 3D 弧形陈列 + 双栏实时工作台\n\n欢迎使用现代化知识库系统。`;
    await prisma.fileNode.create({
      data: {
        workspaceId,
        name: 'INDEX.md',
        path: 'INDEX.md',
        type: 'markdown',
        size: Buffer.byteLength(indexContent, 'utf-8'),
        storagePath: path.join(ENV.KB_DIR, 'INDEX.md'),
        tags: JSON.stringify(['index', 'core']),
        contentIndex: indexContent
      }
    });

    // 默认规范文档 AGENTS.md
    const agentContent = `# 🤖 AI 智能协作与门规约定 (AGENTS.md)\n\n1. 零假死：所有异步交互必须具备非阻塞超时或平滑降级。\n2. 高对比度：必须通过 WCAG AA 标准，拒绝浅灰低对比度。\n3. 动静分离：前端代码与业务附件存储彻底解耦。`;
    await prisma.fileNode.create({
      data: {
        workspaceId,
        name: 'AGENTS.md',
        path: 'AGENTS.md',
        type: 'markdown',
        size: Buffer.byteLength(agentContent, 'utf-8'),
        storagePath: path.join(ENV.KB_DIR, 'AGENTS.md'),
        tags: JSON.stringify(['rules', 'ai']),
        contentIndex: agentContent
      }
    });

    // 如果物理硬盘存在文件，尽量写入物理文件备份
    try {
      if (!fs.existsSync(ENV.KB_DIR)) {
        fs.mkdirSync(ENV.KB_DIR, { recursive: true });
      }
      for (const folder of defaultFolders) {
        const full = path.join(ENV.KB_DIR, folder);
        if (!fs.existsSync(full)) fs.mkdirSync(full, { recursive: true });
      }
      const indexPath = path.join(ENV.KB_DIR, 'INDEX.md');
      if (!fs.existsSync(indexPath)) fs.writeFileSync(indexPath, indexContent, 'utf-8');
      const agentsPath = path.join(ENV.KB_DIR, 'AGENTS.md');
      if (!fs.existsSync(agentsPath)) fs.writeFileSync(agentsPath, agentContent, 'utf-8');
    } catch {
      // 容错处理
    }
  }

  /**
   * 获取完整文件树（支持树形嵌套与递归过滤）
   */
  async getFileTree(workspaceId?: string, query = ''): Promise<FileNode[]> {
    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    await this.ensureInitialNodes(wsId);

    // 查询该工作区所有节点
    const allDbNodes = await prisma.fileNode.findMany({
      where: { workspaceId: wsId },
      orderBy: [{ type: 'asc' }, { name: 'asc' }]
    });

    // 转换为前端 FileNode 契约
    const map = new Map<string, FileNode>();
    const rootNodes: FileNode[] = [];

    for (const item of allDbNodes) {
      let parsedTags: string[] = [];
      try {
        parsedTags = JSON.parse(item.tags || '[]');
      } catch {
        parsedTags = [];
      }

      const node: FileNode = {
        id: item.id,
        name: item.name,
        path: item.path,
        type: item.type as any,
        size: item.size,
        updatedAt: item.updatedAt.toISOString(),
        tags: parsedTags,
        storagePath: item.storagePath,
        children: item.type === 'folder' ? [] : undefined
      };
      map.set(item.id, node);
    }

    for (const item of allDbNodes) {
      const current = map.get(item.id)!;
      if (item.parentId && map.has(item.parentId)) {
        const parent = map.get(item.parentId)!;
        if (!parent.children) parent.children = [];
        parent.children.push(current);
      } else {
        rootNodes.push(current);
      }
    }

    // 模糊检索过滤
    if (query && query.trim()) {
      const qLower = query.trim().toLowerCase();
      const filterTree = (nodes: FileNode[]): FileNode[] => {
        const matched: FileNode[] = [];
        for (const n of nodes) {
          if (n.type === 'folder') {
            const sub = n.children ? filterTree(n.children) : [];
            if (sub.length > 0 || n.name.toLowerCase().includes(qLower)) {
              matched.push({ ...n, children: sub });
            }
          } else if (n.name.toLowerCase().includes(qLower) || n.path.toLowerCase().includes(qLower)) {
            matched.push(n);
          }
        }
        return matched;
      };
      return filterTree(rootNodes);
    }

    return rootNodes;
  }

  /**
   * 获取指定相对路径的文档详情
   */
  async getDocumentDetail(relPath: string, workspaceId?: string): Promise<DocumentDetail> {
    if (!relPath) {
      throw new AppError('文档相对路径不能为空', 400);
    }

    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    const node = await prisma.fileNode.findFirst({
      where: {
        workspaceId: wsId,
        path: relPath
      }
    });

    const fileName = relPath.split('/').pop() || relPath;
    const ext = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : 'md';
    let docType: DocumentDetail['type'] = 'markdown';
    if (ext === 'pdf') docType = 'pdf';
    else if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(ext)) docType = 'image';
    else if (['js', 'ts', 'py', 'c', 'cpp', 'html', 'css', 'json', 'sh'].includes(ext)) docType = 'code';

    let content = node?.contentIndex || '';
    let parsedTags: string[] = [];

    if (node) {
      try {
        parsedTags = JSON.parse(node.tags || '[]');
      } catch {
        parsedTags = [ext];
      }

      // 如果本地磁盘文件存在且为文本类型，读取最新磁盘内容
      if (node.storagePath && fs.existsSync(node.storagePath) && (docType === 'markdown' || docType === 'code')) {
        try {
          content = fs.readFileSync(node.storagePath, 'utf-8');
        } catch {
          // fallback to contentIndex
        }
      }
    } else {
      // 容错兜底：如果数据库未登记但本地存在物理文件
      const physicalPath = path.join(ENV.KB_DIR, relPath);
      if (fs.existsSync(physicalPath) && (docType === 'markdown' || docType === 'code')) {
        try {
          content = fs.readFileSync(physicalPath, 'utf-8');
        } catch {
          content = `# ${fileName}\n\n*读取磁盘文档发生异常。*\n`;
        }
      } else {
        content = `# ${fileName}\n\n*暂无该文档内容，可通过双栏编辑器进行撰写。*\n`;
      }
    }

    return {
      id: node ? node.id : `doc_${relPath.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      path: relPath,
      type: docType,
      content,
      tags: parsedTags.length > 0 ? parsedTags : [ext, 'knowledge'],
      size: node ? node.size : Buffer.byteLength(content, 'utf-8'),
      updatedAt: node ? node.updatedAt.toISOString() : new Date().toISOString(),
      fileUrl: docType === 'pdf' ? `/storage/${relPath}` : docType === 'image' ? `/storage/${relPath}` : undefined
    };
  }

  /**
   * 保存或更新文档正文
   */
  async saveDocument(relPath: string, content: string, workspaceId?: string) {
    if (!relPath) {
      throw new AppError('保存路径不能为空', 400);
    }

    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    const byteSize = Buffer.byteLength(content, 'utf-8');
    const diskPath = path.join(ENV.KB_DIR, relPath);

    // 确保物理目录存在并写入磁盘
    try {
      const parentDir = path.dirname(diskPath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }
      fs.writeFileSync(diskPath, content, 'utf-8');
    } catch (err: any) {
      console.warn(`[FileService] 写入物理文件告警: ${err.message}`);
    }

    // 查找并更新数据库记录
    let node = await prisma.fileNode.findFirst({
      where: {
        workspaceId: wsId,
        path: relPath
      }
    });

    const now = new Date();
    if (node) {
      node = await prisma.fileNode.update({
        where: { id: node.id },
        data: {
          size: byteSize,
          contentIndex: content,
          updatedAt: now
        }
      });
    } else {
      const fileName = relPath.split('/').pop() || relPath;
      node = await prisma.fileNode.create({
        data: {
          workspaceId: wsId,
          name: fileName,
          path: relPath,
          type: 'markdown',
          size: byteSize,
          storagePath: diskPath,
          contentIndex: content,
          tags: JSON.stringify(['markdown'])
        }
      });
    }

    return {
      path: relPath,
      size: byteSize,
      updatedAt: now.toISOString()
    };
  }

  /**
   * 新建文档或文件节点
   */
  async createFile(dto: CreateFileDTO, workspaceId?: string): Promise<DocumentDetail> {
    if (!dto.name || !dto.name.trim()) {
      throw new AppError('文件名不能为空', 400);
    }

    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    let cleanName = dto.name.trim();
    const type = dto.type || 'markdown';
    if (type === 'markdown' && !cleanName.endsWith('.md')) {
      cleanName += '.md';
    }

    const folder = dto.folder && dto.folder !== '.' ? dto.folder.replace(/^\/+|\/+$/g, '') : '';
    const relPath = folder ? `${folder}/${cleanName}` : cleanName;
    const now = new Date();

    const initialContent =
      dto.content !== undefined
        ? dto.content
        : `# 📝 ${cleanName.replace(/\.md$/, '')}\n\n> 简介：${dto.description || '暂无详细描述'}\n> 创建时间：${now.toISOString().slice(0, 10)}\n\n在此开始撰写正文...\n`;

    const byteSize = Buffer.byteLength(initialContent, 'utf-8');
    const diskPath = path.join(ENV.KB_DIR, relPath);

    // 物理磁盘落地
    try {
      const parentDir = path.dirname(diskPath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }
      fs.writeFileSync(diskPath, initialContent, 'utf-8');
    } catch (err: any) {
      console.warn(`[FileService] 创建物理文件告警: ${err.message}`);
    }

    // 查找父节点 ID
    let parentId: string | null = null;
    if (folder) {
      const parentNode = await prisma.fileNode.findFirst({
        where: {
          workspaceId: wsId,
          path: folder,
          type: 'folder'
        }
      });
      if (parentNode) {
        parentId = parentNode.id;
      }
    }

    // 数据库入库
    const tags = dto.tags && dto.tags.length > 0 ? dto.tags : [type, folder ? folder.split('/')[0] : 'notes'];
    const createdNode = await prisma.fileNode.create({
      data: {
        workspaceId: wsId,
        parentId,
        name: cleanName,
        path: relPath,
        type,
        size: byteSize,
        storagePath: diskPath,
        contentIndex: initialContent,
        tags: JSON.stringify(tags)
      }
    });

    return {
      id: createdNode.id,
      path: relPath,
      type: type as any,
      content: initialContent,
      size: byteSize,
      tags,
      updatedAt: now.toISOString()
    };
  }

  /**
   * 删除文件或节点（保护系统核心规范文件）
   */
  async deleteFile(relPath: string, workspaceId?: string) {
    if (!relPath) {
      throw new AppError('要删除的文件路径不能为空', 400);
    }

    if (relPath === 'INDEX.md' || relPath === 'AGENTS.md') {
      throw new AppError('系统核心根索引与门规文件禁止删除', 403);
    }

    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    const node = await prisma.fileNode.findFirst({
      where: {
        workspaceId: wsId,
        path: relPath
      }
    });

    if (node) {
      await prisma.fileNode.delete({
        where: { id: node.id }
      });

      // 物理删除磁盘文件
      if (node.storagePath && fs.existsSync(node.storagePath)) {
        try {
          fs.unlinkSync(node.storagePath);
        } catch {
          // ignore
        }
      }
    }

    return {
      success: true,
      deletedPath: relPath
    };
  }

  /**
   * 全文检索与模糊匹配
   */
  async searchFiles(keyword: string, workspaceId?: string): Promise<FileNode[]> {
    if (!keyword || !keyword.trim()) {
      return [];
    }

    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    const qLower = keyword.trim().toLowerCase();

    // 查询包含关键字的节点（根据名称、相对路径或 contentIndex）
    const matchedNodes = await prisma.fileNode.findMany({
      where: {
        workspaceId: wsId,
        type: { not: 'folder' },
        OR: [
          { name: { contains: qLower } },
          { path: { contains: qLower } },
          { contentIndex: { contains: qLower } }
        ]
      },
      take: 50
    });

    return matchedNodes.map(item => ({
      id: item.id,
      name: item.name,
      path: item.path,
      type: item.type as any,
      size: item.size,
      updatedAt: item.updatedAt.toISOString(),
      storagePath: item.storagePath
    }));
  }

  /**
   * 获取可选文件夹目录列表
   */
  async getFolderOptions(workspaceId?: string): Promise<string[]> {
    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    const folders = await prisma.fileNode.findMany({
      where: {
        workspaceId: wsId,
        type: 'folder'
      },
      select: { path: true },
      orderBy: { path: 'asc' }
    });

    return folders.map(f => f.path);
  }

  /**
   * 获取 3D 陈列磁带卡片聚合数据
   */
  async getShelfDocuments(workspaceId?: string) {
    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    const files = await prisma.fileNode.findMany({
      where: {
        workspaceId: wsId,
        type: { not: 'folder' }
      },
      orderBy: { updatedAt: 'desc' },
      take: 24
    });

    const palettes = [
      ['#1F3FB0', '#E67E22', '#FDFEFE'],
      ['#2C3E50', '#E74C3C', '#ECF0F1'],
      ['#16A085', '#F39C12', '#2C3E50'],
      ['#8E44AD', '#3498DB', '#ECEFF1'],
      ['#D35400', '#27AE60', '#F4F6F7']
    ];

    return files.map((file, idx) => {
      const ext = path.extname(file.name) || '.md';
      const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
      const palette = palettes[idx % palettes.length];

      return {
        id: idx,
        path: file.path,
        year: file.createdAt.getFullYear(),
        title: cleanTitle,
        jpTitle: idx === 0 ? '知識蓄積' : idx === 1 ? '蜂巣構造' : '技術選定',
        romaji: idx === 0 ? 'Chishiki Chikuseki' : idx === 1 ? 'Hachinosu Kouzou' : 'Gijutsu Sentei',
        category: (file.path.split('/')[0] || 'ROOT').toUpperCase(),
        ext,
        size: `${(file.size / 1024).toFixed(1)} KB`,
        palette,
        accent: palette[1],
        synopsis: (file.contentIndex || '').slice(0, 100).replace(/[#*>\n]/g, ' ').trim() || 'AI 结构化知识归档文档',
        note: `创建于 ${file.createdAt.toISOString().slice(0, 10)}`
      };
    });
  }
}

export const fileService = new FileService();
export default fileService;
