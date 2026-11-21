import {
  ApiResponse,
  FileNode,
  DocumentDetail,
  ShelfTapeItem,
  AiChatMessage,
  AiPromptPreset,
  UploadResult,
  SaveResult
} from '../types/knowledge.js';
import {
  MOCK_FILE_TREE,
  MOCK_DOCUMENT_DETAILS,
  MOCK_SHELF_ITEMS,
  MOCK_AI_PROMPTS,
  MOCK_AI_HISTORY,
  MOCK_FOLDER_OPTIONS
} from '../mock/knowledgeMock.js';
import { resolveFileUrl, resolvePdfUrl, resolveImageUrl } from '../utils/assetUrl.js';

/**
 * 模拟异步网络延迟
 * @param ms 延迟毫秒数
 */
const delay = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/**
 * 内部状态存储（在内存中保存操作变动，保持纯前端会话期间数据一致）
 */
let fileTreeState: FileNode[] = JSON.parse(JSON.stringify(MOCK_FILE_TREE));
const documentDetailsState: Record<string, DocumentDetail> = JSON.parse(JSON.stringify(MOCK_DOCUMENT_DETAILS));
let shelfItemsState: ShelfTapeItem[] = JSON.parse(JSON.stringify(MOCK_SHELF_ITEMS));
let aiHistoryState: AiChatMessage[] = JSON.parse(JSON.stringify(MOCK_AI_HISTORY));

/**
 * 递归扁平化查找所有文件节点
 */
function flattenNodes(nodes: FileNode[], result: FileNode[] = []): FileNode[] {
  for (const node of nodes) {
    if (node.type !== 'folder') {
      result.push(node);
    }
    if (node.children && node.children.length > 0) {
      flattenNodes(node.children, result);
    }
  }
  return result;
}

/**
 * 递归在目录树中移除指定路径的节点
 */
function removeNodeByPath(nodes: FileNode[], targetPath: string): boolean {
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].path === targetPath) {
      nodes.splice(i, 1);
      return true;
    }
    if (nodes[i].children && nodes[i].children!.length > 0) {
      const removed = removeNodeByPath(nodes[i].children!, targetPath);
      if (removed) return true;
    }
  }
  return false;
}

/**
 * 递归在指定目录路径下插入新文件节点
 */
function insertNodeToFolder(nodes: FileNode[], folderPath: string, newNode: FileNode): boolean {
  if (!folderPath || folderPath === '.' || folderPath === '/') {
    nodes.unshift(newNode);
    return true;
  }
  for (const node of nodes) {
    if (node.path === folderPath && node.type === 'folder') {
      if (!node.children) node.children = [];
      node.children.unshift(newNode);
      return true;
    }
    if (node.children && node.children.length > 0) {
      const inserted = insertNodeToFolder(node.children, folderPath, newNode);
      if (inserted) return true;
    }
  }
  return false;
}

/**
 * 统一数据访问服务层 (KnowledgeApi)
 * UI 组件唯一允许调用的数据接口，严禁直接引用 Mock 数据
 */
export const KnowledgeApi = {
  /**
   * 1. 异步获取完整文件目录树
   */
  async getFileTree(query = ''): Promise<ApiResponse<FileNode[]>> {
    await delay(120);

    // 如果指定了关键字，进行递归节点过滤
    if (query && query.trim()) {
      const qLower = query.trim().toLowerCase();
      const filterTree = (nodes: FileNode[]): FileNode[] => {
        const matched: FileNode[] = [];
        for (const node of nodes) {
          if (node.type === 'folder') {
            const matchedChildren = node.children ? filterTree(node.children) : [];
            if (matchedChildren.length > 0 || node.name.toLowerCase().includes(qLower)) {
              matched.push({
                ...node,
                children: matchedChildren
              });
            }
          } else {
            if (node.name.toLowerCase().includes(qLower) || node.path.toLowerCase().includes(qLower)) {
              matched.push(node);
            }
          }
        }
        return matched;
      };

      return {
        code: 200,
        data: filterTree(fileTreeState),
        message: '过滤目录树成功'
      };
    }

    return {
      code: 200,
      data: JSON.parse(JSON.stringify(fileTreeState)),
      message: '获取目录树成功'
    };
  },

  /**
   * 2. 异步获取指定相对路径的文档详情
   */
  async getDocument(relPath: string): Promise<ApiResponse<DocumentDetail>> {
    await delay(100);

    if (!relPath) {
      return {
        code: 400,
        data: null as any,
        message: '文档路径不能为空'
      };
    }

    // 检查模拟状态库
    let doc = documentDetailsState[relPath];
    if (!doc) {
      // 动态合成文档详情（兜底保证稳定性）
      const fileName = relPath.split('/').pop() || relPath;
      const ext = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : 'md';
      let docType: DocumentDetail['type'] = 'markdown';
      if (ext === 'pdf') docType = 'pdf';
      else if (['png', 'jpg', 'jpeg', 'gif', 'svg'].includes(ext)) docType = 'image';
      else if (['js', 'ts', 'py', 'css', 'html', 'json', 'sh'].includes(ext)) docType = 'code';

      doc = {
        id: `doc_${relPath.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        path: relPath,
        type: docType,
        tags: [ext, 'knowledge'],
        size: 1024,
        fileUrl: docType === 'pdf' ? resolvePdfUrl(relPath) : docType === 'image' ? resolveImageUrl(relPath) : undefined,
        updatedAt: new Date().toISOString(),
        content: `# ${fileName}\n\n*暂无该文档的本地预设缓存，可通过双栏编辑器录入内容。*\n`
      };
      documentDetailsState[relPath] = doc;
    } else {
      if (doc.type === 'pdf' && !doc.fileUrl) {
        doc.fileUrl = resolvePdfUrl(doc.path);
      } else if (doc.type === 'image' && !doc.fileUrl) {
        doc.fileUrl = resolveImageUrl(doc.path);
      }
    }

    return {
      code: 200,
      data: JSON.parse(JSON.stringify(doc)),
      message: '获取文档详情成功'
    };
  },

  /**
   * 3. 异步保存或更新文档内容
   */
  async saveDocument(relPath: string, content: string): Promise<ApiResponse<SaveResult>> {
    await delay(160);

    if (!relPath) {
      return {
        code: 400,
        data: null as any,
        message: '保存路径不能为空'
      };
    }

    const nowIso = new Date().toISOString();
    const byteSize = new Blob([content]).size;

    let doc = documentDetailsState[relPath];
    if (doc) {
      doc.content = content;
      doc.size = byteSize;
      doc.updatedAt = nowIso;
    } else {
      const fileName = relPath.split('/').pop() || relPath;
      doc = {
        id: `doc_${relPath.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        path: relPath,
        type: 'markdown',
        content,
        size: byteSize,
        tags: ['markdown'],
        updatedAt: nowIso
      };
      documentDetailsState[relPath] = doc;
    }

    // 更新文件树中对应节点大小与修改时间
    const allNodes = flattenNodes(fileTreeState);
    const targetNode = allNodes.find(n => n.path === relPath);
    if (targetNode) {
      targetNode.size = byteSize;
      targetNode.updatedAt = nowIso;
    }

    return {
      code: 200,
      data: {
        path: relPath,
        size: byteSize,
        updatedAt: nowIso
      },
      message: '文档保存成功'
    };
  },

  /**
   * 4. 异步新建文档
   */
  async createDocument(folder: string, filename: string, initialContent = '', desc = ''): Promise<ApiResponse<DocumentDetail>> {
    await delay(180);

    let cleanName = filename.trim();
    if (!cleanName.endsWith('.md')) {
      cleanName += '.md';
    }

    const relPath = folder && folder !== '.' ? `${folder}/${cleanName}` : cleanName;
    const nowIso = new Date().toISOString();

    const defaultContent = initialContent || `# 📝 ${cleanName.replace(/\.md$/, '')}\n\n> 简介：${desc || '暂无详细描述'}\n> 创建时间：${nowIso.slice(0, 10)}\n\n在此开始撰写正文...\n`;
    const byteSize = new Blob([defaultContent]).size;

    const newDoc: DocumentDetail = {
      id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      path: relPath,
      type: 'markdown',
      content: defaultContent,
      size: byteSize,
      tags: ['markdown', folder.split('/')[0] || 'notes'],
      updatedAt: nowIso
    };

    documentDetailsState[relPath] = newDoc;

    const newNode: FileNode = {
      id: `node_${Date.now()}`,
      name: cleanName,
      path: relPath,
      type: 'markdown',
      size: byteSize,
      updatedAt: nowIso
    };

    const inserted = insertNodeToFolder(fileTreeState, folder, newNode);
    if (!inserted) {
      fileTreeState.unshift(newNode);
    }

    // 同步加入 3D 陈列头条
    const newShelfItem: ShelfTapeItem = {
      id: shelfItemsState.length,
      path: relPath,
      year: new Date().getFullYear(),
      title: cleanName.replace(/\.md$/, ''),
      jpTitle: '新規',
      romaji: 'Shinki',
      category: folder.toUpperCase() || 'ROOT',
      ext: '.md',
      size: `${(byteSize / 1024).toFixed(1)} KB`,
      palette: ["#1F3FB0", "#E67E22", "#FDFEFE"],
      accent: "#3498DB",
      synopsis: desc || defaultContent.slice(0, 80),
      note: '刚刚由用户在工作台中新建并创建索引。'
    };
    shelfItemsState.unshift(newShelfItem);

    return {
      code: 200,
      data: newDoc,
      message: '文档创建成功'
    };
  },

  /**
   * 5. 异步删除文档
   */
  async deleteDocument(relPath: string): Promise<ApiResponse<{ success: boolean; deletedPath: string }>> {
    await delay(150);

    if (relPath === 'INDEX.md' || relPath === 'AGENTS.md') {
      return {
        code: 403,
        data: { success: false, deletedPath: relPath },
        message: '系统核心根索引与门规文件禁止删除'
      };
    }

    delete documentDetailsState[relPath];
    removeNodeByPath(fileTreeState, relPath);
    shelfItemsState = shelfItemsState.filter(item => item.path !== relPath);

    return {
      code: 200,
      data: { success: true, deletedPath: relPath },
      message: '文档已安全删除'
    };
  },

  /**
   * 6. 全文检索与模糊搜索
   */
  async search(keyword: string): Promise<ApiResponse<FileNode[]>> {
    await delay(120);

    if (!keyword || !keyword.trim()) {
      return {
        code: 200,
        data: [],
        message: '请输入有效搜索关键词'
      };
    }

    const qLower = keyword.trim().toLowerCase();
    const allFiles = flattenNodes(fileTreeState);

    const results = allFiles.filter(file => {
      // 匹配名称或路径
      if (file.name.toLowerCase().includes(qLower) || file.path.toLowerCase().includes(qLower)) {
        return true;
      }
      // 匹配正文内容
      const detail = documentDetailsState[file.path];
      if (detail && detail.content && detail.content.toLowerCase().includes(qLower)) {
        return true;
      }
      return false;
    });

    return {
      code: 200,
      data: results,
      message: `检索完成，共找到 ${results.length} 篇相关文档`
    };
  },

  /**
   * 7. 上传图片或 PDF 文件
   */
  async uploadFile(file: File, desc = '', tags = ''): Promise<ApiResponse<UploadResult>> {
    await delay(250);

    const isPdf = file.type === 'application/pdf' || file.name.endsWith('.pdf');
    const folder = isPdf ? '04_PDF_and_References/raw_pdfs' : '05_Assets_and_Images/2026-11';
    const relPath = `${folder}/${file.name}`;
    const nowIso = new Date().toISOString();

    const newNode: FileNode = {
      id: `upload_${Date.now()}`,
      name: file.name,
      path: relPath,
      type: isPdf ? 'pdf' : 'image',
      size: file.size,
      updatedAt: nowIso
    };

    insertNodeToFolder(fileTreeState, folder, newNode);

    const fileUrl = isPdf ? resolvePdfUrl(relPath) : resolveImageUrl(relPath);
    const markdownSnippet = isPdf
      ? `\n[📄 查看原始文献: ${file.name}](${fileUrl})\n`
      : `\n![${desc || file.name}](${fileUrl})\n`;

    return {
      code: 200,
      data: {
        path: relPath,
        markdownSnippet,
        size: file.size,
        filename: file.name
      },
      message: '文件上传并登记索引成功'
    };
  },

  /**
   * 8. 获取 3D 弧形陈列磁带列表
   */
  async getShelfDocuments(): Promise<ApiResponse<ShelfTapeItem[]>> {
    await delay(100);
    return {
      code: 200,
      data: JSON.parse(JSON.stringify(shelfItemsState)),
      message: '获取 3D 陈列磁带列表成功'
    };
  },

  /**
   * 9. 一键打包 AI 协作上下文 (Package Context)
   */
  async packageAiContext(paths: string[], userPrompt = ''): Promise<ApiResponse<{ context: string }>> {
    await delay(140);

    const agentDoc = documentDetailsState['AGENTS.md'];
    const agentRules = agentDoc ? agentDoc.content : '# AGENTS.md 协作规范\n保持代码严谨、零假死、高对比度。\n';

    let docsSection = '';
    for (const p of paths) {
      const doc = documentDetailsState[p];
      if (doc && doc.content) {
        docsSection += `\n--- START OF FILE: ${p} ---\n${doc.content}\n--- END OF FILE: ${p} ---\n`;
      }
    }

    const packaged = `## 🤖 AI 知识库协作标准上下文 (AI Bridge Context)\n\n### 1. 全局架构与门规约定\n${agentRules}\n\n### 2. 待参考知识库文档内容\n${docsSection}\n\n### 3. 用户指令提示词\n${userPrompt || '请根据上述知识库内容进行润色和提炼'}\n`;

    return {
      code: 200,
      data: { context: packaged },
      message: 'AI 上下文打包封装完成'
    };
  },

  /**
   * 10. 保存 AI 回写草稿至 99_AI_Inbox
   */
  async saveAiDraft(title: string, content: string, model = 'DeepSeek'): Promise<ApiResponse<{ savedPath: string }>> {
    await delay(180);

    const safeTitle = (title || 'AI_Draft').replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '_');
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const filename = `${dateStr}_${safeTitle}.md`;
    const folder = '99_AI_Inbox/new_drafts';
    const relPath = `${folder}/${filename}`;

    const draftContent = `# 💡 ${title || 'AI 回写草稿'}\n\n> 来源模型: ${model}\n> 入库时间: ${now.toLocaleString()}\n\n---\n\n${content}\n`;

    await this.createDocument(folder, filename, draftContent, `AI 模型 ${model} 自动生成的草稿内容`);

    return {
      code: 200,
      data: { savedPath: relPath },
      message: `已成功保存至草稿箱: ${relPath}`
    };
  },

  /**
   * 11. 获取新建文档可选目录列表
   */
  async getFolderOptions(): Promise<ApiResponse<string[]>> {
    await delay(50);
    return {
      code: 200,
      data: [...MOCK_FOLDER_OPTIONS],
      message: '获取目录选项列表成功'
    };
  },

  /**
   * 12. 获取 AI 预设指令芯片
   */
  async getAiPrompts(): Promise<ApiResponse<AiPromptPreset[]>> {
    await delay(50);
    return {
      code: 200,
      data: [...MOCK_AI_PROMPTS],
      message: '获取预设提示词芯片成功'
    };
  },

  /**
   * 13. 获取历史对话与审计记录
   */
  async getAiHistory(): Promise<ApiResponse<AiChatMessage[]>> {
    await delay(80);
    return {
      code: 200,
      data: [...aiHistoryState],
      message: '获取 AI 历史对话记录成功'
    };
  }
};
