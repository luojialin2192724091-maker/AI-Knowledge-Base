/**
 * 阶段 10 - 13: 后端统一类型定义与数据契约
 * 确保前后端核心数据字段 100% 严格一致
 */

// 1. 标准接口响应体
export interface ApiResponse<T = any> {
  code: number; // 200 表示成功，其余为 HTTP/业务错误码
  data: T;
  message: string;
}

// 2. 文件/目录节点
export interface FileNode {
  id: string;
  name: string;
  path: string; // 相对路径，如 wiki/notes.md
  type: 'folder' | 'markdown' | 'pdf' | 'image' | 'code' | 'other';
  size: number;
  updatedAt: string; // ISO 时间戳
  children?: FileNode[]; // 仅当 type === 'folder' 时存在
  storagePath?: string;
  tags?: string[];
  snippet?: string; // 全文检索匹配到的高亮上下文片段
}

// 3. 文档详情
export interface DocumentDetail {
  id: string;
  path: string;
  type: 'markdown' | 'pdf' | 'image' | 'code' | 'folder' | 'other';
  content?: string;
  fileUrl?: string;
  language?: string;
  tags: string[];
  size?: number;
  updatedAt?: string;
  snippet?: string;
}

// 4. 知识库参考来源引用
export interface SourceReference {
  id: string;
  name: string;
  path: string;
  type: string;
  snippet?: string;
}

// 5. AI 对话消息项
export interface ChatMessageItem {
  id?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: SourceReference[];
  timestamp?: string;
}

// 6. 对话会话详情
export interface ChatSessionDetail {
  id: string;
  title: string;
  workspaceId?: string;
  messages: ChatMessageItem[];
  createdAt: string;
  updatedAt: string;
}

// 7. 辅助构造统一成功响应
export function successResponse<T>(data: T, message = 'success', code = 200): ApiResponse<T> {
  return { code, data, message };
}

// 8. 辅助构造统一错误响应
export function errorResponse<T = null>(message = 'error', code = 500, data: T = null as any): ApiResponse<T> {
  return { code, data, message };
}
