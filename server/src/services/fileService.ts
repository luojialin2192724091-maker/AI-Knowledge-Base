import fs from 'fs';
import path from 'path';
import prisma from '../config/db.js';
import { ENV } from '../config/env.js';
import { FileNode, DocumentDetail } from '../types/knowledge.js';
import { CreateNodeDTO, UpdateFileContentDTO, CreateFileDTO } from '../types/dtos.js';
import { AppError } from '../middlewares/errorHandler.js';
import { assertSafePath } from '../middlewares/pathSecurity.js';
import extractTextFromPdf from '../utils/pdfExtractor.js';
import workspaceService from './workspaceService.js';

export class FileService {
  /**
   * 自动探测文件类型与编程语言
   */
  private detectFileTypeAndLang(filename: string): {
    type: 'folder' | 'markdown' | 'pdf' | 'image' | 'code' | 'other';
    language?: string;
  } {
    const ext = (path.extname(filename) || '').toLowerCase();
    if (!ext) return { type: 'other' };

    if (['.md', '.markdown'].includes(ext)) {
      return { type: 'markdown' };
    }
    if (ext === '.pdf') {
      return { type: 'pdf' };
    }
    if (['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.bmp'].includes(ext)) {
      return { type: 'image' };
    }

    const langMap: Record<string, string> = {
      '.js': 'javascript',
      '.mjs': 'javascript',
      '.cjs': 'javascript',
      '.ts': 'typescript',
      '.tsx': 'typescript',
      '.jsx': 'javascript',
      '.py': 'python',
      '.c': 'c',
      '.cpp': 'cpp',
      '.h': 'c',
      '.hpp': 'cpp',
      '.html': 'html',
      '.htm': 'html',
      '.css': 'css',
      '.scss': 'scss',
      '.json': 'json',
      '.sh': 'bash',
      '.bash': 'bash',
      '.sql': 'sql',
      '.rs': 'rust',
      '.go': 'go',
      '.java': 'java'
    };

    if (langMap[ext]) {
      return { type: 'code', language: langMap[ext] };
    }

    return { type: 'other' };
  }

  /**
   * 确保基础知识库默认种子节点
   */
  async ensureInitialNodes(workspaceId: string): Promise<void> {
    const count = await prisma.fileNode.count({ where: { workspaceId } });
    if (count > 0) return;

    const defaultFolders = [
      '01_Notes_and_Docs',
      '02_Code_and_Snippets',
      '03_Design_and_Mockups',
      '04_PDF_and_References',
      '05_Assets_and_Images',
      '99_AI_Inbox'
    ];

    const wsStorageDir = path.resolve(ENV.STORAGE_DIR, 'workspaces', workspaceId);
    if (!fs.existsSync(wsStorageDir)) {
      fs.mkdirSync(wsStorageDir, { recursive: true });
    }

    for (const folder of defaultFolders) {
      const folderPath = path.resolve(wsStorageDir, folder);
      if (!fs.existsSync(folderPath)) {
        fs.mkdirSync(folderPath, { recursive: true });
      }

      await prisma.fileNode.create({
        data: {
          workspaceId,
          name: folder,
          path: folder,
          type: 'folder',
          size: 0,
          storagePath: folderPath,
          tags: JSON.stringify(['category'])
        }
      });
    }

    // 默认 INDEX.md
    const indexContent = `# 📚 全平台 AI 通用知识库 (AI Universal Knowledge Base)\n\n> 版本：v1.3.0\n> 架构：前后端动静分离 + 三层架构 + 3D 弧形陈列 + 双栏实时工作台\n\n欢迎使用现代化知识库系统。`;
    const indexPath = path.resolve(wsStorageDir, 'INDEX.md');
    fs.writeFileSync(indexPath, indexContent, 'utf-8');

    await prisma.fileNode.create({
      data: {
        workspaceId,
        name: 'INDEX.md',
        path: 'INDEX.md',
        type: 'markdown',
        size: Buffer.byteLength(indexContent, 'utf-8'),
        storagePath: indexPath,
        tags: JSON.stringify(['index', 'core']),
        contentIndex: indexContent
      }
    });

    // 默认 AGENTS.md
    const agentContent = `# 🤖 AI 智能协作与门规约定 (AGENTS.md)\n\n1. 零假死：所有异步交互必须具备非阻塞超时或平滑降级。\n2. 高对比度：必须通过 WCAG AA 标准，拒绝浅灰低对比度。\n3. 动静分离：前端代码与业务附件存储彻底解耦。`;
    const agentPath = path.resolve(wsStorageDir, 'AGENTS.md');
    fs.writeFileSync(agentPath, agentContent, 'utf-8');

    await prisma.fileNode.create({
      data: {
        workspaceId,
        name: 'AGENTS.md',
        path: 'AGENTS.md',
        type: 'markdown',
        size: Buffer.byteLength(agentContent, 'utf-8'),
        storagePath: agentPath,
        tags: JSON.stringify(['rules', 'ai']),
        contentIndex: agentContent
      }
    });
  }

  /**
   * 1. 获取完整目录树 (getDirectoryTree)
   * 从数据库读取所有节点，文件夹排在前面，按名称排序，构建标准嵌套 FileNode[] 树
   */
  async getDirectoryTree(workspaceId?: string): Promise<FileNode[]> {
    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    await this.ensureInitialNodes(wsId);

    const allDbNodes = await prisma.fileNode.findMany({
      where: { workspaceId: wsId }
    });

    // 内存中对节点进行标准化与排序：文件夹优先，同级按名称字母顺序升序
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

    // 递归对每层子节点进行排序（文件夹在前，字母在先）
    const sortNodes = (nodes: FileNode[]) => {
      nodes.sort((a, b) => {
        if (a.type === 'folder' && b.type !== 'folder') return -1;
        if (a.type !== 'folder' && b.type === 'folder') return 1;
        return a.name.localeCompare(b.name, 'zh-CN', { numeric: true });
      });
      for (const node of nodes) {
        if (node.children && node.children.length > 0) {
          sortNodes(node.children);
        }
      }
    };

    sortNodes(rootNodes);
    return rootNodes;
  }

  /**
   * 兼容方法：支持搜索关键词过滤的目录树
   */
  async getFileTree(workspaceId?: string, query = ''): Promise<FileNode[]> {
    const tree = await this.getDirectoryTree(workspaceId);
    if (!query || !query.trim()) return tree;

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

    return filterTree(tree);
  }

  /**
   * 2. 获取文档详情 (getDocumentDetail)
   * 自动识别 type 与 language，文本类返回 content，二进制类拼接返回 fileUrl
   * 支持多租户与越权防线检测 (403/404)
   */
  async getDocumentDetail(fileIdOrPath: string, workspaceId?: string, currentUserId?: string): Promise<DocumentDetail> {
    if (!fileIdOrPath) {
      throw new AppError('文档标识或路径不能为空', 400);
    }

    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    // 1. 越权防线检查：若按 ID 查到属于其它用户的工作区文档，严格阻断并抛出 403
    const nodeById = await prisma.fileNode.findUnique({
      where: { id: fileIdOrPath },
      include: { workspace: true }
    });

    if (nodeById) {
      if (currentUserId && nodeById.workspace.userId !== currentUserId) {
        throw new AppError('无权访问该文档 (越权拦截)', 403);
      }
      if (workspaceId && nodeById.workspaceId !== workspaceId) {
        throw new AppError('无权访问该文档 (跨工作区越权拦截)', 403);
      }
    }

    // 2. 支持同时以 ID 或相对路径查询
    const node = await prisma.fileNode.findFirst({
      where: {
        workspaceId: wsId,
        OR: [{ id: fileIdOrPath }, { path: fileIdOrPath }]
      }
    });

    const isIdQuery = !fileIdOrPath.includes('/') && !fileIdOrPath.includes('.');
    if (!node && isIdQuery) {
      throw new AppError(`目标文档不存在 [${fileIdOrPath}]`, 404);
    }

    const relPath = node ? node.path : fileIdOrPath;
    const fileName = relPath.split('/').pop() || relPath;
    const { type, language } = this.detectFileTypeAndLang(fileName);

    let content: string | undefined = undefined;
    let fileUrl: string | undefined = undefined;
    let parsedTags: string[] = [];

    if (node) {
      try {
        parsedTags = JSON.parse(node.tags || '[]');
      } catch {
        parsedTags = [];
      }
    }

    // 二进制类（PDF / 图片）：构造静态托管访问 URL
    if (type === 'pdf' || type === 'image' || type === 'other') {
      if (node && node.storagePath) {
        // 计算相对于 ENV.STORAGE_DIR 的相对路径
        const relToStorage = path.relative(ENV.STORAGE_DIR, node.storagePath).replace(/\\/g, '/');
        if (!relToStorage.startsWith('..')) {
          fileUrl = `/uploads/${relToStorage}`;
        } else {
          // 位于旧 knowledge_base 目录
          fileUrl = `/uploads/kb/${node.path}`;
        }
      } else {
        fileUrl = `/uploads/workspaces/${wsId}/${relPath}`;
      }
    }

    // 文本类（Markdown / Code）：从磁盘 storagePath 读取 UTF-8 正文
    if (type === 'markdown' || type === 'code') {
      if (node && node.storagePath && fs.existsSync(node.storagePath)) {
        try {
          content = fs.readFileSync(node.storagePath, 'utf-8');
        } catch {
          content = node.contentIndex || '';
        }
      } else if (node && node.contentIndex) {
        content = node.contentIndex;
      } else {
        // 尝试从本地默认路径直接读取
        const fallbackStorage = path.resolve(ENV.STORAGE_DIR, 'workspaces', wsId, relPath);
        const fallbackKb = path.resolve(ENV.KB_DIR, relPath);
        if (fs.existsSync(fallbackStorage)) {
          content = fs.readFileSync(fallbackStorage, 'utf-8');
        } else if (fs.existsSync(fallbackKb)) {
          content = fs.readFileSync(fallbackKb, 'utf-8');
        } else {
          if (!node) {
            throw new AppError(`目标文档不存在 [${relPath}]`, 404);
          }
          content = `# ${fileName}\n\n*暂无该文档内容，可通过双栏编辑器进行撰写。*\n`;
        }
      }
    }

    return {
      id: node ? node.id : `doc_${relPath.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      path: relPath,
      type,
      language,
      content,
      fileUrl,
      tags: parsedTags.length > 0 ? parsedTags : [type],
      size: node ? node.size : content ? Buffer.byteLength(content, 'utf-8') : 0,
      updatedAt: node ? node.updatedAt.toISOString() : new Date().toISOString()
    };
  }

  /**
   * 3. 在磁盘与数据库创建对应目录或文件 (createNode)
   */
  async createNode(dto: CreateNodeDTO): Promise<FileNode> {
    if (!dto.name || !dto.name.trim()) {
      throw new AppError('节点名称不能为空', 400);
    }

    let wsId = dto.workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    const cleanName = dto.name.trim();
    let parentPath = '';
    let parentId = dto.parentId || null;

    // 如果通过 folder 传参，查找或创建父文件夹
    if (!parentId && dto.folder && dto.folder !== '.' && dto.folder !== '/') {
      const folderRel = dto.folder.replace(/^\/+|\/+$/g, '');
      const parentNode = await prisma.fileNode.findFirst({
        where: { workspaceId: wsId, path: folderRel, type: 'folder' }
      });
      if (parentNode) {
        parentId = parentNode.id;
        parentPath = parentNode.path;
      } else {
        parentPath = folderRel;
      }
    } else if (parentId) {
      const pNode = await prisma.fileNode.findUnique({ where: { id: parentId } });
      if (!pNode) {
        throw new AppError(`指定的父目录节点不存在 [${parentId}]`, 404);
      }
      if (pNode.type !== 'folder') {
        throw new AppError('父节点必须是文件夹类型', 400);
      }
      parentPath = pNode.path;
    }

    const relPath = parentPath ? `${parentPath}/${cleanName}` : cleanName;
    const wsStorageDir = path.resolve(ENV.STORAGE_DIR, 'workspaces', wsId);
    const diskPath = assertSafePath(path.resolve(wsStorageDir, relPath), ENV.STORAGE_DIR);

    // 自动判定类型
    let nodeType = dto.type;
    if (!nodeType) {
      nodeType = this.detectFileTypeAndLang(cleanName).type;
    }

    const now = new Date();
    let size = 0;
    let contentIndex: string | null = null;

    if (nodeType === 'folder') {
      if (!fs.existsSync(diskPath)) {
        fs.mkdirSync(diskPath, { recursive: true });
      }
    } else {
      // 文件类型，创建父级目录并写入内容
      const parentDir = path.dirname(diskPath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }

      const initialContent =
        dto.content !== undefined
          ? dto.content
          : `# 📝 ${cleanName.replace(/\.[^/.]+$/, '')}\n\n> 简介：${dto.description || '暂无详细描述'}\n> 创建时间：${now.toISOString().slice(0, 10)}\n\n在此开始撰写正文...\n`;

      fs.writeFileSync(diskPath, initialContent, 'utf-8');
      size = Buffer.byteLength(initialContent, 'utf-8');
      contentIndex = initialContent;
    }

    const tags = dto.tags && dto.tags.length > 0 ? dto.tags : [nodeType];

    const created = await prisma.fileNode.create({
      data: {
        workspaceId: wsId,
        parentId,
        name: cleanName,
        path: relPath,
        type: nodeType,
        size,
        storagePath: diskPath,
        contentIndex,
        tags: JSON.stringify(tags)
      }
    });

    return {
      id: created.id,
      name: created.name,
      path: created.path,
      type: created.type as any,
      size: created.size,
      updatedAt: created.updatedAt.toISOString(),
      tags,
      storagePath: created.storagePath,
      children: created.type === 'folder' ? [] : undefined
    };
  }

  /**
   * 兼容方法：createFile
   */
  async createFile(dto: CreateFileDTO, workspaceId?: string): Promise<DocumentDetail> {
    const node = await this.createNode({
      ...dto,
      workspaceId
    });
    return this.getDocumentDetail(node.id, workspaceId);
  }

  /**
   * 4. 更新文件内容与元数据 (updateFileContent)
   * 写入磁盘物理文件，同步更新 size、tags、contentIndex 与 updatedAt
   */
  async updateFileContent(
    fileIdOrPath: string,
    dto: UpdateFileContentDTO,
    workspaceId?: string
  ): Promise<{ id: string; path: string; size: number; updatedAt: string; tags: string[] }> {
    if (!fileIdOrPath) {
      throw new AppError('文件标识或路径不能为空', 400);
    }

    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    const node = await prisma.fileNode.findFirst({
      where: {
        workspaceId: wsId,
        OR: [{ id: fileIdOrPath }, { path: fileIdOrPath }]
      }
    });

    if (!node) {
      throw new AppError(`文件不存在或已被删除 [${fileIdOrPath}]`, 404);
    }

    if (node.type === 'folder') {
      throw new AppError('目标节点为文件夹，无法直接更新正文内容', 400);
    }

    const byteSize = Buffer.byteLength(dto.content, 'utf-8');
    const diskPath = assertSafePath(node.storagePath, ENV.STORAGE_DIR);

    // 确保父目录存在并写入物理磁盘
    try {
      const parentDir = path.dirname(diskPath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }
      fs.writeFileSync(diskPath, dto.content, 'utf-8');
    } catch (err: any) {
      console.warn(`[FileService] 写入物理文件告警: ${err.message}`);
    }

    const now = new Date();
    const updatedTags = dto.tags && dto.tags.length > 0 ? JSON.stringify(dto.tags) : node.tags;

    const updated = await prisma.fileNode.update({
      where: { id: node.id },
      data: {
        size: byteSize,
        contentIndex: dto.content,
        tags: updatedTags,
        updatedAt: now
      }
    });

    let tagsList: string[] = [];
    try {
      tagsList = JSON.parse(updated.tags || '[]');
    } catch {
      tagsList = [];
    }

    return {
      id: updated.id,
      path: updated.path,
      size: byteSize,
      updatedAt: now.toISOString(),
      tags: tagsList
    };
  }

  /**
   * 兼容方法：saveDocument
   */
  async saveDocument(relPath: string, content: string, workspaceId?: string) {
    return this.updateFileContent(relPath, { content }, workspaceId);
  }

  /**
   * 5. 文件批量上传与自动索引解析 (uploadFiles)
   * 存入 server/storage/workspaces/<workspaceId>/，防止重名与乱码，解析 PDF/MD/代码存入 contentIndex
   */
  async uploadFiles(
    workspaceId: string,
    parentId?: string | null,
    files?: Express.Multer.File[]
  ): Promise<FileNode[]> {
    if (!files || files.length === 0) {
      throw new AppError('请至少选择一个上传文件', 400);
    }

    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    let parentRelPath = '';
    if (parentId) {
      const parentNode = await prisma.fileNode.findUnique({ where: { id: parentId } });
      if (parentNode && parentNode.type === 'folder') {
        parentRelPath = parentNode.path;
      }
    }

    const wsStorageDir = path.resolve(ENV.STORAGE_DIR, 'workspaces', wsId);
    const targetFolderDir = parentRelPath
      ? path.resolve(wsStorageDir, parentRelPath)
      : wsStorageDir;

    if (!fs.existsSync(targetFolderDir)) {
      fs.mkdirSync(targetFolderDir, { recursive: true });
    }

    const createdNodes: FileNode[] = [];

    for (const file of files) {
      // 1. 修复中文/Unicode 文件名在 multipart 传输中的编码乱码问题
      let rawName = file.originalname;
      try {
        const decoded = Buffer.from(file.originalname, 'latin1').toString('utf8');
        if (!decoded.includes('')) {
          rawName = decoded;
        }
      } catch {
        rawName = file.originalname;
      }

      const cleanFileName = path.basename(rawName);
      const ext = path.extname(cleanFileName);
      const baseName = path.basename(cleanFileName, ext);

      // 2. 防重名策略：如果同名文件已存在，追加时间戳后缀
      let finalFileName = cleanFileName;
      let diskTarget = path.resolve(targetFolderDir, finalFileName);
      let counter = 1;
      while (fs.existsSync(diskTarget)) {
        finalFileName = `${baseName}_${Date.now()}_${counter}${ext}`;
        diskTarget = path.resolve(targetFolderDir, finalFileName);
        counter++;
      }

      // 安全校验防穿越
      assertSafePath(diskTarget, ENV.STORAGE_DIR);

      // 3. 落盘写入文件
      fs.writeFileSync(diskTarget, file.buffer);

      // 4. 类型识别与纯文本解析
      const { type } = this.detectFileTypeAndLang(finalFileName);
      let contentIndex: string | null = null;

      if (type === 'markdown' || type === 'code') {
        contentIndex = file.buffer.toString('utf-8');
      } else if (type === 'pdf') {
        // 轻量提取 PDF 纯文本索引
        const pdfText = await extractTextFromPdf(file.buffer);
        contentIndex = pdfText || `[PDF 文件: ${finalFileName}]`;
      } else if (type === 'image') {
        contentIndex = `[图片素材: ${finalFileName}]`;
      }

      const nodeRelPath = parentRelPath ? `${parentRelPath}/${finalFileName}` : finalFileName;
      const tags = [type, ext.replace('.', '')].filter(Boolean);

      const created = await prisma.fileNode.create({
        data: {
          workspaceId: wsId,
          parentId: parentId || null,
          name: finalFileName,
          path: nodeRelPath,
          type,
          size: file.size,
          storagePath: diskTarget,
          contentIndex,
          tags: JSON.stringify(tags)
        }
      });

      createdNodes.push({
        id: created.id,
        name: created.name,
        path: created.path,
        type: created.type as any,
        size: created.size,
        updatedAt: created.updatedAt.toISOString(),
        storagePath: created.storagePath,
        tags
      });
    }

    return createdNodes;
  }

  /**
   * 6. 递归删除节点与物理文件 (deleteNode)
   */
  async deleteNode(fileIdOrPath: string, workspaceId?: string): Promise<{ success: boolean; deletedId: string; deletedPath: string }> {
    if (!fileIdOrPath) {
      throw new AppError('要删除的文件标识或路径不能为空', 400);
    }

    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    const node = await prisma.fileNode.findFirst({
      where: {
        workspaceId: wsId,
        OR: [{ id: fileIdOrPath }, { path: fileIdOrPath }]
      }
    });

    if (!node) {
      throw new AppError(`目标节点不存在或已被删除 [${fileIdOrPath}]`, 404);
    }

    // 系统门规文件安全保护
    if (node.path === 'INDEX.md' || node.path === 'AGENTS.md') {
      throw new AppError('系统核心根索引与门规文件禁止删除', 403);
    }

    // 递归安全删除物理磁盘文件/文件夹
    if (node.storagePath && fs.existsSync(node.storagePath)) {
      try {
        if (node.type === 'folder') {
          fs.rmSync(node.storagePath, { recursive: true, force: true });
        } else {
          fs.unlinkSync(node.storagePath);
        }
      } catch (err: any) {
        console.warn(`[FileService] 删除磁盘物理文件告警: ${err.message}`);
      }
    }

    // Prisma 数据库级联删除记录（外键关联配置了 onDelete: Cascade）
    await prisma.fileNode.delete({
      where: { id: node.id }
    });

    return {
      success: true,
      deletedId: node.id,
      deletedPath: node.path
    };
  }

  /**
   * 兼容方法：deleteFile
   */
  async deleteFile(relPath: string, workspaceId?: string) {
    return this.deleteNode(relPath, workspaceId);
  }

  /**
   * 7. 全文检索与高亮片段生成 (searchFiles)
   * 支持 name、tags、contentIndex 不区分大小写匹配，并返回包含关键词前后 50 个字符的 snippet
   */
  async searchFiles(workspaceId: string, keyword: string): Promise<Array<FileNode & { snippet: string }>> {
    if (!keyword || !keyword.trim()) {
      return [];
    }

    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    const qLower = keyword.trim().toLowerCase();

    // 检索满足条件的所有非目录节点
    const matched = await prisma.fileNode.findMany({
      where: {
        workspaceId: wsId,
        type: { not: 'folder' },
        OR: [
          { name: { contains: qLower } },
          { path: { contains: qLower } },
          { tags: { contains: qLower } },
          { contentIndex: { contains: qLower } }
        ]
      },
      take: 60
    });

    return matched.map(item => {
      let snippet = '';
      const text = item.contentIndex || '';
      const textLower = text.toLowerCase();
      const idx = textLower.indexOf(qLower);

      if (idx !== -1) {
        const start = Math.max(0, idx - 50);
        const end = Math.min(text.length, idx + qLower.length + 50);
        const excerpt = text.slice(start, end).replace(/[\r\n\t]+/g, ' ');
        snippet = `${start > 0 ? '...' : ''}${excerpt}${end < text.length ? '...' : ''}`;
      } else if (item.name.toLowerCase().includes(qLower)) {
        snippet = `[文件名匹配] ${item.name}`;
      } else {
        snippet = `[标签匹配] ${item.tags}`;
      }

      let parsedTags: string[] = [];
      try {
        parsedTags = JSON.parse(item.tags || '[]');
      } catch {
        parsedTags = [];
      }

      return {
        id: item.id,
        name: item.name,
        path: item.path,
        type: item.type as any,
        size: item.size,
        updatedAt: item.updatedAt.toISOString(),
        storagePath: item.storagePath,
        tags: parsedTags,
        snippet
      };
    });
  }

  /**
   * 获取可选文件夹列表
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
