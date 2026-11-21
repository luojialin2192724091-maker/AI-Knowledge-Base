/**
 * 阶段 11 - 13: 后端业务数据传输对象 (DTOs)
 */

export interface CreateNodeDTO {
  workspaceId?: string;
  parentId?: string | null;
  name: string;
  type?: 'folder' | 'markdown' | 'pdf' | 'image' | 'code' | 'other';
  content?: string;
  tags?: string[];
  description?: string;
  folder?: string;
}

export interface UpdateFileContentDTO {
  content: string;
  tags?: string[];
}

export interface CreateFileDTO {
  folder?: string;
  name: string;
  content?: string;
  type?: 'folder' | 'markdown' | 'pdf' | 'image' | 'code' | 'other';
  tags?: string[];
  description?: string;
}

export interface UpdateFileDTO {
  path: string;
  content: string;
}

export interface CreateWorkspaceDTO {
  name: string;
  rootDir?: string;
}

export interface RegisterUserDTO {
  email: string;
  username: string;
  password: string;
}

export interface LoginUserDTO {
  email: string;
  password: string;
}

export interface PackageContextDTO {
  paths: string[];
  userPrompt?: string;
}

export interface SaveDraftDTO {
  title: string;
  content: string;
  model?: string;
}

export interface ChatStreamDTO {
  sessionId?: string;
  workspaceId?: string;
  userId?: string;
  message: string;
  referencedFileIds?: string[];
  enableRag?: boolean;
}
