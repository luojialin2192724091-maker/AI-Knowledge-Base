import { Request, Response, NextFunction } from 'express';
import { errorResponse } from '../types/knowledge.js';

/**
 * 业务自定义异常类
 */
export class AppError extends Error {
  public code: number;
  public details?: any;

  constructor(message: string, code = 400, details?: any) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * 全局统一异常处理中间件
 * 拦截所有路由抛出的同步与异步异常，严防服务端崩溃并统一返回 { code, data: null, message }
 */
export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void {
  const statusCode = typeof err.code === 'number' && err.code >= 400 && err.code < 600 ? err.code : 500;
  const message = err.message || '内部服务器未知异常';

  // 记录错误审计日志
  if (process.env.NODE_ENV !== 'test') {
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] ❌ Error at [${req.method} ${req.originalUrl}]:`, {
      message: err.message,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
  }

  res.status(statusCode).json(errorResponse(message, statusCode, err.details || null));
}
