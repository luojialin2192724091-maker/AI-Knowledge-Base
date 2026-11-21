import { Router } from 'express';
import authController from '../controllers/auth.controller.js';

const router = Router();

// 认证与用户画像路由
router.post('/register', (req, res, next) => authController.register(req, res, next));
router.post('/login', (req, res, next) => authController.login(req, res, next));
router.get('/me', (req, res, next) => authController.getMe(req, res, next));

export default router;
