import fs from 'fs';
import path from 'path';

export function recordImageToCatalog(catalogPath, relativePath, description, tags = '') {
  try {
    if (!fs.existsSync(catalogPath)) {
      const header = `# 🖼️ 图片与视觉素材元数据索引 (image_catalog.md)\n\n| 文件名与相对路径 | 上传日期 | 标签与关键词 | 描述与用途 |\n| :--- | :--- | :--- | :--- |\n`;
      fs.writeFileSync(catalogPath, header, 'utf-8');
    }
    const today = new Date().toISOString().slice(0, 10);
    const tagText = tags || '用户上传, 素材';
    const descText = description || '素材插图';
    const row = `| \`${relativePath}\` | ${today} | ${tagText} | ${descText} |\n`;
    fs.appendFileSync(catalogPath, row, 'utf-8');
  } catch (err) {
    console.error('Failed to append to image_catalog:', err);
  }
}
