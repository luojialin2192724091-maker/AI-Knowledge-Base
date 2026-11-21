import { Request, Response, NextFunction } from 'express';
import prisma from '../config/db.js';
import fileService from '../services/fileService.js';
import { successResponse } from '../types/knowledge.js';
import { AppError } from '../middlewares/errorHandler.js';

export class FilesController {
  /**
   * GET /api/files/tree (或者 /api/files/directory-tree) - 获取目录树
   */
  async getDirectoryTree(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      let workspaceId = req.query.workspaceId as string | undefined;
      if (!workspaceId && req.user?.userId) {
        const userWs = await prisma.workspace.findFirst({ where: { userId: req.user.userId } });
        if (userWs) workspaceId = userWs.id;
      }
      const query = (req.query.query as string) || (req.query.q as string) || '';
      const tree = query
        ? await fileService.getFileTree(workspaceId, query)
        : await fileService.getDirectoryTree(workspaceId);
      res.json(successResponse(tree, '获取目录树成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/files/document - 获取文档详情
   * 支持通过 query.fileId、query.path、query.relPath 或 params.fileId 传入
   */
  async getDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const fileIdOrPath =
        (req.params.fileId as string) ||
        (req.query.fileId as string) ||
        (req.query.path as string) ||
        (req.query.relPath as string) ||
        '';
      let workspaceId = req.query.workspaceId as string | undefined;
      const currentUserId = req.user?.userId;

      if (!workspaceId && currentUserId) {
        const userWs = await prisma.workspace.findFirst({ where: { userId: currentUserId } });
        if (userWs) workspaceId = userWs.id;
      }

      if (!fileIdOrPath) {
        throw new AppError('请提供文档标识 fileId 或相对路径 path', 400);
      }

      const doc = await fileService.getDocumentDetail(fileIdOrPath, workspaceId, currentUserId);
      res.json(successResponse(doc, '获取文档详情成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/files/node (或 /api/files/create) - 创建目录或文件节点
   */
  async createNode(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      let { workspaceId, parentId, name, type, content, tags, description, folder } = req.body;
      if (!workspaceId && req.user?.userId) {
        const userWs = await prisma.workspace.findFirst({ where: { userId: req.user.userId } });
        if (userWs) workspaceId = userWs.id;
      }
      const created = await fileService.createNode({
        workspaceId,
        parentId,
        name,
        type,
        content,
        tags,
        description,
        folder
      });
      res.json(successResponse(created, '节点创建成功', 201));
    } catch (err) {
      next(err);
    }
  }

  /**
   * PUT /api/files/content (或 POST /api/files/save, PUT /api/files/:fileId/content) - 更新文件内容
   */
  async updateContent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const fileIdOrPath =
        (req.params.fileId as string) ||
        (req.query.fileId as string) ||
        req.body?.fileId ||
        req.body?.path;
      let { content, tags, workspaceId } = req.body;

      if (!workspaceId && req.user?.userId) {
        const userWs = await prisma.workspace.findFirst({ where: { userId: req.user.userId } });
        if (userWs) workspaceId = userWs.id;
      }

      if (!fileIdOrPath) {
        throw new AppError('请指定要更新的目标文档 fileId 或 path', 400);
      }

      const result = await fileService.updateFileContent(
        fileIdOrPath,
        { content, tags },
        workspaceId
      );
      res.json(successResponse(result, '文档内容更新成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/files/upload - 批量文件上传与自动索引
   */
  async uploadFiles(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      let workspaceId = (req.body?.workspaceId as string) || (req.query?.workspaceId as string);
      const parentId = (req.body?.parentId as string) || (req.query?.parentId as string) || null;

      if (!workspaceId && req.user?.userId) {
        const userWs = await prisma.workspace.findFirst({ where: { userId: req.user.userId } });
        if (userWs) workspaceId = userWs.id;
      }

      // 支持单一文件与多文件数组
      let filesList: Express.Multer.File[] = [];
      if (req.files && Array.isArray(req.files)) {
        filesList = req.files;
      } else if (req.file) {
        filesList = [req.file];
      }

      if (filesList.length === 0) {
        throw new AppError('未检测到有效上传文件 (请使用 files 或 file 字段)', 400);
      }

      const results = await fileService.uploadFiles(workspaceId || '', parentId, filesList);
      res.json(successResponse(results, `成功上传并索引 ${results.length} 个文件`, 201));
    } catch (err) {
      next(err);
    }
  }

  /**
   * DELETE /api/files/delete (或 DELETE /api/files/:fileId) - 删除节点
   */
  async deleteNode(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const fileIdOrPath =
        (req.params.fileId as string) ||
        (req.query.fileId as string) ||
        (req.query.path as string) ||
        req.body?.fileId ||
        req.body?.path;
      let workspaceId = req.query.workspaceId as string | undefined;

      if (!workspaceId && req.user?.userId) {
        const userWs = await prisma.workspace.findFirst({ where: { userId: req.user.userId } });
        if (userWs) workspaceId = userWs.id;
      }

      if (!fileIdOrPath) {
        throw new AppError('请提供要删除的目标文档 fileId 或 path', 400);
      }

      const result = await fileService.deleteNode(fileIdOrPath, workspaceId);
      res.json(successResponse(result, '节点已安全删除'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/files/search - 全文检索
   */
  async searchFiles(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const keyword = (req.query.keyword as string) || (req.query.q as string) || '';
      let workspaceId = (req.query.workspaceId as string) || '';
      const currentUserId = req.user?.userId;

      if (!workspaceId && currentUserId) {
        const userWs = await prisma.workspace.findFirst({ where: { userId: currentUserId } });
        if (userWs) workspaceId = userWs.id;
      }

      if (workspaceId && currentUserId) {
        const userWs = await prisma.workspace.findFirst({ where: { id: workspaceId, userId: currentUserId } });
        if (!userWs) {
          // 越权检索其它用户的工作区 -> 隔离防御返回 0 条匹配
          res.json(successResponse([], '检索完成，共找到 0 条匹配结果'));
          return;
        }
      }

      if (!keyword || !keyword.trim()) {
        res.json(successResponse([], '请输入搜索关键词'));
        return;
      }

      const results = await fileService.searchFiles(workspaceId, keyword);
      res.json(successResponse(results, `检索完成，共找到 ${results.length} 条匹配结果`));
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
