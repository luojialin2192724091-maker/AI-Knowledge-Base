import { Router } from 'express';
import multer from 'multer';
import filesController from '../controllers/files.controller.js';
import pathSecurityMiddleware from '../middlewares/pathSecurity.js';
import { validateRequest, createNodeSchema, updateContentSchema, searchSchema } from '../middlewares/validate.js';

const router = Router();

// 配置文件上传处理（采用内存存储 Buffer，方便进行编码纠正与 PDF/MD 内容索引解析）
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 100 * 1024 * 1024 // 单文件最大 100MB
  }
});

// 应用路径安全防穿越中间件
router.use(pathSecurityMiddleware);

// 1. 获取目录树
router.get('/tree', (req, res, next) => filesController.getDirectoryTree(req, res, next));
router.get('/directory-tree', (req, res, next) => filesController.getDirectoryTree(req, res, next));

// 2. 获取文档详情
router.get('/document', (req, res, next) => filesController.getDocument(req, res, next));
router.get('/document/:fileId', (req, res, next) => filesController.getDocument(req, res, next));

// 3. 创建目录或文件节点
router.post('/', validateRequest({ body: createNodeSchema }), (req, res, next) =>
  filesController.createNode(req, res, next)
);
router.post('/node', validateRequest({ body: createNodeSchema }), (req, res, next) =>
  filesController.createNode(req, res, next)
);
router.post('/create', validateRequest({ body: createNodeSchema }), (req, res, next) =>
  filesController.createNode(req, res, next)
);

// 4. 更新文件正文内容
router.put('/:fileId', validateRequest({ body: updateContentSchema }), (req, res, next) =>
  filesController.updateContent(req, res, next)
);
router.put('/content', validateRequest({ body: updateContentSchema }), (req, res, next) =>
  filesController.updateContent(req, res, next)
);
router.post('/save', validateRequest({ body: updateContentSchema }), (req, res, next) =>
  filesController.updateContent(req, res, next)
);
router.put('/:fileId/content', validateRequest({ body: updateContentSchema }), (req, res, next) =>
  filesController.updateContent(req, res, next)
);

// 5. 批量文件上传与自动索引提取
router.post('/upload', upload.any(), (req, res, next) =>
  filesController.uploadFiles(req, res, next)
);

// 6. 删除节点与物理文件
router.delete('/delete', (req, res, next) => filesController.deleteNode(req, res, next));
router.delete('/:fileId', (req, res, next) => filesController.deleteNode(req, res, next));
router.delete('/node/:fileId', (req, res, next) => filesController.deleteNode(req, res, next));

// 7. 全文检索与高亮片段
router.get('/search', validateRequest({ query: searchSchema }), (req, res, next) =>
  filesController.searchFiles(req, res, next)
);

// 8. 辅助接口：目录选项与 3D 陈列列表
router.get('/folders', (req, res, next) => filesController.getFolders(req, res, next));
router.get('/shelf', (req, res, next) => filesController.getShelf(req, res, next));

export default router;
