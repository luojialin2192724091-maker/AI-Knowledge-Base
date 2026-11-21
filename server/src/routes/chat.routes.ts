import { Router } from 'express';
import chatController from '../controllers/chat.controller.js';

const router = Router();

// 1. SSE 核心流式对话接口
router.post('/stream', (req, res, next) => chatController.stream(req, res, next));

// 2. 会话管理 CRUD 接口
router.get('/sessions', (req, res, next) => chatController.getSessions(req, res, next));
router.get('/sessions/:sessionId', (req, res, next) => chatController.getSessionDetail(req, res, next));
router.delete('/sessions/:sessionId', (req, res, next) => chatController.deleteSession(req, res, next));

// 3. 上下文与草稿箱
router.post('/package-context', (req, res, next) => chatController.packageContext(req, res, next));
router.post('/save-draft', (req, res, next) => chatController.saveDraft(req, res, next));
router.get('/prompts', (req, res, next) => chatController.getPrompts(req, res, next));

export default router;
