import prisma from '../config/db.js';
import { SaveDraftDTO, PackageContextDTO } from '../types/dtos.js';
import { AppError } from '../middlewares/errorHandler.js';
import workspaceService from './workspaceService.js';
import fileService from './fileService.js';

export class AiService {
  /**
   * 一键打包 AI 协作上下文 (Package Context)
   */
  async packageContext(dto: PackageContextDTO, workspaceId?: string) {
    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    // 获取门规 AGENTS.md
    let agentRules = '# AGENTS.md 协作规范\n保持代码严谨、零假死、高对比度。\n';
    try {
      const agentDoc = await fileService.getDocumentDetail('AGENTS.md', wsId);
      if (agentDoc && agentDoc.content) {
        agentRules = agentDoc.content;
      }
    } catch {
      // ignore
    }

    // 打包各参考文档
    let docsSection = '';
    const paths = dto.paths || [];
    for (const p of paths) {
      try {
        const doc = await fileService.getDocumentDetail(p, wsId);
        if (doc && doc.content) {
          docsSection += `\n--- START OF FILE: ${p} ---\n${doc.content}\n--- END OF FILE: ${p} ---\n`;
        }
      } catch {
        // ignore missing files
      }
    }

    const packaged = `## 🤖 AI 知识库协作标准上下文 (AI Bridge Context)\n\n### 1. 全局架构与门规约定\n${agentRules}\n\n### 2. 待参考知识库文档内容\n${docsSection}\n\n### 3. 用户指令提示词\n${dto.userPrompt || '请根据上述知识库内容进行润色和提炼'}\n`;

    return {
      context: packaged
    };
  }

  /**
   * 保存 AI 回写草稿至 99_AI_Inbox
   */
  async saveDraft(dto: SaveDraftDTO, workspaceId?: string) {
    if (!dto.content) {
      throw new AppError('草稿内容不能为空', 400);
    }

    const safeTitle = (dto.title || 'AI_Draft').replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '_');
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const filename = `${dateStr}_${safeTitle}.md`;
    const folder = '99_AI_Inbox';
    const relPath = `${folder}/${filename}`;

    const draftContent = `# 💡 ${dto.title || 'AI 回写草稿'}\n\n> 来源模型: ${dto.model || 'DeepSeek'}\n> 入库时间: ${now.toLocaleString()}\n\n---\n\n${dto.content}\n`;

    await fileService.createFile(
      {
        folder,
        name: filename,
        content: draftContent,
        description: `由 AI 模型 ${dto.model || 'DeepSeek'} 自动生成的草稿内容`,
        tags: ['ai-draft', 'inbox']
      },
      workspaceId
    );

    return {
      savedPath: relPath
    };
  }

  /**
   * 查询 AI 对话会话列表
   */
  async getChatSessions(userId?: string, workspaceId?: string) {
    let uid = userId;
    if (!uid) {
      const user = await workspaceService.getDefaultUser();
      uid = user.id;
    }

    const sessions = await prisma.chatSession.findMany({
      where: {
        userId: uid,
        ...(workspaceId ? { workspaceId } : {})
      },
      orderBy: { updatedAt: 'desc' }
    });

    return sessions.map(s => {
      let messages = [];
      try {
        messages = JSON.parse(s.messages || '[]');
      } catch {
        messages = [];
      }
      return {
        id: s.id,
        title: s.title,
        workspaceId: s.workspaceId,
        messages,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString()
      };
    });
  }

  /**
   * 创建新的 AI 对话会话
   */
  async createChatSession(title: string, userId?: string, workspaceId?: string) {
    let uid = userId;
    if (!uid) {
      const user = await workspaceService.getDefaultUser();
      uid = user.id;
    }

    const session = await prisma.chatSession.create({
      data: {
        userId: uid,
        workspaceId,
        title: title || '新对话会话',
        messages: JSON.stringify([])
      }
    });

    return {
      id: session.id,
      title: session.title,
      workspaceId: session.workspaceId,
      messages: [],
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString()
    };
  }

  /**
   * 追加单条消息至指定对话会话
   */
  async appendChatMessage(sessionId: string, message: { role: 'user' | 'assistant' | 'system'; text: string; time?: string }) {
    const session = await prisma.chatSession.findUnique({
      where: { id: sessionId }
    });

    if (!session) {
      throw new AppError(`对话会话 [${sessionId}] 不存在`, 404);
    }

    let messages: any[] = [];
    try {
      messages = JSON.parse(session.messages || '[]');
    } catch {
      messages = [];
    }

    const msgWithTime = {
      ...message,
      time: message.time || new Date().toISOString()
    };

    messages.push(msgWithTime);

    const updated = await prisma.chatSession.update({
      where: { id: sessionId },
      data: {
        messages: JSON.stringify(messages),
        updatedAt: new Date()
      }
    });

    return {
      id: updated.id,
      messages
    };
  }

  /**
   * 获取预设 Prompt 芯片
   */
  getPrompts() {
    return [
      { id: 'p1', label: '提炼摘要', prompt: '请提炼上述文档的核心逻辑，列出 3 个核心要点与执行建议。' },
      { id: 'p2', label: '纠正错别字与语法', prompt: '请核查选中文档中可能存在的错别字、标点错误与语病，并给出修改对照。' },
      { id: 'p3', label: '转换为双语对照', prompt: '请将该文档翻译为自然、专业的英文版，以中英段落双语对照的 Markdown 排版输出。' },
      { id: 'p4', label: '生成架构时序图', prompt: '请基于上述技术文档，提取组件流转逻辑，生成一段 Mermaid SequenceDiagram 代码块。' }
    ];
  }
}

export const aiService = new AiService();
export default aiService;
