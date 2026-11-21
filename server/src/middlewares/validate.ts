import { Request, Response, NextFunction } from 'express';
import { z, ZodError } from 'zod';
import { AppError } from './errorHandler.js';

/**
 * Zod 请求校验高阶中间件
 * 支持校验 body、query、params，兼容 Express 5 (req.query 属性为只读 getter)
 */
export function validateRequest(schema: {
  body?: z.ZodTypeAny;
  query?: z.ZodTypeAny;
  params?: z.ZodTypeAny;
}) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (schema.body) {
        req.body = await schema.body.parseAsync(req.body);
      }
      if (schema.query) {
        const parsed = (await schema.query.parseAsync(req.query)) as Record<string, any>;
        if (parsed && typeof parsed === 'object') {
          for (const key of Object.keys(parsed)) {
            (req.query as any)[key] = parsed[key];
          }
        }
      }
      if (schema.params) {
        const parsed = (await schema.params.parseAsync(req.params)) as Record<string, any>;
        if (parsed && typeof parsed === 'object') {
          for (const key of Object.keys(parsed)) {
            (req.params as any)[key] = parsed[key];
          }
        }
      }
      next();
    } catch (err: any) {
      if (err instanceof ZodError) {
        const issues = err.issues.map(item => `${item.path.join('.') || 'root'}: ${item.message}`).join(', ');
        return next(new AppError(`参数格式校验未通过: ${issues}`, 400, err.issues));
      }
      next(err);
    }
  };
}

// 常用校验 Schema 定义
export const createNodeSchema = z.object({
  workspaceId: z.string().optional(),
  parentId: z.string().nullable().optional(),
  name: z.string().trim().min(1, '名称不能为空'),
  type: z.enum(['folder', 'markdown', 'pdf', 'image', 'code', 'other']).optional(),
  content: z.string().optional(),
  tags: z.array(z.string()).optional(),
  description: z.string().optional(),
  folder: z.string().optional()
});

export const updateContentSchema = z.object({
  content: z.string(),
  tags: z.array(z.string()).optional(),
  fileId: z.string().optional(),
  path: z.string().optional(),
  workspaceId: z.string().optional()
});

export const searchSchema = z.object({
  keyword: z.string().optional(),
  q: z.string().optional(),
  workspaceId: z.string().optional()
});

export default validateRequest;
