import { Router } from 'express';
import workspacesController from '../controllers/workspaces.controller.js';
import chatController from '../controllers/chat.controller.js';
import pathSecurityMiddleware from '../middlewares/pathSecurity.js';
import { validateRequest, searchSchema } from '../middlewares/validate.js';

const router = Router();

router.use(pathSecurityMiddleware);

// 1. 获取默认工作区
router.get('/default', (req, res, next) => workspacesController.getDefault(req, res, next));

// 2. 获取所有工作区与创建工作区
router.get('/', (req, res, next) => workspacesController.getAll(req, res, next));
router.post('/', (req, res, next) => workspacesController.create(req, res, next));

// 3. 获取指定工作区的目录树与检索
router.get('/:workspaceId/tree', (req, res, next) => workspacesController.getTree(req, res, next));
router.get('/:workspaceId/search', validateRequest({ query: searchSchema }), (req, res, next) =>
  workspacesController.search(req, res, next)
);
router.get('/:workspaceId/sessions', (req, res, next) => chatController.getSessions(req, res, next));

export default router;
