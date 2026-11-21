import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import apiRouter from './routes/index.js';
import { authGuard } from './middlewares/authGuard.js';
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

// 3. 动态业务资源静态托管（私有文件需携带 Bearer Token 进行访问保护）
app.use('/uploads', authGuard, express.static(ENV.STORAGE_DIR));
app.use('/storage', authGuard, express.static(ENV.STORAGE_DIR));
// 兼容旧知识库原始文件静态访问
app.use('/uploads/kb', authGuard, express.static(ENV.KB_DIR));

// 4. 健康检查与系统状态探针（兼容 /api/health 与 /api/status）
app.get(['/api/health', '/api/status'], (req, res) => {
  const payload = {
    status: 'ok',
    primaryIp: '云端已就绪 (Render)',
    mobileUrl: 'https://ai-knowledge-base-drro.onrender.com',
    timestamp: new Date().toISOString(),
    version: '1.3.0',
    database: 'SQLite (Prisma ORM)',
    storage: ENV.STORAGE_DIR,
    environment: ENV.NODE_ENV
  };
  res.json({
    code: 200,
    message: 'success',
    data: payload,
    ...payload
  });
});

// 5. 挂载业务路由总入口
app.use('/api', apiRouter);

// 6. 前端静态单页应用托管与 SPA 路由回退 (Production Static Hosting & SPA Fallback)
// 当 NODE_ENV 为 production 或打包产物存在时，优先匹配 ../dist 与 dist
const candidateDistDirs = [
  process.env.FRONTEND_DIST_DIR,
  path.resolve(process.cwd(), '../dist'),
  path.resolve(process.cwd(), 'dist'),
  path.resolve(process.cwd(), '../public'),
  path.resolve(process.cwd(), 'public')
].filter(Boolean) as string[];

let resolvedFrontendDir: string | null = null;
for (const dir of candidateDistDirs) {
  if (fs.existsSync(dir) && fs.existsSync(path.join(dir, 'index.html'))) {
    resolvedFrontendDir = dir;
    break;
  }
}

if (resolvedFrontendDir) {
  app.use(express.static(resolvedFrontendDir));
  // SPA 前端路由回退：所有非 /api/*、/uploads/*、/storage/* 的 GET 请求统一返回 index.html
  app.use((req, res, next) => {
    if (
      req.method !== 'GET' ||
      req.path.startsWith('/api') ||
      req.path.startsWith('/uploads') ||
      req.path.startsWith('/storage')
    ) {
      return next();
    }
    const indexPath = path.join(resolvedFrontendDir!, 'index.html');
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
    next();
  });
}

// 7. 全局统一错误处理中间件
app.use(errorHandler);

// 8. 当作为主执行文件运行（如 node dist/app.js）时，自动拉起监听服务
const isDirectRun = process.argv[1] && (
  process.argv[1].endsWith('app.js') ||
  process.argv[1].endsWith('app.ts')
);

if (isDirectRun) {
  const port = Number(process.env.PORT) || ENV.PORT || 3000;
  // 确保初始默认工作区与基础节点
  import('./services/workspaceService.js').then(({ default: workspaceService }) => {
    import('./services/fileService.js').then(({ default: fileService }) => {
      workspaceService.getDefaultWorkspace().then((defaultWs) => {
        fileService.ensureInitialNodes(defaultWs.id).catch(() => {});
      }).catch(() => {});
    });
  });

  app.listen(port, () => {
    console.log('====================================================');
    console.log(`🚀 [Production] AI 通用知识库服务已启动!`);
    console.log(`📡 服务监听端口: http://0.0.0.0:${port}`);
    console.log(`📚 API 接口前缀: http://0.0.0.0:${port}/api`);
    console.log(`📁 动态存储目录: ${ENV.STORAGE_DIR}`);
    console.log(`💾 数据库: ${ENV.DATABASE_URL}`);
    console.log('====================================================');
  });
}

export default app;
