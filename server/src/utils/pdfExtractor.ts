import { createRequire } from 'module';

const require = createRequire(import.meta.url);

/**
 * 轻量 PDF 纯文本提取器
 * 提取 PDF 文件中的文字用于全文检索索引 contentIndex
 */
export async function extractTextFromPdf(pdfBuffer: Buffer): Promise<string> {
  try {
    const pdfModule = require('pdf-parse');
    const PDFParse = pdfModule.PDFParse || pdfModule;

    if (typeof PDFParse === 'function') {
      const parser = new PDFParse({ data: pdfBuffer });
      if (typeof parser.load === 'function') {
        await parser.load();
      }
      if (typeof parser.getText === 'function') {
        const res = await parser.getText();
        if (typeof res === 'string') return res;
        if (res && res.text) return res.text;
        if (res && Array.isArray(res.pages)) {
          return res.pages.map((p: any) => p.text || '').join('\n');
        }
      }
    }
  } catch (err: any) {
    console.warn(`[PDFExtractor] 提取 PDF 纯文本告警: ${err.message}`);
  }
  return '';
}

export default extractTextFromPdf;
