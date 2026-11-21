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
  let statusCode = 500;
  let message = err.message || '内部服务器未知异常';

  // 1. 自定义业务异常 AppError
  if (err instanceof AppError || (typeof err.code === 'number' && err.code >= 400 && err.code < 600)) {
    statusCode = err.code;
  }
  // 2. Prisma 数据库异常
  else if (err.code && typeof err.code === 'string' && err.code.startsWith('P')) {
    switch (err.code) {
      case 'P2025':
        statusCode = 404;
        message = '目标记录不存在或已被删除';
        break;
      case 'P2002':
        statusCode = 409;
        message = `字段唯一性冲突：${err.meta?.target ? JSON.stringify(err.meta.target) : '记录已存在'}`;
        break;
      case 'P2003':
        statusCode = 400;
        message = '外键关联约束失败，所依赖的实体不存在';
        break;
      default:
        statusCode = 500;
        message = `数据库操作异常 [${err.code}]: ${err.message}`;
        break;
    }
  }
  // 3. 磁盘文件不存在 (ENOENT)
  else if (err.code === 'ENOENT') {
    statusCode = 404;
    message = `请求的物理文件或路径不存在: ${err.path || message}`;
  }
  // 4. 磁盘权限不足 (EACCES / EPERM)
  else if (err.code === 'EACCES' || err.code === 'EPERM') {
    statusCode = 403;
    message = '磁盘文件访问权限不足';
  }
  // 5. Multer 上传异常
  else if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      statusCode = 413;
      message = '上传文件体积超过系统上限 (100MB)';
    } else {
      statusCode = 400;
      message = `文件上传处理失败: ${err.message}`;
    }
  }
  // 6. Zod 参数格式异常
  else if (err.name === 'ZodError') {
    statusCode = 400;
    message = `请求参数校验不通过: ${err.message}`;
  }

  // 记录错误日志
  if (process.env.NODE_ENV !== 'test') {
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] ❌ Error at [${req.method} ${req.originalUrl}]:`, {
      code: statusCode,
      message,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
  }

  res.status(statusCode).json(errorResponse(message, statusCode, err.details || null));
}

export default errorHandler;
