import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
let PDFParseModule = null;
try {
  const pdfModule = require('pdf-parse');
  PDFParseModule = pdfModule.PDFParse || pdfModule;
} catch (e) {
  console.warn('pdf-parse loading warning:', e.message);
}

export async function parsePdfToMarkdown(pdfBuffer, originalFilename, outputMdPath) {
  let extractedText = '';
  try {
    if (PDFParseModule) {
      const parser = new PDFParseModule({ data: pdfBuffer });
      if (typeof parser.load === 'function') {
        await parser.load();
      }
      if (typeof parser.getText === 'function') {
        const res = await parser.getText();
        extractedText = typeof res === 'string' ? res : (res && res.text ? res.text : '');
      } else if (typeof PDFParseModule === 'function') {
        const res = await PDFParseModule(pdfBuffer);
        extractedText = res.text || '';
      }
    }
  } catch (err) {
    console.error('PDF parse failed:', err);
    extractedText = `(PDF 自动解析提示: 解析遇到异常: ${err.message})`;
  }

  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const title = path.basename(originalFilename, path.extname(originalFilename));

  const mdContent = `---
title: ${title}
source: ${originalFilename}
parsed_at: ${now}
tags: [PDF, 自动提取, 知识资料]
---

# 📄 ${title} (PDF 文本提取版)

> 本文档由系统内置 PDF 引擎从原始文档（\`04_PDF_and_References/raw_pdfs/${originalFilename}\`）自动提取生成。
> 各路 AI 助手可直接检索、引用与重新润色此文档。

---

## 📑 提取文本正文

${extractedText.trim() || '*(PDF 未检测到可提取的纯文本内容，可能包含纯扫描图片)*'}
`;

  fs.writeFileSync(outputMdPath, mdContent, 'utf-8');
  return outputMdPath;
}
