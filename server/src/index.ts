import app from './app.js';
import { ENV } from './config/env.js';
import workspaceService from './services/workspaceService.js';
import fileService from './services/fileService.js';

async function bootstrap() {
  try {
    // 自动确保默认工作区与种子数据就绪
    const defaultWs = await workspaceService.getDefaultWorkspace();
    await fileService.ensureInitialNodes(defaultWs.id);

    const port = ENV.PORT;
    const server = app.listen(port, () => {
      console.log('====================================================');
      console.log(`🚀 AI 通用知识库后端服务 (Phase 11) 启动成功!`);
      console.log(`📡 服务监听端口: http://localhost:${port}`);
      console.log(`📚 API 接口前缀: http://localhost:${port}/api`);
      console.log(`📁 动态存储目录: ${ENV.STORAGE_DIR}`);
      console.log(`💾 本地数据库: ${ENV.DATABASE_URL}`);
      console.log('====================================================');
    });

    const shutdown = () => {
      console.log('\n🛑 正在平滑关闭知识库后端服务...');
      server.close(() => {
        console.log('✅ 服务已安全关闭。');
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error('❌ 后端服务启动失败:', error);
    process.exit(1);
  }
}

bootstrap();
