import fs from 'fs';
import { OpenAI } from 'openai';
import prisma from '../config/db.js';
import { ENV } from '../config/env.js';
import { SaveDraftDTO, PackageContextDTO, ChatStreamDTO } from '../types/dtos.js';
import { SourceReference, ChatMessageItem, ChatSessionDetail } from '../types/knowledge.js';
import { AppError } from '../middlewares/errorHandler.js';
import workspaceService from './workspaceService.js';
import fileService from './fileService.js';

export class AiService {
  private openai: OpenAI | null = null;

  constructor() {
    this.initOpenAIClient();
  }

  /**
   * 初始化 OpenAI 兼容大模型客户端
   */
  private initOpenAIClient(): void {
    if (ENV.LLM_API_KEY && ENV.LLM_API_KEY.trim() && !ENV.LLM_API_KEY.includes('dummy')) {
      try {
        this.openai = new OpenAI({
          baseURL: ENV.LLM_BASE_URL,
          apiKey: ENV.LLM_API_KEY
        });
        console.log(`🤖 [AiService] 成功初始化 OpenAI 客户端: BaseUrl=${ENV.LLM_BASE_URL}, Model=${ENV.LLM_MODEL_NAME}`);
      } catch (err: any) {
        console.warn(`⚠️ [AiService] OpenAI 客户端初始化失败: ${err.message}`);
        this.openai = null;
      }
    } else {
      this.openai = null;
    }
  }

  /**
   * 1. 构建知识库检索上下文 (Context Builder)
   * 支持用户选定文档 (referencedFileIds) 与全库自动检索 (enableRag)
   */
  async buildContext(
    workspaceId: string,
    query: string,
    referencedFileIds?: string[],
    enableRag = true
  ): Promise<{ systemPrompt: string; sources: SourceReference[] }> {
    const sourcesMap = new Map<string, SourceReference>();
    const contextSnippets: string[] = [];
    let totalLength = 0;
    const MAX_CONTEXT_LENGTH = 12000; // 控制单次上下文最大字符数

    // A. 读取用户主动选定的参考文档
    if (referencedFileIds && referencedFileIds.length > 0) {
      for (const id of referencedFileIds) {
        try {
          const doc = await fileService.getDocumentDetail(id, workspaceId);
          if (doc && doc.content) {
            const fileName = doc.path.split('/').pop() || doc.path;
            const snippet = doc.content.slice(0, 3000); // 截取前 3000 字符
            sourcesMap.set(doc.id, {
              id: doc.id,
              name: fileName,
              path: doc.path,
              type: doc.type,
              snippet: snippet.slice(0, 120).replace(/[\r\n\t]+/g, ' ')
            });

            const block = `--- 【指定参考】${fileName} (路径: ${doc.path}) ---\n${snippet}\n`;
            if (totalLength + block.length <= MAX_CONTEXT_LENGTH) {
              contextSnippets.push(block);
              totalLength += block.length;
            }
          }
        } catch {
          // 忽略个别不存在的文件
        }
      }
    }

    // B. 若开启全库自动检索 (RAG)，基于用户问题执行相似文档召回
    if (enableRag && query && query.trim()) {
      try {
        const searchResults = await fileService.searchFiles(workspaceId, query.trim());
        const topResults = searchResults.slice(0, 4);

        for (const item of topResults) {
          if (!sourcesMap.has(item.id)) {
            const doc = await fileService.getDocumentDetail(item.id, workspaceId);
            const fileName = item.name;
            const content = doc.content || item.snippet || '';
            const snippet = content.slice(0, 2000);

            sourcesMap.set(item.id, {
              id: item.id,
              name: fileName,
              path: item.path,
              type: item.type,
              snippet: (item.snippet || snippet.slice(0, 120)).replace(/[\r\n\t]+/g, ' ')
            });

            const block = `--- 【检索匹配】${fileName} (路径: ${item.path}) ---\n${snippet}\n`;
            if (totalLength + block.length <= MAX_CONTEXT_LENGTH) {
              contextSnippets.push(block);
              totalLength += block.length;
            }
          }
        }
      } catch (err: any) {
        console.warn(`[AiService] RAG 检索告警: ${err.message}`);
      }
    }

    const sources = Array.from(sourcesMap.values());

    // C. 组装严谨的系统指令提示词 (System Prompt)
    let systemPrompt = `你是由全平台 AI 通用知识库驱动的专业智能助手。\n`;
    systemPrompt += `【重要准则】\n`;
    systemPrompt += `1. 请优先基于下方提供的【知识库参考资料】回答用户问题，严禁无中生有编造事实。\n`;
    systemPrompt += `2. 如果参考资料中没有提及相关信息，请明确回答“知识库资料中未检索到相关内容”。\n`;
    systemPrompt += `3. 回答中如引用了参考资料的内容，请务必使用 [[文件名]] 的格式明确标注出处引用来源（例如：根据 [[welcome.md]] 介绍...）。\n\n`;

    if (contextSnippets.length > 0) {
      systemPrompt += `【知识库参考资料 (${sources.length} 篇)】\n`;
      systemPrompt += contextSnippets.join('\n');
      systemPrompt += `\n----------------------------------------------------\n`;
    } else {
      systemPrompt += `【知识库参考资料】暂无特定匹配的参考资料，请根据通用常识客观回答，并告知用户可在知识库中录入相关文档。\n`;
    }

    return {
      systemPrompt,
      sources
    };
  }

  /**
   * 2. SSE 核心流式对话引擎 (streamChat)
   * 自动创建会话、构建 RAG 上下文、流式读取并持久化消息
   */
  async streamChat(
    dto: ChatStreamDTO,
    callbacks: {
      onMeta: (meta: { sessionId: string; sources: SourceReference[] }) => void;
      onDelta: (content: string) => void;
      onDone: (fullContent: string) => void;
      onError: (err: any) => void;
    },
    signal?: AbortSignal
  ): Promise<void> {
    let wsId = dto.workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    const defaultUser = await workspaceService.getDefaultUser();
    const sessionUserId = dto.userId || defaultUser.id;

    // 1. 获取或创建 ChatSession
    let session = dto.sessionId
      ? await prisma.chatSession.findUnique({ where: { id: dto.sessionId } })
      : null;

    if (!session) {
      const title = dto.message.slice(0, 20).trim() || '新知识库对话';
      session = await prisma.chatSession.create({
        data: {
          userId: sessionUserId,
          workspaceId: wsId,
          title,
          messages: JSON.stringify([])
        }
      });
    }

    const sessionId = session.id;

    // 解析历史消息
    let history: ChatMessageItem[] = [];
    try {
      history = JSON.parse(session.messages || '[]');
    } catch {
      history = [];
    }

    // 2. 构建知识库上下文与参考来源
    const { systemPrompt, sources } = await this.buildContext(
      wsId,
      dto.message,
      dto.referencedFileIds,
      dto.enableRag !== false
    );

    // 首帧推送元数据事件
    callbacks.onMeta({ sessionId, sources });

    // 3. 准备模型输入消息列表
    const llmMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt }
    ];

    // 取最近 6 轮历史对话保持连贯性
    const recentHistory = history.slice(-6);
    for (const msg of recentHistory) {
      if (msg.role === 'user' || msg.role === 'assistant') {
        llmMessages.push({ role: msg.role, content: msg.content });
      }
    }
    llmMessages.push({ role: 'user', content: dto.message });

    let fullAnswer = '';

    // 4. 调用真实大模型流式接口 或 模拟智能流式降级
    try {
      // 重新检查 client 配置
      if (!this.openai && ENV.LLM_API_KEY && ENV.LLM_API_KEY.trim()) {
        this.initOpenAIClient();
      }

      if (this.openai) {
        // A. 真实调用 OpenAI / DeepSeek 流式 API
        const stream = await this.openai.chat.completions.create(
          {
            model: ENV.LLM_MODEL_NAME,
            messages: llmMessages,
            stream: true
          },
          { signal }
        );

        for await (const chunk of stream) {
          if (signal?.aborted) {
            console.log('🛑 [AiService] 客户端中止了流式对话连接');
            break;
          }
          const delta = chunk.choices[0]?.delta?.content || '';
          if (delta) {
            fullAnswer += delta;
            callbacks.onDelta(delta);
          }
        }
      } else {
        // B. 智能模拟 Mock 流式降级模式（无 Key 时保障全链路可调可测）
        fullAnswer = await this.simulateStreamMockResponse(
          dto.message,
          sources,
          callbacks.onDelta,
          signal
        );
      }

      // 5. 将问答记录持久化存入 ChatSession
      const now = new Date().toISOString();
      const userMsg: ChatMessageItem = {
        id: `msg_u_${Date.now()}`,
        role: 'user',
        content: dto.message,
        timestamp: now
      };
      const assistantMsg: ChatMessageItem = {
        id: `msg_a_${Date.now()}`,
        role: 'assistant',
        content: fullAnswer,
        sources,
        timestamp: now
      };

      history.push(userMsg, assistantMsg);

      await prisma.chatSession.update({
        where: { id: sessionId },
        data: {
          messages: JSON.stringify(history),
          updatedAt: new Date()
        }
      });

      callbacks.onDone(fullAnswer);
    } catch (err: any) {
      if (signal?.aborted) {
        callbacks.onDone(fullAnswer);
        return;
      }
      callbacks.onError(err);
    }
  }

  /**
   * 模拟智能 RAG 流式输出（用于无外部 API Key 时的开箱即用测试）
   */
  private async simulateStreamMockResponse(
    userQuery: string,
    sources: SourceReference[],
    onDelta: (content: string) => void,
    signal?: AbortSignal
  ): Promise<string> {
    let mockResponse = '';

    if (sources.length > 0) {
      const topDoc = sources[0];
      mockResponse = `你好！我已经结合你当前的知识库资料进行了解析。\n\n`;
      mockResponse += `关于你提到的“**${userQuery.slice(0, 30)}**”，根据知识库文档 [[${topDoc.name}]] 的记录：\n\n`;
      if (topDoc.snippet) {
        mockResponse += `> *“${topDoc.snippet.slice(0, 100)}...”*\n\n`;
      }
      mockResponse += `系统检测到本知识库具有动静分离与本地数据库索引机制，支持双栏实时编辑与 3D 弧形陈列。\n`;
      if (sources.length > 1) {
        const otherDocs = sources.slice(1).map(s => `[[${s.name}]]`).join('、');
        mockResponse += `此外，相关资料在 ${otherDocs} 中亦有延伸提及。\n\n`;
      }
      mockResponse += `如需深入探讨或修改对应文档，可随时点击下方来源标签直接打开查阅。`;
    } else {
      mockResponse = `你好！我已经为你检索了知识库，当前知识库中暂未找到与“**${userQuery.slice(0, 30)}**”直接关联的文档记录。\n\n`;
      mockResponse += `你可以通过底部导航栏新建文档或上传参考资料，随后我就能自动索引并在回答中引用它们了！`;
    }

    // 逐字/按词模拟流式打字机延迟
    const chunks = mockResponse.match(/[\s\S]{1,3}/g) || [mockResponse];
    let full = '';

    for (const chunk of chunks) {
      if (signal?.aborted) break;
      full += chunk;
      onDelta(chunk);
      await new Promise(resolve => setTimeout(resolve, 25));
    }

    return full;
  }

  /**
   * 会话管理：获取工作区会话列表
   */
  async getWorkspaceSessions(workspaceId: string): Promise<ChatSessionDetail[]> {
    const sessions = await prisma.chatSession.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: 'desc' }
    });

    return sessions.map(s => {
      let messages: ChatMessageItem[] = [];
      try {
        messages = JSON.parse(s.messages || '[]');
      } catch {
        messages = [];
      }
      return {
        id: s.id,
        title: s.title,
        workspaceId: s.workspaceId || undefined,
        messages,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString()
      };
    });
  }

  /**
   * 会话管理：获取单条会话详情
   */
  async getSessionById(sessionId: string): Promise<ChatSessionDetail> {
    const session = await prisma.chatSession.findUnique({
      where: { id: sessionId }
    });

    if (!session) {
      throw new AppError(`对话会话不存在 [${sessionId}]`, 404);
    }

    let messages: ChatMessageItem[] = [];
    try {
      messages = JSON.parse(session.messages || '[]');
    } catch {
      messages = [];
    }

    return {
      id: session.id,
      title: session.title,
      workspaceId: session.workspaceId || undefined,
      messages,
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString()
    };
  }

  /**
   * 会话管理：删除指定会话
   */
  async deleteSession(sessionId: string): Promise<{ success: boolean; deletedId: string }> {
    const existing = await prisma.chatSession.findUnique({
      where: { id: sessionId }
    });

    if (existing) {
      await prisma.chatSession.delete({
        where: { id: sessionId }
      });
    }

    return {
      success: true,
      deletedId: sessionId
    };
  }

  /**
   * 一键打包 AI 协作上下文 (Package Context)
   */
  async packageContext(dto: PackageContextDTO, workspaceId?: string) {
    let wsId = workspaceId;
    if (!wsId) {
      const ws = await workspaceService.getDefaultWorkspace();
      wsId = ws.id;
    }

    let agentRules = '# AGENTS.md 协作规范\n保持代码严谨、零假死、高对比度。\n';
    try {
      const agentDoc = await fileService.getDocumentDetail('AGENTS.md', wsId);
      if (agentDoc && agentDoc.content) {
        agentRules = agentDoc.content;
      }
    } catch {
      // ignore
    }

    let docsSection = '';
    const paths = dto.paths || [];
    for (const p of paths) {
      try {
        const doc = await fileService.getDocumentDetail(p, wsId);
        if (doc && doc.content) {
          docsSection += `\n--- START OF FILE: ${p} ---\n${doc.content}\n--- END OF FILE: ${p} ---\n`;
        }
      } catch {
        // ignore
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
