/**
 * 阶段 09: 动静分离 - 动态业务文件 URL 动态解析与环境抽象工具
 * 彻底消除代码中写死的本地路径 (如 d:\新建文件夹\knowledge_base) 或固定端口前缀
 */

/**
 * 获取当前环境配置的动态文件基础访问 URL
 * 优先读取 Vite 环境变量 VITE_STATIC_FILE_BASE_URL，降级支持 window.__ENV__
 */
export function getStaticFileBaseUrl(): string {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_STATIC_FILE_BASE_URL) {
      return import.meta.env.VITE_STATIC_FILE_BASE_URL;
    }
  } catch (e) {
    // 忽略非 ESM 环境下的报错
  }

  if (typeof window !== 'undefined') {
    const win = window as any;
    if (win.__ENV__ && win.__ENV__.VITE_STATIC_FILE_BASE_URL) {
      return win.__ENV__.VITE_STATIC_FILE_BASE_URL;
    }
    if (win.VITE_STATIC_FILE_BASE_URL) {
      return win.VITE_STATIC_FILE_BASE_URL;
    }
  }

  // 默认生产与本地统一虚拟路径规范
  return '/storage/uploads';
}

/**
 * 获取当前环境配置的后端 API 接口前缀
 */
export function getApiBaseUrl(): string {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) {
      return import.meta.env.VITE_API_BASE_URL;
    }
  } catch (e) {
    // 忽略报错
  }

  if (typeof window !== 'undefined') {
    const win = window as any;
    if (win.__ENV__ && win.__ENV__.VITE_API_BASE_URL) {
      return win.__ENV__.VITE_API_BASE_URL;
    }
    if (win.VITE_API_BASE_URL) {
      return win.VITE_API_BASE_URL;
    }
  }

  return '/api';
}

/**
 * 动态拼接用户上传的动态业务文件（图片、PDF、附件）的完整访问 URL
 * 严禁在 UI 组件内写死绝对路径或固定端口
 * 
 * @param relativePath 用户文件相对路径 (如 "images/2026-11/avatar.png" 或 "05_Assets_and_Images/test.png")
 * @returns 规范化的静态资源访问 URL
 */
export function resolveFileUrl(relativePath: string): string {
  if (!relativePath || typeof relativePath !== 'string') {
    return '';
  }

  const trimmed = relativePath.trim();

  // 1. 若为远程绝对链接、Blob 或 Data URL，直接返回
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }

  const base = getStaticFileBaseUrl().replace(/\/+$/, '');
  let cleanPath = trimmed.replace(/\\/g, '/');

  // 2. 清理历史遗留硬编码前缀，转为标准统一动态目录
  if (cleanPath.startsWith('/storage/uploads/')) {
    cleanPath = cleanPath.replace(/^\/storage\/uploads\//, '');
  } else if (cleanPath.startsWith('storage/uploads/')) {
    cleanPath = cleanPath.replace(/^storage\/uploads\//, '');
  } else if (cleanPath.startsWith('/assets/')) {
    cleanPath = 'images/' + cleanPath.replace(/^\/assets\//, '');
  } else if (cleanPath.startsWith('05_Assets_and_Images/')) {
    cleanPath = 'images/' + cleanPath.replace(/^05_Assets_and_Images\//, '');
  } else if (cleanPath.startsWith('/raw_pdfs/')) {
    cleanPath = 'pdfs/' + cleanPath.replace(/^\/raw_pdfs\//, '');
  } else if (cleanPath.startsWith('04_PDF_and_References/raw_pdfs/')) {
    cleanPath = 'pdfs/' + cleanPath.replace(/^04_PDF_and_References\/raw_pdfs\//, '');
  }

  cleanPath = cleanPath.replace(/^\/+/, '');

  return `${base}/${cleanPath}`;
}

/**
 * 动态拼接图片文件的完整访问 URL
 */
export function resolveImageUrl(relativePath: string): string {
  return resolveFileUrl(relativePath);
}

/**
 * 动态拼接 PDF 文件的完整访问 URL
 */
export function resolvePdfUrl(relativePath: string): string {
  return resolveFileUrl(relativePath);
}

/**
 * 动态拼接 API 请求端点
 */
export function resolveApiUrl(endpoint: string): string {
  if (!endpoint || typeof endpoint !== 'string') return '';
  const trimmed = endpoint.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const base = getApiBaseUrl().replace(/\/+$/, '');
  const cleanEndpoint = trimmed.replace(/^\/+/, '');
  return `${base}/${cleanEndpoint}`;
}

const activeBlobUrlSet = new Set<string>();

/**
 * 阶段 16: 带鉴权头的私有资源二进制 Blob 请求
 */
export async function fetchAuthenticatedBlob(urlOrPath: string): Promise<Blob> {
  const targetUrl = resolveFileUrl(urlOrPath);
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('accessToken') : null;
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(targetUrl, {
    method: 'GET',
    headers
  });

  if (!res.ok) {
    throw new Error(`加载私有资源失败 (HTTP ${res.status})`);
  }

  return res.blob();
}

/**
 * 将私有资源转为安全的本地 ObjectURL 供 <img> 或 PDF iframe 渲染
 */
export async function fetchAuthenticatedBlobUrl(urlOrPath: string): Promise<string> {
  const trimmed = (urlOrPath || '').trim();
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    return trimmed;
  }
  const blob = await fetchAuthenticatedBlob(trimmed);
  const blobUrl = URL.createObjectURL(blob);
  activeBlobUrlSet.add(blobUrl);
  return blobUrl;
}

/**
 * 释放单个 ObjectURL 内存
 */
export function revokeAuthenticatedBlobUrl(blobUrl: string): void {
  if (blobUrl && blobUrl.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(blobUrl);
    } catch {}
    activeBlobUrlSet.delete(blobUrl);
  }
}

/**
 * 释放全部已激活的 ObjectURL 内存
 */
export function revokeAllAuthenticatedBlobUrls(): void {
  activeBlobUrlSet.forEach((url) => {
    try {
      URL.revokeObjectURL(url);
    } catch {}
  });
  activeBlobUrlSet.clear();
}

// 供浏览器环境全局暴露无缝使用
if (typeof window !== 'undefined') {
  const win = window as any;
  win.resolveFileUrl = resolveFileUrl;
  win.resolveImageUrl = resolveImageUrl;
  win.resolvePdfUrl = resolvePdfUrl;
  win.resolveApiUrl = resolveApiUrl;
  win.fetchAuthenticatedBlob = fetchAuthenticatedBlob;
  win.fetchAuthenticatedBlobUrl = fetchAuthenticatedBlobUrl;
  win.revokeAuthenticatedBlobUrl = revokeAuthenticatedBlobUrl;
  win.revokeAllAuthenticatedBlobUrls = revokeAllAuthenticatedBlobUrls;
}

export default {
  resolveFileUrl,
  resolveImageUrl,
  resolvePdfUrl,
  resolveApiUrl,
  getStaticFileBaseUrl,
  getApiBaseUrl,
  fetchAuthenticatedBlob,
  fetchAuthenticatedBlobUrl,
  revokeAuthenticatedBlobUrl,
  revokeAllAuthenticatedBlobUrls
};
