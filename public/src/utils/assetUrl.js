/**
 * 阶段 09 & 16: 动静分离与私有资源 Blob 鉴权渲染工具 (JavaScript ESM 版本)
 */

/**
 * 获取当前环境配置的动态文件基础访问 URL
 * @returns {string}
 */
export function getStaticFileBaseUrl() {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_STATIC_FILE_BASE_URL) {
      return import.meta.env.VITE_STATIC_FILE_BASE_URL;
    }
  } catch (e) {}

  if (typeof window !== 'undefined') {
    if (window.__ENV__ && window.__ENV__.VITE_STATIC_FILE_BASE_URL) {
      return window.__ENV__.VITE_STATIC_FILE_BASE_URL;
    }
    if (window.VITE_STATIC_FILE_BASE_URL) {
      return window.VITE_STATIC_FILE_BASE_URL;
    }
  }

  return '/storage/uploads';
}

/**
 * 获取当前环境配置的后端 API 接口前缀
 * @returns {string}
 */
export function getApiBaseUrl() {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) {
      return import.meta.env.VITE_API_BASE_URL;
    }
  } catch (e) {}

  if (typeof window !== 'undefined') {
    if (window.__ENV__ && window.__ENV__.VITE_API_BASE_URL) {
      return window.__ENV__.VITE_API_BASE_URL;
    }
    if (window.VITE_API_BASE_URL) {
      return window.VITE_API_BASE_URL;
    }
  }

  return '/api';
}

/**
 * 动态拼接用户上传的动态业务文件（图片、PDF、附件）的完整访问 URL
 * @param {string} relativePath - 用户文件相对路径
 * @returns {string} 规范化的静态资源访问 URL
 */
export function resolveFileUrl(relativePath) {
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

  // 2. 清理历史遗留硬编码前缀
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

export function resolveImageUrl(relativePath) {
  return resolveFileUrl(relativePath);
}

export function resolvePdfUrl(relativePath) {
  return resolveFileUrl(relativePath);
}

export function resolveApiUrl(endpoint) {
  if (!endpoint || typeof endpoint !== 'string') return '';
  const trimmed = endpoint.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const base = getApiBaseUrl().replace(/\/+$/, '');
  const cleanEndpoint = trimmed.replace(/^\/+/, '');
  return `${base}/${cleanEndpoint}`;
}

const activeBlobUrlSet = new Set();

/**
 * 阶段 16: 带鉴权头的私有资源二进制 Blob 请求
 */
export async function fetchAuthenticatedBlob(urlOrPath) {
  const targetUrl = resolveFileUrl(urlOrPath);
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('accessToken') : null;
  const headers = {};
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
export async function fetchAuthenticatedBlobUrl(urlOrPath) {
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
export function revokeAuthenticatedBlobUrl(blobUrl) {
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
export function revokeAllAuthenticatedBlobUrls() {
  activeBlobUrlSet.forEach((url) => {
    try {
      URL.revokeObjectURL(url);
    } catch {}
  });
  activeBlobUrlSet.clear();
}

// 供浏览器环境全局暴露无缝使用
if (typeof window !== 'undefined') {
  window.resolveFileUrl = resolveFileUrl;
  window.resolveImageUrl = resolveImageUrl;
  window.resolvePdfUrl = resolvePdfUrl;
  window.resolveApiUrl = resolveApiUrl;
  window.fetchAuthenticatedBlob = fetchAuthenticatedBlob;
  window.fetchAuthenticatedBlobUrl = fetchAuthenticatedBlobUrl;
  window.revokeAuthenticatedBlobUrl = revokeAuthenticatedBlobUrl;
  window.revokeAllAuthenticatedBlobUrls = revokeAllAuthenticatedBlobUrls;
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
