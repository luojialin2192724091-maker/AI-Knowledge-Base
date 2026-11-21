import { Request, Response, NextFunction } from 'express';
import fileService from '../services/fileService.js';
import { successResponse } from '../types/knowledge.js';

export class FilesController {
  /**
   * GET /api/files/tree - 获取文件树
   */
  async getTree(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const workspaceId = req.query.workspaceId as string | undefined;
      const query = (req.query.query as string) || '';
      const tree = await fileService.getFileTree(workspaceId, query);
      res.json(successResponse(tree, '获取目录树成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/files/document - 获取文档详情
   */
  async getDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const path = (req.query.path as string) || (req.query.relPath as string) || '';
      const workspaceId = req.query.workspaceId as string | undefined;
      const doc = await fileService.getDocumentDetail(path, workspaceId);
      res.json(successResponse(doc, '获取文档详情成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/files/save - 保存文档
   */
  async saveDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { path, content, workspaceId } = req.body;
      const result = await fileService.saveDocument(path, content, workspaceId);
      res.json(successResponse(result, '文档保存成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/files/create - 新建文档
   */
  async createFile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { folder, name, content, description, tags, type, workspaceId } = req.body;
      const result = await fileService.createFile(
        { folder, name, content, description, tags, type },
        workspaceId
      );
      res.json(successResponse(result, '文档创建成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * DELETE /api/files/delete - 删除文档
   */
  async deleteFile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const path = (req.query.path as string) || req.body?.path;
      const workspaceId = req.query.workspaceId as string | undefined;
      const result = await fileService.deleteFile(path, workspaceId);
      res.json(successResponse(result, '文档已安全删除'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/files/search - 全文与模糊检索
   */
  async search(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const keyword = (req.query.keyword as string) || (req.query.q as string) || '';
      const workspaceId = req.query.workspaceId as string | undefined;
      const results = await fileService.searchFiles(keyword, workspaceId);
      res.json(successResponse(results, `检索完成，共找到 ${results.length} 篇相关文档`));
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/files/folders - 可选目录列表
   */
  async getFolders(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const workspaceId = req.query.workspaceId as string | undefined;
      const folders = await fileService.getFolderOptions(workspaceId);
      res.json(successResponse(folders, '获取目录选项列表成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/files/shelf - 3D 弧形陈列列表
   */
  async getShelf(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const workspaceId = req.query.workspaceId as string | undefined;
      const shelfItems = await fileService.getShelfDocuments(workspaceId);
      res.json(successResponse(shelfItems, '获取 3D 陈列磁带列表成功'));
    } catch (err) {
      next(err);
    }
  }
}

export const filesController = new FilesController();
export default filesController;
