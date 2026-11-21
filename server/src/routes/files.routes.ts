import { Router } from 'express';
import filesController from '../controllers/files.controller.js';
import pathSecurityMiddleware from '../middlewares/pathSecurity.js';

const router = Router();

// 应用路径防穿越与安全沙箱中间件
router.use(pathSecurityMiddleware);

// 路由定义（职责分离，仅绑定路由与控制器）
router.get('/tree', (req, res, next) => filesController.getTree(req, res, next));
router.get('/document', (req, res, next) => filesController.getDocument(req, res, next));
router.post('/save', (req, res, next) => filesController.saveDocument(req, res, next));
router.post('/create', (req, res, next) => filesController.createFile(req, res, next));
router.delete('/delete', (req, res, next) => filesController.deleteFile(req, res, next));
router.get('/search', (req, res, next) => filesController.search(req, res, next));
router.get('/folders', (req, res, next) => filesController.getFolders(req, res, next));
router.get('/shelf', (req, res, next) => filesController.getShelf(req, res, next));

export default router;
