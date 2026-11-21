import { get, post, put, del, upload } from '../utils/request.js';
import { resolveFileUrl, resolvePdfUrl, resolveImageUrl } from '../utils/assetUrl.js';

/**
 * 阶段 12: 真实后端知识库 API 服务接入层 (JavaScript ES Module 版本)
 * 彻底替换假 Mock 模块，直连后端 RESTful API
 */

let cachedDefaultWorkspaceId = null;

async function getDefaultWorkspaceId() {
  if (cachedDefaultWorkspaceId) return cachedDefaultWorkspaceId;
  try {
    const res = await get('/workspaces/default', {}, { skipToast: true });
    if (res && res.data && res.data.id) {
      cachedDefaultWorkspaceId = res.data.id;
      return cachedDefaultWorkspaceId;
    }
  } catch {
    // 忽略异常
  }
  return '';
}

function getNativeDriver() {
  if (typeof window !== 'undefined' && window.StorageDriver) {
    if (window.StorageDriver.mode === 'tauri' || window.StorageDriver.mode === 'fsa') {
      return window.StorageDriver;
    }
  }
  return null;
}

export const KnowledgeApi = {
  /**
   * 0. 获取默认工作区
   */
  async getDefaultWorkspace() {
    const res = await get('/workspaces/default');
    if (res.data && res.data.id) {
      cachedDefaultWorkspaceId = res.data.id;
    }
    return res;
  },

  /**
   * 1. 获取标准嵌套目录树 (getDirectoryTree)
   */
  async getDirectoryTree(workspaceId) {
    const driver = getNativeDriver();
    if (driver) {
      const tree = await driver.getTree();
      return { code: 200, data: tree, message: 'success' };
    }
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return get('/files/directory-tree', { workspaceId: wsId });
  },

  /**
   * 兼容方法：支持搜索关键词过滤的目录树 (getFileTree)
   */
  async getFileTree(query = '', workspaceId) {
    const driver = getNativeDriver();
    if (driver) {
      const tree = await driver.getTree();
      return { code: 200, data: tree, message: 'success' };
    }
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return get('/files/tree', { query, workspaceId: wsId });
  },

  /**
   * 2. 获取文档详情 (getDocumentDetail / getDocument)
   */
  async getDocumentDetail(fileIdOrPath, workspaceId) {
    const driver = getNativeDriver();
    if (driver) {
      const fileRes = await driver.readFile(fileIdOrPath);
      if (!fileRes || !fileRes.success) {
        return { code: 404, message: fileRes?.error || '文件不存在' };
      }
      const isPdf = fileRes.ext === '.pdf';
      const isImg = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico'].includes(fileRes.ext);
      const type = isPdf ? 'pdf' : (isImg ? 'image' : (['.py', '.js', '.ts', '.css', '.html', '.sh', '.json'].includes(fileRes.ext) ? 'code' : 'markdown'));
      return {
        code: 200,
        data: {
          id: fileIdOrPath,
          name: fileRes.name,
          path: fileIdOrPath,
          type,
          content: fileRes.content || '',
          fileUrl: fileRes.url || '',
          size: fileRes.size || 0,
          updatedAt: fileRes.mtime || new Date().toISOString()
        },
        message: 'success'
      };
    }

    const wsId = workspaceId || (await getDefaultWorkspaceId());
    const res = await get('/files/document', {
      path: fileIdOrPath,
      workspaceId: wsId
    });

    if (res.data) {
      if (res.data.type === 'pdf' && !res.data.fileUrl) {
        res.data.fileUrl = resolvePdfUrl(res.data.path);
      } else if (res.data.type === 'image' && !res.data.fileUrl) {
        res.data.fileUrl = resolveImageUrl(res.data.path);
      }
    }

    return res;
  },

  async getDocument(relPath, workspaceId) {
    return this.getDocumentDetail(relPath, workspaceId);
  },

  /**
   * 3. 创建目录或文件节点 (createNode)
   */
  async createNode(params) {
    const wsId = params.workspaceId || (await getDefaultWorkspaceId());
    return post('/files/node', {
      ...params,
      workspaceId: wsId
    });
  },

  /**
   * 兼容方法：新建文档 (createDocument)
   */
  async createDocument(folder, filename, initialContent = '', desc = '') {
    let cleanName = filename.trim();
    if (!cleanName.endsWith('.md')) {
      cleanName += '.md';
    }

    const driver = getNativeDriver();
    if (driver) {
      const targetPath = folder ? `${folder}/${cleanName}` : cleanName;
      const writeRes = await driver.writeFile(targetPath, initialContent);
      if (writeRes && writeRes.success) {
        return { code: 200, data: { path: targetPath, name: cleanName }, message: '创建成功' };
      }
      return { code: 500, message: writeRes?.error || '创建失败' };
    }

    const wsId = await getDefaultWorkspaceId();
    return post('/files/create', {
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
  async updateFileContent(fileIdOrPath, data, workspaceId) {
    const driver = getNativeDriver();
    if (driver) {
      const writeRes = await driver.writeFile(fileIdOrPath, data.content);
      if (writeRes && writeRes.success) {
        return { code: 200, data: { path: fileIdOrPath }, message: '保存成功' };
      }
      return { code: 500, message: writeRes?.error || '保存失败' };
    }

    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return put('/files/content', {
      path: fileIdOrPath,
      fileId: fileIdOrPath,
      content: data.content,
      tags: data.tags,
      workspaceId: wsId
    });
  },

  async saveDocument(relPath, content) {
    return this.updateFileContent(relPath, { content });
  },

  /**
   * 5. 批量上传文件 (uploadFiles)
   */
  async uploadFiles(files, parentId = null, workspaceId) {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    const formData = new FormData();

    for (const file of files) {
      formData.append('files', file);
    }
    if (wsId) formData.append('workspaceId', wsId);
    if (parentId) formData.append('parentId', parentId);

    return upload('/files/upload', formData);
  },

  /**
   * 兼容方法：单文件上传 (uploadFile)
   */
  async uploadFile(file, desc = '', tags = '') {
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
  async deleteNode(fileIdOrPath, workspaceId) {
    const driver = getNativeDriver();
    if (driver) {
      const delRes = await driver.deleteFile(fileIdOrPath);
      if (delRes && delRes.success) {
        return { code: 200, message: '删除成功' };
      }
      return { code: 500, message: delRes?.error || '删除失败' };
    }

    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return del('/files/delete', {
      path: fileIdOrPath,
      fileId: fileIdOrPath,
      workspaceId: wsId
    });
  },

  async deleteDocument(relPath) {
    return this.deleteNode(relPath);
  },

  /**
   * 7. 全文检索 (searchFiles / search)
   */
  async searchFiles(keyword, workspaceId) {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return get('/files/search', {
      keyword,
      workspaceId: wsId
    });
  },

  async search(keyword) {
    return this.searchFiles(keyword);
  },

  /**
   * 8. 获取 3D 弧形陈列列表 (getShelfDocuments)
   */
  async getShelfDocuments(workspaceId) {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return get('/files/shelf', { workspaceId: wsId });
  },

  /**
   * 9. 一键打包 AI 上下文 (packageAiContext)
   */
  async packageAiContext(paths, userPrompt = '') {
    const wsId = await getDefaultWorkspaceId();
    return post('/chat/package-context', {
      paths,
      userPrompt,
      workspaceId: wsId
    });
  },

  /**
   * 10. 保存 AI 回写草稿至 99_AI_Inbox (saveAiDraft)
   */
  async saveAiDraft(title, content, model = 'DeepSeek') {
    const wsId = await getDefaultWorkspaceId();
    return post('/chat/save-draft', {
      title,
      content,
      model,
      workspaceId: wsId
    });
  },

  /**
   * 11. 获取新建文档可选目录列表 (getFolderOptions)
   */
  async getFolderOptions(workspaceId) {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return get('/files/folders', { workspaceId: wsId });
  },

  /**
   * 12. 获取预设提示词芯片 (getAiPrompts)
   */
  async getAiPrompts() {
    return get('/chat/prompts');
  },

  /**
   * 13. 获取历史对话记录 (getAiHistory)
   */
  async getAiHistory(workspaceId) {
    const wsId = workspaceId || (await getDefaultWorkspaceId());
    const res = await get('/chat/sessions', { workspaceId: wsId });

    let messages = [];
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

if (typeof window !== 'undefined') {
  window.KnowledgeApi = KnowledgeApi;
}

export default KnowledgeApi;
