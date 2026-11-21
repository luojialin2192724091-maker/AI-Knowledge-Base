import { Request, Response, NextFunction } from 'express';
import authService from '../services/authService.js';
import { successResponse } from '../types/knowledge.js';

export class AuthController {
  /**
   * POST /api/auth/register - 注册新账号
   */
  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, username, password } = req.body;
      const result = await authService.register({ email, username, password });
      res.json(successResponse(result, '注册成功', 201));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/auth/login - 用户登录
   */
  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, password } = req.body;
      const result = await authService.login({ email, password });
      res.json(successResponse(result, '登录成功'));
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/auth/me - 获取当前用户画像
   */
  async getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = (req.query.userId as string) || (req.headers['x-user-id'] as string);
      if (!userId) {
        // 单机免登录模式，返回默认管理员用户
        const defaultUser = await authService.getCurrentUser('default_admin_id').catch(() => null);
        if (defaultUser) {
          res.json(successResponse(defaultUser, '获取当前用户成功'));
          return;
        }
      }
      const user = await authService.getCurrentUser(userId);
      res.json(successResponse(user, '获取当前用户成功'));
    } catch (err) {
      next(err);
    }
  }
}

export const authController = new AuthController();
export default authController;
