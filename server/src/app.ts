import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import apiRouter from './routes/index.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { ENV } from './config/env.js';
import { successResponse } from './types/knowledge.js';

export const app = express();

// 1. 跨域与凭据配置（支持本地前端端口 5173 携带凭证跨域访问）
app.use(
  cors({
    origin: (origin, callback) => {
      // 允许所有同源、本地调试（localhost / 127.0.0.1）与局域网 IP
      callback(null, true);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-user-id']
  })
);

// 2. Body 解析中间件（支持高分辨率图文 JSON 传输）
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: true, limit: '100mb' }));

// 3. 动态业务资源静态托管（动静分离规范：映射 /uploads 指向 server/storage 目录）
app.use('/uploads', express.static(ENV.STORAGE_DIR));
app.use('/storage', express.static(ENV.STORAGE_DIR));
// 兼容旧知识库原始文件静态访问
app.use('/uploads/kb', express.static(ENV.KB_DIR));

// 4. 健康检查探针（按阶段 12 契约返回 status: "ok" 与 message: "success"）
app.get('/api/health', (req, res) => {
  res.json(
    successResponse(
      {
        status: 'ok',
        timestamp: new Date().toISOString(),
        version: '1.3.0',
        database: 'SQLite (Prisma ORM)',
        storage: ENV.STORAGE_DIR,
        environment: ENV.NODE_ENV
      },
      'success'
    )
  );
});

// 5. 挂载业务路由总入口
app.use('/api', apiRouter);

// 6. 前端静态单页应用托管（生产环境优先托管 dist，开发环境兜底 public）
const distDir = path.resolve(process.cwd(), 'dist');
const publicDir = path.resolve(process.cwd(), 'public');

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/storage')) {
      return next();
    }
    const indexPath = path.join(distDir, 'index.html');
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
    next();
  });
} else if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/storage')) {
      return next();
    }
    const indexPath = path.join(publicDir, 'index.html');
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
    next();
  });
}

// 7. 全局统一错误处理中间件
app.use(errorHandler);

export default app;
