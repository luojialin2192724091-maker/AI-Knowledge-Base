import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, TokenPayload } from '../utils/auth.js';

declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

/**
 * 全局认证与鉴权守卫中间件
 * 解析 Authorization: Bearer <token> 或 query.token
 */
export function authGuard(req: Request, res: Response, next: NextFunction): void {
  let token = '';
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.query?.token && typeof req.query.token === 'string') {
    token = req.query.token.trim();
  }

  if (!token) {
    res.status(401).json({
      code: 401,
      data: null,
      message: '登录已过期，请重新登录'
    });
    return;
  }

  const payload = verifyAccessToken(token);

  if (!payload) {
    res.status(401).json({
      code: 401,
      data: null,
      message: '登录已过期，请重新登录'
    });
    return;
  }

  req.user = payload;
  next();
}
