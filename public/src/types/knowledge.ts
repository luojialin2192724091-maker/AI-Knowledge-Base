/**
 * 全局统一数据结构契约定义 (Data Contract)
 * 阶段 08：数据分离与类型体系
 */

// 1. 标准接口响应体
export interface ApiResponse<T> {
  code: number; // 200 表示成功，其余为错误码
  data: T;
  message: string;
}

// 2. 文件/目录节点
export interface FileNode {
  id: string; // 唯一标识，如 "node_01_notes"
  name: string; // 文件名，含后缀如 "notes.md"
  path: string; // 相对路径，如 "01_Notes_and_Docs/projects/welcome.md"
  type: 'folder' | 'markdown' | 'pdf' | 'image' | 'code' | 'other';
  size: number; // 字节数
  updatedAt: string; // ISO 8601 时间戳
  children?: FileNode[]; // 仅当 type === 'folder' 时存在
}

// 3. 文档详情
export interface DocumentDetail {
  id: string;
  path: string;
  type: 'markdown' | 'pdf' | 'image' | 'code';
  content?: string; // Markdown 或代码纯文本内容
  fileUrl?: string; // PDF 或图片的访问 URL / Blob 地址
  language?: string; // 代码文件语言类型，如 'c' | 'python' | 'javascript' | 'html' | 'css'
  tags: string[];
  size?: number;
  updatedAt?: string;
}

// 4. 3D 弧形陈列磁带实体 (Leon Vasari Shelf Card)
export interface ShelfTapeItem {
  id: number;
  path: string;
  year: number;
  title: string;
  jpTitle: string;
  romaji: string;
  category: string;
  ext: string;
  size: string;
  palette: string[];
  accent: string;
  synopsis: string;
  note: string;
}

// 5. AI 对话与审计记录
export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  model?: string;
  contextPaths?: string[];
}

// 6. AI 预设提示词芯片
export interface AiPromptPreset {
  id: string;
  label: string;
  prompt: string;
}

// 7. 文件上传结果
export interface UploadResult {
  path: string;
  markdownSnippet: string;
  size: number;
  filename: string;
}

// 8. 文档保存结果
export interface SaveResult {
  path: string;
  size: number;
  updatedAt: string;
}
