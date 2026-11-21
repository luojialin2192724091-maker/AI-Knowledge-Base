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
    req.query.fileId as string,
    req.body?.path,
    req.body?.targetPath,
    req.body?.folder,
    req.body?.name,
    req.params?.path,
    req.params?.fileId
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

    // 3. 根目录越界检测（如果包含盘符或以绝对根路径开头）
    if (path.isAbsolute(rawPath)) {
      const resolved = path.resolve(rawPath);
      if (!resolved.startsWith(ENV.STORAGE_DIR) && !resolved.startsWith(ENV.KB_DIR)) {
        return next(new AppError(`安全拦截：绝对路径逃逸出系统安全沙箱边界 [${rawPath}]`, 403));
      }
    }
  }

  next();
}

/**
 * 安全路径解析辅助函数：确保目标路径必须位于 storageRoot 或 baseDir 之下
 */
export function assertSafePath(targetPath: string, baseDir: string = ENV.STORAGE_DIR): string {
  const resolved = path.resolve(baseDir, targetPath.replace(/^\/+/, ''));
  const safeBase = path.resolve(baseDir);
  if (!resolved.startsWith(safeBase) && !resolved.startsWith(path.resolve(ENV.KB_DIR))) {
    throw new AppError(`安全拦截：路径试图脱离存储安全边界 [${targetPath}]`, 403);
  }
  return resolved;
}

export default pathSecurityMiddleware;
