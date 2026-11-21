import { Request, Response, NextFunction } from 'express';
import workspaceService from '../services/workspaceService.js';
import fileService from '../services/fileService.js';
import { successResponse } from '../types/knowledge.js';

export class WorkspacesController {
  /**
   * GET /api/workspaces/default - 获取默认工作区
   */
  async getDefault(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const defaultWs = await workspaceService.getDefaultWorkspace();
      res.json(successResponse(defaultWs, '获取默认工作区成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/workspaces - 获取用户所有工作区
   */
  async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = (req.query.userId as string) || (req.headers['x-user-id'] as string);
      const workspaces = await workspaceService.getWorkspaces(userId);
      res.json(successResponse(workspaces, '获取工作区列表成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/workspaces - 创建新工作区
   */
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = (req.body?.userId as string) || (req.headers['x-user-id'] as string);
      const ws = await workspaceService.createWorkspace(req.body, userId);
      res.json(successResponse(ws, '工作区创建成功', 201));
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/workspaces/:workspaceId/tree - 获取指定工作区的目录树
   */
  async getTree(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const workspaceId = req.params.workspaceId as string;
      const tree = await fileService.getDirectoryTree(workspaceId);
      res.json(successResponse(tree, '获取工作区目录树成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/workspaces/:workspaceId/search - 在指定工作区中全文检索
   */
  async search(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const workspaceId = req.params.workspaceId as string;
      const keyword = (req.query.keyword as string) || (req.query.q as string) || '';
      const results = await fileService.searchFiles(workspaceId, keyword);
      res.json(successResponse(results, `检索完成，共找到 ${results.length} 条匹配结果`));
    } catch (err) {
      next(err);
    }
  }
}

export const workspacesController = new WorkspacesController();
export default workspacesController;
