import { ApiResponse } from '../types/knowledge.js';

/**
 * 阶段 12: 前端统一 HTTP 请求客户端
 * 封装原生 fetch，统一处理 baseURL、请求头、错误拦截与全局 Toast 提示
 */

const BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || '/api';

export interface RequestOptions extends RequestInit {
  params?: Record<string, any>;
  skipToast?: boolean;
}

/**
 * 全局轻量 Toast 提示器
 * 确保在纯浏览器环境中具备友好的无阻塞交互反馈
 */
export function showToast(message: string, type: 'error' | 'success' | 'warning' | 'info' = 'info'): void {
  if (typeof document === 'undefined') return;

  let container = document.getElementById('app-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'app-toast-container';
    container.style.cssText = `
      position: fixed;
      top: 24px;
      right: 24px;
      z-index: 999999;
      display: flex;
      flex-direction: column;
      gap: 10px;
      pointer-events: none;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    `;
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  const bgMap = {
    error: 'linear-gradient(135deg, #e74c3c, #c0392b)',
    success: 'linear-gradient(135deg, #27ae60, #2ecc71)',
    warning: 'linear-gradient(135deg, #f39c12, #e67e22)',
    info: 'linear-gradient(135deg, #2980b9, #3498db)'
  };
  const iconMap = {
    error: '❌',
    success: '✅',
    warning: '⚠️',
    info: 'ℹ️'
  };

  toast.style.cssText = `
    min-width: 260px;
    max-width: 420px;
    padding: 12px 18px;
    background: ${bgMap[type]};
    color: #ffffff;
    font-size: 14px;
    font-weight: 500;
    line-height: 1.4;
    border-radius: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
    display: flex;
    align-items: center;
    gap: 10px;
    pointer-events: auto;
    opacity: 0;
    transform: translateY(-12px) scale(0.96);
    transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
  `;
  toast.innerHTML = `<span>${iconMap[type]}</span><span style="flex: 1; word-break: break-word;">${message}</span>`;
  container.appendChild(toast);

  // 触发入场动画
  requestAnimationFrame(() => {
    toast.style.opacity = '1';
    toast.style.transform = 'translateY(0) scale(1)';
  });

  // 3.5秒后渐隐移除
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-12px) scale(0.96)';
    setTimeout(() => {
      toast.remove();
      if (container && container.children.length === 0) {
        container.remove();
      }
    }, 250);
  }, 3500);
}

/**
 * 拼接 URL 查询参数
 */
function buildUrl(endpoint: string, params?: Record<string, any>): string {
  let cleanUrl = endpoint.startsWith('http')
    ? endpoint
    : `${BASE_URL.replace(/\/+$/, '')}/${endpoint.replace(/^\/+/, '')}`;

  if (params) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.append(key, String(value));
      }
    }
    const queryString = searchParams.toString();
    if (queryString) {
      cleanUrl += (cleanUrl.includes('?') ? '&' : '?') + queryString;
    }
  }

  return cleanUrl;
}

/**
 * 核心请求执行器
 */
export async function request<T = any>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const { params, skipToast = false, headers, ...restOptions } = options;
  const url = buildUrl(endpoint, params);

  const finalHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...(headers as Record<string, string>)
  };

  if (!(restOptions.body instanceof FormData) && !finalHeaders['Content-Type']) {
    finalHeaders['Content-Type'] = 'application/json';
  }

  try {
    const res = await fetch(url, {
      ...restOptions,
      headers: finalHeaders
    });

    let json: ApiResponse<T>;
    try {
      json = await res.json();
    } catch {
      throw new Error(`无法解析服务端响应 (HTTP 状态码: ${res.status})`);
    }

    // 业务状态码校验
    if (json.code !== 200) {
      const errMsg = json.message || `请求未成功 (状态码: ${json.code})`;
      if (!skipToast) {
        showToast(errMsg, 'error');
      }
      const err: any = new Error(errMsg);
      err.code = json.code;
      err.data = json.data;
      throw err;
    }

    return json;
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw err;
    }
    const message = err.message || '网络连接失败，请检查知识库后端是否正常运行';
    if (!skipToast && !err.code) {
      showToast(message, 'error');
    }
    throw err;
  }
}

/**
 * GET 请求
 */
export function get<T = any>(
  endpoint: string,
  params?: Record<string, any>,
  options?: RequestOptions
): Promise<ApiResponse<T>> {
  return request<T>(endpoint, {
    method: 'GET',
    params,
    ...options
  });
}

/**
 * POST 请求
 */
export function post<T = any>(
  endpoint: string,
  data?: any,
  options?: RequestOptions
): Promise<ApiResponse<T>> {
  const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
  return request<T>(endpoint, {
    method: 'POST',
    body: isFormData ? data : JSON.stringify(data),
    ...options
  });
}

/**
 * PUT 请求
 */
export function put<T = any>(
  endpoint: string,
  data?: any,
  options?: RequestOptions
): Promise<ApiResponse<T>> {
  return request<T>(endpoint, {
    method: 'PUT',
    body: JSON.stringify(data),
    ...options
  });
}

/**
 * DELETE 请求
 */
export function del<T = any>(
  endpoint: string,
  params?: Record<string, any>,
  options?: RequestOptions
): Promise<ApiResponse<T>> {
  return request<T>(endpoint, {
    method: 'DELETE',
    params,
    ...options
  });
}

/**
 * 上传文件 (FormData)
 */
export function upload<T = any>(
  endpoint: string,
  formData: FormData,
  options?: RequestOptions
): Promise<ApiResponse<T>> {
  return request<T>(endpoint, {
    method: 'POST',
    body: formData,
    ...options
  });
}

export default {
  request,
  get,
  post,
  put,
  del,
  upload,
  showToast
};
