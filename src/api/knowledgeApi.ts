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
import { get, post, put, del, upload } from '../utils/request.js';
import { resolveFileUrl, resolvePdfUrl, resolveImageUrl } from '../utils/assetUrl.js';

/**
 * 阶段 12: 真实后端知识库 API 服务接入层 (KnowledgeApi)
 * 彻底移除假 Mock 依赖，全流程直连真实后端 RESTful 接口
 */

let cachedDefaultWorkspaceId: string | null = null;

/**
 * 获取或缓存默认工作区 ID
 */
async function getDefaultWorkspaceId(): Promise<string> {
  if (cachedDefaultWorkspaceId) return cachedDefaultWorkspaceId;
  try {
    const res = await get('/workspaces/default', {}, { skipToast: true });
    if (res && res.data && res.data.id) {
      cachedDefaultWorkspaceId = res.data.id;
      return cachedDefaultWorkspaceId;
    }
  } catch {
    // 后端若未启动或异常时容错
  }
  return '';
}

export const KnowledgeApi = {
  /**
   * 0. 获取默认工作区
   */
  async getDefaultWorkspace(): Promise<ApiResponse<any>> {
    const res = await get('/workspaces/default');
    if (res.data && res.data.id) {
      cachedDefaultWorkspaceId = res.data.id;
    }
    return res;
  },

  /**
   * 1. 获取标准嵌套目录树 (getDirectoryTree)
   */
  async getDirectoryTree(workspaceId?: string): Promise<ApiResponse<FileNode[]>> {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return get<FileNode[]>('/files/directory-tree', { workspaceId: wsId });
  },

  /**
   * 兼容方法：支持搜索关键词过滤的目录树 (getFileTree)
   */
  async getFileTree(query = '', workspaceId?: string): Promise<ApiResponse<FileNode[]>> {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return get<FileNode[]>('/files/tree', { query, workspaceId: wsId });
  },

  /**
   * 2. 获取文档详情 (getDocumentDetail / getDocument)
   */
  async getDocumentDetail(fileIdOrPath: string, workspaceId?: string): Promise<ApiResponse<DocumentDetail>> {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    const res = await get<DocumentDetail>('/files/document', {
      path: fileIdOrPath,
      workspaceId: wsId
    });

    // 动态校验并补齐静态资源访问链接
    if (res.data) {
      if (res.data.type === 'pdf' && !res.data.fileUrl) {
        res.data.fileUrl = resolvePdfUrl(res.data.path);
      } else if (res.data.type === 'image' && !res.data.fileUrl) {
        res.data.fileUrl = resolveImageUrl(res.data.path);
      }
    }

    return res;
  },

  async getDocument(relPath: string, workspaceId?: string): Promise<ApiResponse<DocumentDetail>> {
    return this.getDocumentDetail(relPath, workspaceId);
  },

  /**
   * 3. 创建目录或文件节点 (createNode)
   */
  async createNode(params: {
    workspaceId?: string;
    parentId?: string | null;
    name: string;
    type?: string;
    content?: string;
    tags?: string[];
    folder?: string;
    description?: string;
  }): Promise<ApiResponse<FileNode>> {
    const wsId = params.workspaceId || (await getDefaultWorkspaceId());
    return post<FileNode>('/files/node', {
      ...params,
      workspaceId: wsId
    });
  },

  /**
   * 兼容方法：新建文档 (createDocument)
   */
  async createDocument(
    folder: string,
    filename: string,
    initialContent = '',
    desc = ''
  ): Promise<ApiResponse<DocumentDetail>> {
    let cleanName = filename.trim();
    if (!cleanName.endsWith('.md')) {
      cleanName += '.md';
    }

    const wsId = await getDefaultWorkspaceId();
    return post<DocumentDetail>('/files/create', {
      folder,
      name: cleanName,
      content: initialContent,
      description: desc,
      type: 'markdown',
      workspaceId: wsId
    });
  },

  /**
   * 4. 更新文件正文内容 (updateFileContent / saveDocument)
   */
  async updateFileContent(
    fileIdOrPath: string,
    data: { content: string; tags?: string[] },
    workspaceId?: string
  ): Promise<ApiResponse<SaveResult>> {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return put<SaveResult>('/files/content', {
      path: fileIdOrPath,
      fileId: fileIdOrPath,
      content: data.content,
      tags: data.tags,
      workspaceId: wsId
    });
  },

  async saveDocument(relPath: string, content: string): Promise<ApiResponse<SaveResult>> {
    return this.updateFileContent(relPath, { content });
  },

  /**
   * 5. 批量上传文件 (uploadFiles)
   */
  async uploadFiles(
    files: File[],
    parentId?: string | null,
    workspaceId?: string
  ): Promise<ApiResponse<FileNode[]>> {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    const formData = new FormData();

    for (const file of files) {
      formData.append('files', file);
    }
    if (wsId) formData.append('workspaceId', wsId);
    if (parentId) formData.append('parentId', parentId);

    return upload<FileNode[]>('/files/upload', formData);
  },

  /**
   * 兼容方法：单文件上传 (uploadFile)
   */
  async uploadFile(file: File, desc = '', tags = ''): Promise<ApiResponse<UploadResult>> {
    const res = await this.uploadFiles([file]);
    const firstNode = res.data && res.data[0];

    const relPath = firstNode ? firstNode.path : file.name;
    const isPdf = file.type === 'application/pdf' || file.name.endsWith('.pdf');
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
   * 6. 删除文件或节点 (deleteNode / deleteDocument)
   */
  async deleteNode(
    fileIdOrPath: string,
    workspaceId?: string
  ): Promise<ApiResponse<{ success: boolean; deletedPath: string }>> {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return del<{ success: boolean; deletedPath: string }>('/files/delete', {
      path: fileIdOrPath,
      fileId: fileIdOrPath,
      workspaceId: wsId
    });
  },

  async deleteDocument(relPath: string): Promise<ApiResponse<{ success: boolean; deletedPath: string }>> {
    return this.deleteNode(relPath);
  },

  /**
   * 7. 全文检索与高亮片段 (searchFiles / search)
   */
  async searchFiles(keyword: string, workspaceId?: string): Promise<ApiResponse<FileNode[]>> {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return get<FileNode[]>('/files/search', {
      keyword,
      workspaceId: wsId
    });
  },

  async search(keyword: string): Promise<ApiResponse<FileNode[]>> {
    return this.searchFiles(keyword);
  },

  /**
   * 8. 获取 3D 弧形陈列卡片列表 (getShelfDocuments)
   */
  async getShelfDocuments(workspaceId?: string): Promise<ApiResponse<ShelfTapeItem[]>> {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return get<ShelfTapeItem[]>('/files/shelf', { workspaceId: wsId });
  },

  /**
   * 9. 一键打包 AI 协作上下文 (packageAiContext)
   */
  async packageAiContext(paths: string[], userPrompt = ''): Promise<ApiResponse<{ context: string }>> {
    const wsId = await getDefaultWorkspaceId();
    return post<{ context: string }>('/chat/package-context', {
      paths,
      userPrompt,
      workspaceId: wsId
    });
  },

  /**
   * 10. 保存 AI 回写草稿至 99_AI_Inbox (saveAiDraft)
   */
  async saveAiDraft(title: string, content: string, model = 'DeepSeek'): Promise<ApiResponse<{ savedPath: string }>> {
    const wsId = await getDefaultWorkspaceId();
    return post<{ savedPath: string }>('/chat/save-draft', {
      title,
      content,
      model,
      workspaceId: wsId
    });
  },

  /**
   * 11. 获取新建文档可选目录列表 (getFolderOptions)
   */
  async getFolderOptions(workspaceId?: string): Promise<ApiResponse<string[]>> {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return get<string[]>('/files/folders', { workspaceId: wsId });
  },

  /**
   * 12. 获取预设提示词芯片 (getAiPrompts)
   */
  async getAiPrompts(): Promise<ApiResponse<AiPromptPreset[]>> {
    return get<AiPromptPreset[]>('/chat/prompts');
  },

  /**
   * 13. 获取历史对话记录 (getAiHistory)
   */
  async getAiHistory(workspaceId?: string): Promise<ApiResponse<AiChatMessage[]>> {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    const res = await get<any[]>('/chat/sessions', { workspaceId: wsId });

    // 格式化对话消息
    let messages: AiChatMessage[] = [];
    if (res.data && Array.isArray(res.data) && res.data.length > 0) {
      const latest = res.data[0];
      if (Array.isArray(latest.messages)) {
        messages = latest.messages;
      }
    }
    return {
      code: 200,
      data: messages,
      message: '获取 AI 历史记录成功'
    };
  }
};

// 挂载至全局 window 对象，保证旧页面原生脚本可直接调用
if (typeof window !== 'undefined') {
  (window as any).KnowledgeApi = KnowledgeApi;
}

export default KnowledgeApi;
