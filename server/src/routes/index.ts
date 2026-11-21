import { Router } from 'express';
import filesRoutes from './files.routes.js';
import workspacesRoutes from './workspaces.routes.js';
import authRoutes from './auth.routes.js';
import chatRoutes from './chat.routes.js';
import chatController from '../controllers/chat.controller.js';

const apiRouter = Router();

// 挂载各领域模块路由
apiRouter.use('/workspaces', workspacesRoutes);
apiRouter.use('/files', filesRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/chat', chatRoutes);

// 会话快捷别名路由 (支持 /api/sessions/:sessionId)
apiRouter.get('/sessions/:sessionId', (req, res, next) => chatController.getSessionDetail(req, res, next));
apiRouter.delete('/sessions/:sessionId', (req, res, next) => chatController.deleteSession(req, res, next));

export default apiRouter;
