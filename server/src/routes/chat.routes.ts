import { Router } from 'express';
import chatController from '../controllers/chat.controller.js';

const router = Router();

// AI 协作与对话路由
router.post('/package-context', (req, res, next) => chatController.packageContext(req, res, next));
router.post('/save-draft', (req, res, next) => chatController.saveDraft(req, res, next));
router.get('/sessions', (req, res, next) => chatController.getSessions(req, res, next));
router.post('/session', (req, res, next) => chatController.createSession(req, res, next));
router.post('/message', (req, res, next) => chatController.appendMessage(req, res, next));
router.get('/prompts', (req, res, next) => chatController.getPrompts(req, res, next));

export default router;
