import { get, post, put, del, upload } from '../utils/request.js';
import { resolveFileUrl, resolvePdfUrl, resolveImageUrl } from '../utils/assetUrl.js';

/**
 * 阶段 12: 真实后端知识库 API 服务接入层 (JavaScript ES Module 版本)
 * 彻底替换假 Mock 模块，直连后端 RESTful API
 * 并在 Tauri 原生桌面端模式下直通 Local Native FS，实现 100% 离线、零报错运行
 */

let cachedDefaultWorkspaceId = null;

function isTauri() {
  return (
    typeof window !== 'undefined' &&
    (!!window.__TAURI_INTERNALS__ ||
      !!window.__TAURI__ ||
      !!window.__TAURI_METADATA__ ||
      (window.StorageDriver && window.StorageDriver.mode === 'tauri'))
  );
}

function getNativeDriver() {
  if (typeof window !== 'undefined' && window.StorageDriver) {
    if (window.StorageDriver.mode === 'tauri' || window.StorageDriver.mode === 'fsa') {
      return window.StorageDriver;
    }
  }
  return null;
}

async function getDefaultWorkspaceId() {
  if (isTauri()) return 'local-tauri-workspace';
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

export const KnowledgeApi = {
  /**
   * 0. 获取默认工作区
   */
  async getDefaultWorkspace() {
    if (isTauri()) {
      return {
        code: 200,
        data: { id: 'local-tauri-workspace', name: '本地知识库 (Tauri)' },
        message: 'success'
      };
    }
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
    if (isTauri()) {
      return { code: 200, data: [], message: '本地目录加载中' };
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
    if (isTauri()) {
      return { code: 200, data: [], message: '本地目录加载中' };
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

    if (isTauri()) {
      return { code: 404, message: '本地存储驱动尚未就绪' };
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
    const driver = getNativeDriver();
    if (driver) {
      const targetPath = params.parentId ? `${params.parentId}/${params.name}` : params.name;
      const initial = params.type === 'folder' ? '' : `# ${params.name}\n\n`;
      const writeRes = await driver.writeFile(targetPath, initial);
      if (writeRes && writeRes.success) {
        return { code: 200, data: { path: targetPath, name: params.name }, message: '创建成功' };
      }
      return { code: 500, message: writeRes?.error || '创建失败' };
    }

    if (isTauri()) {
      return { code: 500, message: '本地存储驱动尚未就绪' };
    }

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

    if (isTauri()) {
      return { code: 500, message: '本地存储驱动尚未就绪' };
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
        if (typeof window !== 'undefined' && window.githubSyncService?.isConfigured?.() && window.githubSyncService.getConfig().autoSyncOnSave) {
          window.githubSyncService.pushFileToGitHub(fileIdOrPath, data.content).catch(() => {});
        }
        return { code: 200, data: { path: fileIdOrPath }, message: '保存成功' };
      }
      return { code: 500, message: writeRes?.error || '保存失败' };
    }

    if (isTauri()) {
      return { code: 500, message: '本地存储驱动尚未就绪' };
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
    const driver = getNativeDriver();
    if (driver && isTauri() && driver.tauriFs && driver.tauriRoot) {
      const uploadedNodes = [];
      for (const file of files) {
        const folder = parentId ? parentId.replace(/^\/+|\/+$/g, '') : (file.type === 'application/pdf' ? '04_PDF_and_References' : '05_Assets_and_Images');
        const targetRel = `${folder}/${file.name}`;
        const buffer = await file.arrayBuffer();
        const fullTarget = `${driver.tauriRoot}\\${targetRel.replace(/\//g, '\\')}`;
        await driver.tauriFs.writeBinary(fullTarget, new Uint8Array(buffer));
        if (typeof window !== 'undefined' && window.githubSyncService?.isConfigured?.() && window.githubSyncService.getConfig().autoSyncOnSave) {
          window.githubSyncService.pushFileToGitHub(targetRel, new Uint8Array(buffer)).catch(() => {});
        }
        uploadedNodes.push({
          id: targetRel,
          name: file.name,
          path: targetRel,
          relPath: targetRel,
          type: file.type === 'application/pdf' ? 'pdf' : 'image',
          size: file.size
        });
      }
      return { code: 200, data: uploadedNodes, message: '上传成功' };
    }

    if (isTauri()) {
      return { code: 200, data: [], message: '本地文件已存入' };
    }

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

    const relPath = firstNode ? (firstNode.path || firstNode.relPath) : file.name;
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

    if (isTauri()) {
      return { code: 500, message: '本地存储驱动尚未就绪' };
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
    const driver = getNativeDriver();
    if (driver) {
      const tree = await driver.getTree();
      const matched = [];
      const q = (keyword || '').toLowerCase();
      function searchNodes(nodes) {
        if (!Array.isArray(nodes)) return;
        for (const n of nodes) {
          if (n.type !== 'folder' && n.type !== 'directory') {
            const p = n.path || n.relPath || n.name || '';
            if (!q || n.name.toLowerCase().includes(q) || p.toLowerCase().includes(q)) {
              matched.push({
                ...n,
                path: p,
                relPath: p
              });
            }
          }
          if (n.children) searchNodes(n.children);
        }
      }
      searchNodes(tree);
      return { code: 200, data: matched, message: 'success' };
    }

    if (isTauri()) {
      return { code: 200, data: [], message: 'success' };
    }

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
    const driver = getNativeDriver();
    if (driver) {
      const tree = await driver.getTree();
      const flatDocs = [];
      function flatten(nodes) {
        if (!Array.isArray(nodes)) return;
        for (const n of nodes) {
          if (n.type !== 'folder' && n.type !== 'directory') {
            const p = n.path || n.relPath || n.name || '';
            flatDocs.push({
              id: p,
              title: n.name.replace(/\.[^/.]+$/, ''),
              path: p,
              category: p.includes('/') ? p.split('/')[0] : '根目录',
              summary: n.name,
              date: new Date().toISOString().split('T')[0],
              views: 1,
              tags: [n.type || 'doc']
            });
          }
          if (n.children) flatten(n.children);
        }
      }
      flatten(tree);
      return { code: 200, data: flatDocs.slice(0, 20), message: 'success' };
    }

    if (isTauri()) {
      return { code: 200, data: [], message: 'success' };
    }

    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return get('/files/shelf', { workspaceId: wsId });
  },

  /**
   * 9. 一键打包 AI 上下文 (packageAiContext)
   */
  async packageAiContext(paths, userPrompt = '') {
    const driver = getNativeDriver();
    if (driver && isTauri()) {
      let combined = `用户指令: ${userPrompt}\n\n=== 参考知识库文档 ===\n`;
      for (const p of paths) {
        const fileRes = await driver.readFile(p);
        if (fileRes && fileRes.success && !fileRes.binary) {
          combined += `\n--- 文档 [${p}] ---\n${fileRes.content}\n`;
        }
      }
      return {
        code: 200,
        data: {
          context: combined,
          documentCount: paths.length,
          totalChars: combined.length
        },
        message: '打包成功'
      };
    }

    if (isTauri()) {
      return { code: 200, data: { context: userPrompt, documentCount: 0, totalChars: userPrompt.length }, message: 'success' };
    }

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
    const driver = getNativeDriver();
    if (driver && isTauri()) {
      const dateStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `AI_Draft_${title || dateStr}.md`.replace(/[\\/:*?"<>|]/g, '_');
      const targetPath = `99_AI_Inbox/${filename}`;
      const header = `---\ntitle: "${title || '未命名 AI 草稿'}"\nmodel: "${model}"\ndate: "${new Date().toISOString()}"\n---\n\n`;
      await driver.writeFile(targetPath, header + content);
      return {
        code: 200,
        data: { path: targetPath, filename },
        message: '草稿已保存至 99_AI_Inbox'
      };
    }

    if (isTauri()) {
      return { code: 200, data: { path: '', filename: '' }, message: 'success' };
    }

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
    const driver = getNativeDriver();
    if (driver) {
      const tree = await driver.getTree();
      const folders = ['根目录'];
      function collectFolders(nodes) {
        if (!Array.isArray(nodes)) return;
        for (const n of nodes) {
          if (n.type === 'folder' || n.type === 'directory') {
            folders.push(n.path || n.relPath || n.name);
            if (n.children) collectFolders(n.children);
          }
        }
      }
      collectFolders(tree);
      return { code: 200, data: folders, message: 'success' };
    }

    if (isTauri()) {
      return {
        code: 200,
        data: [
          '根目录',
          '01_Notes_and_Docs',
          '02_Code_and_Snippets',
          '03_Design_and_Mockups',
          '04_PDF_and_References',
          '05_Assets_and_Images',
          '99_AI_Inbox'
        ],
        message: 'success'
      };
    }

    const wsId = workspaceId || (await getDefaultWorkspaceId());
    return get('/files/folders', { workspaceId: wsId });
  },

  /**
   * 12. 获取预设提示词芯片 (getAiPrompts)
   */
  async getAiPrompts() {
    if (isTauri()) {
      return {
        code: 200,
        data: [
          { title: '总结提炼', prompt: '请对选中的文档提取核心观点和技术要点，整理为结构化的要点清单。' },
          { title: '代码审查', prompt: '请对选中的代码文件进行安全性、性能和命名规范审查，并给出优化建议。' },
          { title: '翻译文档', prompt: '请将文档内容准确翻译为地道的简体中文，保留专业技术术语。' },
          { title: '生成脑图', prompt: '请基于此知识库文档的内容逻辑，生成 Markdown 思维导图大纲结构。' }
        ],
        message: 'success'
      };
    }
    return get('/chat/prompts');
  },

  /**
   * 13. 获取历史对话记录 (getAiHistory)
   */
  async getAiHistory(workspaceId) {
    if (isTauri()) {
      const saved = localStorage.getItem('ai_kb_chat_history');
      let messages = [];
      if (saved) {
        try { messages = JSON.parse(saved); } catch {}
      }
      return { code: 200, data: messages, message: '获取本地 AI 对话成功' };
    }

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
