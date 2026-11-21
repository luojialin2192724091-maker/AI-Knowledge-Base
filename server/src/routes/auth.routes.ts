import { Router } from 'express';
import authController from '../controllers/auth.controller.js';
import { authGuard } from '../middlewares/authGuard.js';

const router = Router();

// 认证与注册路由（免鉴权）
router.post('/register', (req, res, next) => authController.register(req, res, next));
router.post('/login', (req, res, next) => authController.login(req, res, next));
router.post('/refresh', (req, res, next) => authController.refresh(req, res, next));

// 获取当前用户信息（需鉴权）
router.get('/me', authGuard, (req, res, next) => authController.getMe(req, res, next));
router.delete('/me', authGuard, (req, res, next) => authController.deleteAccount(req, res, next));

export default router;
