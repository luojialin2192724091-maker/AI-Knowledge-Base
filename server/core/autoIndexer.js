import fs from 'fs';
import path from 'path';

function getFirstHeadingOrTitle(filePath, defaultName) {
  try {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.md' || ext === '.txt') {
      const content = fs.readFileSync(filePath, 'utf-8');
      const lines = content.split('\n');
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('# ')) {
          return trimmed.replace(/^#\s+/, '').trim();
        }
      }
    }
  } catch (e) {
    // ignore
  }
  return defaultName;
}

export function generateIndex(baseDir) {
  const sections = [
    { dir: '01_Notes_and_Docs', title: '📁 01_Notes_and_Docs/ (笔记与长文档)' },
    { dir: '02_Prompts_and_Rules', title: '📁 02_Prompts_and_Rules/ (提示词与写作规范)' },
    { dir: '03_Code_and_Snippets', title: '📁 03_Code_and_Snippets/ (代码与脚本库)' },
    { dir: '04_PDF_and_References', title: '📁 04_PDF_and_References/ (PDF文献与解析结果)' },
    { dir: '05_Assets_and_Images', title: '📁 05_Assets_and_Images/ (多媒体素材中心)' },
    { dir: '99_AI_Inbox', title: '📁 99_AI_Inbox/ (AI 暂存收件箱)' }
  ];

  const now = new Date();
  const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  let md = `# 📚 知识库全局总索引 (INDEX.md)\n\n`;
  md += `> 本文件由 AI Knowledge App 自动生成与增量维护。每次添加、修改或删除文件，系统均会自动同步更新本索引。各类 AI 助手请优先查阅本索引快速定位所需资料。\n`;
  md += `> *最后更新时间：${timeStr}*\n\n---\n\n## 🗂️ 目录与文件速览\n\n`;

  for (const sec of sections) {
    const targetDir = path.join(baseDir, sec.dir);
    md += `### ${sec.title}\n`;
    if (!fs.existsSync(targetDir)) {
      md += `*暂无文件*\n\n`;
      continue;
    }

    const files = [];
    function scan(currentPath, relPrefix) {
      const entries = fs.readdirSync(currentPath, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const full = path.join(currentPath, entry.name);
        const rel = path.join(relPrefix, entry.name).replace(/\\/g, '/');
        if (entry.isDirectory()) {
          scan(full, rel);
        } else {
          files.push({ full, rel, name: entry.name });
        }
      }
    }
    scan(targetDir, sec.dir);

    if (files.length === 0) {
      md += `*暂无文件*\n\n`;
    } else {
      for (const f of files) {
        const title = getFirstHeadingOrTitle(f.full, f.name);
        md += `- [${f.rel}](${f.rel}) - ${title}\n`;
      }
      md += `\n`;
    }
  }

  const indexPath = path.join(baseDir, 'INDEX.md');
  fs.writeFileSync(indexPath, md, 'utf-8');
  return indexPath;
}
