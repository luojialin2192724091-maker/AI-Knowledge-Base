import { Request, Response, NextFunction } from 'express';
import aiService from '../services/aiService.js';
import { successResponse } from '../types/knowledge.js';

export class ChatController {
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
   * GET /api/chat/sessions - 获取对话会话列表
   */
  async getSessions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.query.userId as string | undefined;
      const workspaceId = req.query.workspaceId as string | undefined;
      const sessions = await aiService.getChatSessions(userId, workspaceId);
      res.json(successResponse(sessions, '获取 AI 对话会话列表成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/chat/session - 创建新对话会话
   */
  async createSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { title, userId, workspaceId } = req.body;
      const session = await aiService.createChatSession(title, userId, workspaceId);
      res.json(successResponse(session, '创建会话成功', 201));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/chat/message - 追加消息
   */
  async appendMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { sessionId, message } = req.body;
      const result = await aiService.appendChatMessage(sessionId, message);
      res.json(successResponse(result, '消息已同步记录'));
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
