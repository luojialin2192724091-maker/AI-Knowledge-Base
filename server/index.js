import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import QRCode from 'qrcode';
import { generateIndex } from './core/autoIndexer.js';
import { parsePdfToMarkdown } from './core/pdfParser.js';
import { recordImageToCatalog } from './core/imageCatalog.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const KB_DIR = process.env.KB_DIR || path.join(ROOT_DIR, 'knowledge_base');
const PUBLIC_DIR = process.env.PUBLIC_DIR || path.join(ROOT_DIR, 'public');
const STORAGE_DIR = process.env.STORAGE_DIR || path.join(ROOT_DIR, 'storage', 'uploads');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Static frontend
app.use(express.static(PUBLIC_DIR));
app.use('/src', express.static(path.join(ROOT_DIR, 'src')));

// Dynamic user file storage (Phase 09: Dynamic & Static Separation)
app.use('/storage/uploads', express.static(STORAGE_DIR));
// Backward compatibility for existing knowledge base paths
app.use('/assets', express.static(path.join(KB_DIR, '05_Assets_and_Images')));
app.use('/raw_pdfs', express.static(path.join(KB_DIR, '04_PDF_and_References', 'raw_pdfs')));

// Multer storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 } // 100MB
});

function getLocalIPs() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name]) {
      if (net.family === 'IPv4' && !net.internal && !net.address.startsWith('169.254')) {
        ips.push({ name, address: net.address });
      }
    }
  }
  // Sort WLAN / Wi-Fi to top
  ips.sort((a, b) => {
    const aWlan = /wlan|wi-fi|无线|en0|eth0/i.test(a.name);
    const bWlan = /wlan|wi-fi|无线|en0|eth0/i.test(b.name);
    if (aWlan && !bWlan) return -1;
    if (!aWlan && bWlan) return 1;
    return 0;
  });
  return ips;
}

// 1. Status & QR Code API
app.get('/api/status', async (req, res) => {
  const ips = getLocalIPs();
  const primaryIp = ips.length > 0 ? ips[0].address : 'localhost';
  const mobileUrl = `http://${primaryIp}:${PORT}`;
  let qrCodeDataUrl = '';
  try {
    qrCodeDataUrl = await QRCode.toDataURL(mobileUrl, { margin: 2, scale: 6 });
  } catch (e) {
    console.error('QR generation failed:', e);
  }

  res.json({
    status: 'ok',
    version: '1.3.0',
    port: PORT,
    ips,
    primaryIp,
    mobileUrl,
    qrCodeDataUrl,
    kbDir: KB_DIR
  });
});

// Version & Update Check API
app.get('/api/version', (req, res) => {
  const apkPath = path.join(ROOT_DIR, 'AI_Knowledge_App.apk');
  let apkSize = '7.95 MB';
  try {
    if (fs.existsSync(apkPath)) {
      apkSize = (fs.statSync(apkPath).size / 1024 / 1024).toFixed(2) + ' MB';
    }
  } catch (e) {}

  res.json({
    version: '1.3.0',
    versionCode: 3,
    releaseDate: '2026-11-20',
    minSupportedVersion: '1.0.0',
    changelog: [
      '🎨 全新 UI 升级与明暗主题切换（支持 ☀️ 浅色明亮 / 🌙 深色沉浸模式）',
      '📑 文章大纲视图 (TOC)：长文档、规范与周报一键目录层级定位与平滑跳转',
      '📊 实时字数与阅读时长统计：自动统计中英文字数与阅读耗时',
      '📤 全能导出分发中心：一键导出 Markdown、出版级排版 PDF 打印、富文本与库内路径复制',
      '💻 代码块体验增强：智能识别语言类型并提供一键免选复制',
      '🤖 AI 快捷指令胶囊：内置精炼润色、核心要点提炼、转知识卡片、代码审查预设',
      '🗂️ 最近文档标签栏：顶部快速标签，多笔记自由无缝切换'
    ],
    apkDownloadUrl: '/api/download/apk',
    apkSize,
    githubRepoUrl: 'https://github.com/luojialin2192724091-maker/AI-Knowledge-Base'
  });
});

// Direct APK Download Endpoint
app.get('/api/download/apk', (req, res) => {
  const apkPath = path.join(ROOT_DIR, 'AI_Knowledge_App.apk');
  if (fs.existsSync(apkPath)) {
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="AI_Knowledge_App_v1.3.0.apk"');
    fs.createReadStream(apkPath).pipe(res);
  } else {
    res.status(404).json({ error: 'APK 安装包暂未在服务端就绪' });
  }
});

// 2. Directory Tree & Files API
function buildFileTree(dirPath, relativeTo = KB_DIR) {
  const result = [];
  if (!fs.existsSync(dirPath)) return result;

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  // Directories first, then files
  const sorted = entries.sort((a, b) => {
    if (a.isDirectory() && !b.isDirectory()) return -1;
    if (!a.isDirectory() && b.isDirectory()) return 1;
    return a.name.localeCompare(b.name, 'zh');
  });

  for (const entry of sorted) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const fullPath = path.join(dirPath, entry.name);
    const relPath = path.relative(relativeTo, fullPath).replace(/\\/g, '/');

    if (entry.isDirectory()) {
      result.push({
        type: 'directory',
        name: entry.name,
        relPath,
        children: buildFileTree(fullPath, relativeTo)
      });
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      const stat = fs.statSync(fullPath);
      result.push({
        type: 'file',
        name: entry.name,
        relPath,
        ext,
        size: stat.size,
        updatedAt: stat.mtime
      });
    }
  }
  return result;
}

app.get('/api/tree', (req, res) => {
  try {
    const tree = buildFileTree(KB_DIR);
    res.json({ success: true, tree });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Read File
app.get('/api/file', (req, res) => {
  const relPath = req.query.path;
  if (!relPath) return res.status(400).json({ error: 'Missing path query' });

  const safePath = path.normalize(path.join(KB_DIR, relPath));
  if (!safePath.startsWith(KB_DIR)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  if (!fs.existsSync(safePath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  try {
    const stat = fs.statSync(safePath);
    const ext = path.extname(safePath).toLowerCase();
    const isText = ['.md', '.txt', '.json', '.js', '.py', '.sh', '.css', '.html'].includes(ext);

    if (isText) {
      const content = fs.readFileSync(safePath, 'utf-8');
      res.json({
        success: true,
        path: relPath,
        name: path.basename(safePath),
        ext,
        size: stat.size,
        updatedAt: stat.mtime,
        content
      });
    } else {
      res.json({
        success: true,
        path: relPath,
        name: path.basename(safePath),
        ext,
        size: stat.size,
        updatedAt: stat.mtime,
        binary: true,
        url: ext === '.pdf' ? `/raw_pdfs/${path.basename(safePath)}` : `/assets/${relPath.replace(/^05_Assets_and_Images\/?/, '')}`
      });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Save / Create File
app.post('/api/file', (req, res) => {
  const { path: relPath, content } = req.body;
  if (!relPath) return res.status(400).json({ error: 'Missing file path' });

  const safePath = path.normalize(path.join(KB_DIR, relPath));
  if (!safePath.startsWith(KB_DIR)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    const dir = path.dirname(safePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(safePath, content ?? '', 'utf-8');

    // Trigger auto indexer if not INDEX.md itself
    if (path.basename(safePath) !== 'INDEX.md') {
      try {
        generateIndex(KB_DIR);
      } catch (ie) {
        console.error('AutoIndexer failed:', ie);
      }
    }

    res.json({ success: true, path: relPath });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Delete File
app.delete('/api/file', (req, res) => {
  const relPath = req.query.path;
  if (!relPath) return res.status(400).json({ error: 'Missing path query' });

  const safePath = path.normalize(path.join(KB_DIR, relPath));
  if (!safePath.startsWith(KB_DIR)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    if (fs.existsSync(safePath)) {
      fs.unlinkSync(safePath);
      generateIndex(KB_DIR);
    }
    res.json({ success: true, deleted: relPath });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Upload Image
app.post('/api/upload/image', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No image uploaded' });

  try {
    const now = new Date();
    const monthFolder = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const targetFolder = path.join(KB_DIR, '05_Assets_and_Images', monthFolder);
    if (!fs.existsSync(targetFolder)) {
      fs.mkdirSync(targetFolder, { recursive: true });
    }

    const ext = path.extname(req.file.originalname) || '.png';
    const baseClean = path.basename(req.file.originalname, ext).replace(/[^\w\u4e00-\u9fa5-_]/g, '_');
    const timestamp = Date.now().toString().slice(-6);
    const finalFilename = `${baseClean}_${timestamp}${ext}`;
    const fullPath = path.join(targetFolder, finalFilename);

    fs.writeFileSync(fullPath, req.file.buffer);

    const relCatalogPath = `05_Assets_and_Images/${monthFolder}/${finalFilename}`;
    const markdownRelPath = `../05_Assets_and_Images/${monthFolder}/${finalFilename}`;

    // Catalog register
    const catalogFile = path.join(KB_DIR, '05_Assets_and_Images', 'image_catalog.md');
    recordImageToCatalog(catalogFile, relCatalogPath, req.body.description || baseClean, req.body.tags || '图片素材');

    res.json({
      success: true,
      filename: finalFilename,
      relPath: relCatalogPath,
      markdownSnippet: `![${req.body.description || baseClean}](${markdownRelPath})`,
      previewUrl: `/assets/${monthFolder}/${finalFilename}`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Upload PDF (Auto Parse to Markdown)
app.post('/api/upload/pdf', upload.single('pdf'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No PDF uploaded' });

  try {
    const originalName = req.file.originalname;
    const rawPdfDir = path.join(KB_DIR, '04_PDF_and_References', 'raw_pdfs');
    const parsedMdDir = path.join(KB_DIR, '04_PDF_and_References', 'parsed_md');

    if (!fs.existsSync(rawPdfDir)) fs.mkdirSync(rawPdfDir, { recursive: true });
    if (!fs.existsSync(parsedMdDir)) fs.mkdirSync(parsedMdDir, { recursive: true });

    const rawPdfPath = path.join(rawPdfDir, originalName);
    fs.writeFileSync(rawPdfPath, req.file.buffer);

    // Auto extract text to parsed_md/xxx.md
    const baseName = path.basename(originalName, path.extname(originalName));
    const outputMdPath = path.join(parsedMdDir, `${baseName}.md`);
    await parsePdfToMarkdown(req.file.buffer, originalName, outputMdPath);

    // Trigger auto indexer
    generateIndex(KB_DIR);

    res.json({
      success: true,
      rawPdfPath: `04_PDF_and_References/raw_pdfs/${originalName}`,
      parsedMdPath: `04_PDF_and_References/parsed_md/${baseName}.md`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 8. AI Context Packager
app.post('/api/ai/package', (req, res) => {
  const { paths, userPrompt } = req.body;
  try {
    const agentsPath = path.join(KB_DIR, 'AGENTS.md');
    const agentsContent = fs.existsSync(agentsPath) ? fs.readFileSync(agentsPath, 'utf-8') : '';

    let packageText = `### 【资料库上下文协议 (AGENTS.md 准则)】\n${agentsContent}\n\n---\n\n`;

    if (Array.isArray(paths) && paths.length > 0) {
      for (const p of paths) {
        const full = path.join(KB_DIR, p);
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
          const content = fs.readFileSync(full, 'utf-8');
          packageText += `### 📄 引用文档：\`${p}\`\n\`\`\`markdown\n${content}\n\`\`\`\n\n`;
        }
      }
    }

    if (userPrompt) {
      packageText += `### 🎯 用户任务指令：\n${userPrompt}\n`;
    } else {
      packageText += `### 🎯 用户任务指令：\n请根据上述资料与规范，协助我完善/重写此部分内容。\n`;
    }

    res.json({ success: true, context: packageText });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 9. AI Writeback
app.post('/api/ai/writeback', (req, res) => {
  const { content, mode, targetPath, title, aiModel } = req.body;
  if (!content) return res.status(400).json({ error: 'Content is empty' });

  try {
    const now = new Date();
    const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    let savedPath = '';

    if (mode === 'overwrite' && targetPath) {
      const full = path.join(KB_DIR, targetPath);
      fs.writeFileSync(full, content, 'utf-8');
      savedPath = targetPath;
    } else {
      // Draft mode (default)
      const cleanTitle = (title || 'ai_response').replace(/[^\w\u4e00-\u9fa5-_]/g, '_');
      const filename = `${cleanTitle}_${Date.now().toString().slice(-5)}.md`;
      const draftDir = path.join(KB_DIR, '99_AI_Inbox', 'new_drafts');
      if (!fs.existsSync(draftDir)) fs.mkdirSync(draftDir, { recursive: true });
      const full = path.join(draftDir, filename);
      fs.writeFileSync(full, content, 'utf-8');
      savedPath = `99_AI_Inbox/new_drafts/${filename}`;
    }

    // Append to changelog.md
    const changelogPath = path.join(KB_DIR, '99_AI_Inbox', 'changelog.md');
    if (fs.existsSync(changelogPath)) {
      const modelName = aiModel || '外部 AI 助手';
      const actionType = mode === 'overwrite' ? '覆盖更新' : '生成新草稿';
      const summary = title || '文档更新或新生成';
      const row = `| ${timeStr} | ${modelName} | \`${savedPath}\` | ${actionType} | ${summary} |\n`;
      fs.appendFileSync(changelogPath, row, 'utf-8');
    }

    generateIndex(KB_DIR);

    res.json({ success: true, savedPath });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SPA Fallback & Direct Document Access Handler
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  const rawPath = decodeURIComponent(req.path.replace(/^\//, ''));
  if (rawPath) {
    const safeKbPath = path.normalize(path.join(KB_DIR, rawPath));
    if (safeKbPath.startsWith(KB_DIR) && fs.existsSync(safeKbPath) && fs.statSync(safeKbPath).isFile()) {
      return res.redirect(`/?file=${encodeURIComponent(rawPath)}`);
    }
  }
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// Start Server
app.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalIPs();
  console.log(`\n==================================================`);
  console.log(`🚀 AI 通用知识库服务已启动！`);
  console.log(`💻 电脑本机访问: http://localhost:${PORT}`);
  ips.forEach(ip => {
    console.log(`📱 手机局域网访问 (${ip.name}): http://${ip.address}:${PORT}`);
  });
  console.log(`📂 知识库本地路径: ${KB_DIR}`);
  console.log(`==================================================\n`);
});
