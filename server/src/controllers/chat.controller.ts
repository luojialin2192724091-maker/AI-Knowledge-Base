import { Request, Response, NextFunction } from 'express';
import prisma from '../config/db.js';
import aiService from '../services/aiService.js';
import workspaceService from '../services/workspaceService.js';
import { successResponse } from '../types/knowledge.js';
import { AppError } from '../middlewares/errorHandler.js';

export class ChatController {
  /**
   * POST /api/chat/stream - SSE 核心流式对话接口
   */
  async stream(req: Request, res: Response, next: NextFunction): Promise<void> {
    const { sessionId, workspaceId, message, referencedFileIds, enableRag } = req.body;

    if (!message || !message.trim()) {
      res.status(400).json({ code: 400, data: null, message: '用户消息不能为空' });
      return;
    }

    // 设置标准 SSE 响应头
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const abortController = new AbortController();

    // 监听客户端连接断开，及时中止模型流式请求
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      let wsId = workspaceId;
      const currentUserId = req.user?.userId;
      if (!wsId && currentUserId) {
        const userWs = await prisma.workspace.findFirst({ where: { userId: currentUserId } });
        if (userWs) wsId = userWs.id;
      }
      if (!wsId) {
        const defaultWs = await workspaceService.getDefaultWorkspace();
        wsId = defaultWs.id;
      }

      await aiService.streamChat(
        {
          sessionId,
          workspaceId: wsId,
          userId: currentUserId,
          message: message.trim(),
          referencedFileIds,
          enableRag: enableRag !== false
        },
        {
          onMeta: meta => {
            res.write(`data: ${JSON.stringify({ type: 'meta', ...meta })}\n\n`);
          },
          onDelta: content => {
            res.write(`data: ${JSON.stringify({ type: 'delta', content })}\n\n`);
          },
          onDone: fullContent => {
            res.write(`data: ${JSON.stringify({ type: 'done', fullContent })}\n\n`);
            res.end();
          },
          onError: err => {
            console.error('❌ [ChatController] 流式响应异常:', err.message);
            res.write(`data: ${JSON.stringify({ type: 'error', message: err.message || '模型生成异常' })}\n\n`);
            res.end();
          }
        },
        abortController.signal
      );
    } catch (err: any) {
      if (!res.headersSent) {
        next(err);
      } else {
        res.write(`data: ${JSON.stringify({ type: 'error', message: err.message || '内部未知异常' })}\n\n`);
        res.end();
      }
    }
  }

  /**
   * GET /api/workspaces/:workspaceId/sessions (或 /api/chat/sessions) - 获取会话列表
   */
  async getSessions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      let workspaceId = (req.params.workspaceId as string) || (req.query.workspaceId as string);
      if (!workspaceId) {
        const defaultWs = await workspaceService.getDefaultWorkspace();
        workspaceId = defaultWs.id;
      }
      const sessions = await aiService.getWorkspaceSessions(workspaceId);
      res.json(successResponse(sessions, '获取对话会话列表成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/sessions/:sessionId (或 /api/chat/sessions/:sessionId) - 获取单条会话详情
   */
  async getSessionDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { sessionId } = req.params;
      const detail = await aiService.getSessionById(sessionId as string);
      res.json(successResponse(detail, '获取会话详情成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * DELETE /api/sessions/:sessionId (或 /api/chat/sessions/:sessionId) - 删除指定会话
   */
  async deleteSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { sessionId } = req.params;
      const result = await aiService.deleteSession(sessionId as string);
      res.json(successResponse(result, '对话记录已删除'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/chat/package-context - 一键打包 AI 上下文
   */
  async packageContext(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { paths, userPrompt, workspaceId } = req.body;
      const result = await aiService.packageContext({ paths, userPrompt }, workspaceId);
      res.json(successResponse(result, 'AI 上下文打包封装完成'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/chat/save-draft - 保存 AI 回写草稿
   */
  async saveDraft(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { title, content, model, workspaceId } = req.body;
      const result = await aiService.saveDraft({ title, content, model }, workspaceId);
      res.json(successResponse(result, `已成功保存至草稿箱: ${result.savedPath}`));
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/chat/prompts - 获取预设提示词芯片
   */
  async getPrompts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const prompts = aiService.getPrompts();
      res.json(successResponse(prompts, '获取预设提示词芯片成功'));
    } catch (err) {
      next(err);
    }
  }
}

export const chatController = new ChatController();
export default chatController;
