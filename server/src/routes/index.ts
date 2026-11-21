import { Router } from 'express';
import filesRoutes from './files.routes.js';
import workspacesRoutes from './workspaces.routes.js';
import authRoutes from './auth.routes.js';
import chatRoutes from './chat.routes.js';
import chatController from '../controllers/chat.controller.js';
import { authGuard } from '../middlewares/authGuard.js';

const apiRouter = Router();

// 1. 认证模块（注册、登录、刷新等）
apiRouter.use('/auth', authRoutes);

// 2. 业务模块挂载 authGuard 全局鉴权守卫
apiRouter.use('/workspaces', authGuard, workspacesRoutes);
apiRouter.use('/files', authGuard, filesRoutes);
apiRouter.use('/chat', authGuard, chatRoutes);

// 3. 会话快捷别名路由 (需鉴权)
apiRouter.get('/sessions/:sessionId', authGuard, (req, res, next) => chatController.getSessionDetail(req, res, next));
apiRouter.delete('/sessions/:sessionId', authGuard, (req, res, next) => chatController.deleteSession(req, res, next));

export default apiRouter;
