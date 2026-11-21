import { Request, Response, NextFunction } from 'express';
import path from 'path';
import { AppError } from './errorHandler.js';
import { ENV } from '../config/env.js';

/**
 * 路径安全防穿越校验中间件 (Path Traversal Security Guard)
 * 拦截所有包含非法路径穿越符 (../, ..\, %00, 绝对路径逃逸) 的请求，严防读取或修改宿主系统敏感文件
 */
export function pathSecurityMiddleware(req: Request, res: Response, next: NextFunction): void {
  // 需检测的常见参数字段名
  const candidates: Array<string | undefined> = [
    req.query.path as string,
    req.query.relPath as string,
    req.body?.path,
    req.body?.targetPath,
    req.body?.folder,
    req.params?.path
  ];

  for (const rawPath of candidates) {
    if (!rawPath || typeof rawPath !== 'string') continue;

    // 1. 空字节攻击注入检测 (Null-byte Injection)
    if (rawPath.indexOf('\0') !== -1 || rawPath.includes('%00')) {
      return next(new AppError('非法请求：检测到空字节路径注入漏洞 (Null-Byte Injected)', 403));
    }

    // 2. 相对路径逃逸特征检测 (.. / ../ / ..\)
    const normalized = rawPath.replace(/\\/g, '/');
    if (
      normalized === '..' ||
      normalized.startsWith('../') ||
      normalized.includes('/../') ||
      normalized.endsWith('/..') ||
      rawPath.includes('..\\')
    ) {
      return next(new AppError(`安全拦截：非法路径穿越检测 [${rawPath}] (Path Traversal Forbidden)`, 403));
    }

    // 3. 根目录越界检测
    const resolvedPath = path.resolve(ENV.KB_DIR, normalized.replace(/^\/+/, ''));
    if (!resolvedPath.startsWith(ENV.KB_DIR) && !resolvedPath.startsWith(ENV.STORAGE_DIR)) {
      return next(new AppError(`安全拦截：路径试图脱离知识库存储边界 [${rawPath}]`, 403));
    }
  }

  next();
}

export default pathSecurityMiddleware;
