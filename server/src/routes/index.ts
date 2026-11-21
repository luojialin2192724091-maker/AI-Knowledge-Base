import { Router } from 'express';
import filesRoutes from './files.routes.js';
import authRoutes from './auth.routes.js';
import chatRoutes from './chat.routes.js';

const apiRouter = Router();

// 挂载各领域模块路由
apiRouter.use('/files', filesRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/chat', chatRoutes);

export default apiRouter;
