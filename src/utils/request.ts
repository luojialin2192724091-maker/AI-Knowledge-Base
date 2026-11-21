import { ApiResponse } from '../types/knowledge.js';

/**
 * 阶段 12: 前端统一 HTTP 请求客户端
 * 封装原生 fetch，统一处理 baseURL、请求头、错误拦截与全局 Toast 提示
 */

const BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || '/api';

export function isTauriEnvironment(): boolean {
  return (
    typeof window !== 'undefined' &&
    (!!(window as any).__TAURI_INTERNALS__ ||
      !!(window as any).__TAURI__ ||
      !!(window as any).__TAURI_METADATA__ ||
      ((window as any).StorageDriver && (window as any).StorageDriver.mode === 'tauri'))
  );
}

export interface RequestOptions extends RequestInit {
  params?: Record<string, any>;
  skipToast?: boolean;
  _isRetry?: boolean;
}

let refreshTokenPromise: Promise<string | null> | null = null;

/**
 * 阶段 16: 双 Token 无感静默刷新
 * 避免并发重复刷新，换取新 accessToken 后持久化至 localStorage
 */
export async function silentRefreshToken(): Promise<string | null> {
  if (refreshTokenPromise) {
    return refreshTokenPromise;
  }

  const refreshToken = typeof localStorage !== 'undefined' ? localStorage.getItem('refreshToken') : null;
  if (!refreshToken) {
    return null;
  }

  refreshTokenPromise = (async () => {
    try {
      const refreshUrl = `${BASE_URL.replace(/\/+$/, '')}/auth/refresh`;
      const res = await fetch(refreshUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({ refreshToken })
      });

      if (!res.ok) {
        throw new Error(`刷新令牌失败 (HTTP ${res.status})`);
      }

      const json = await res.json();
      if (json.code === 200 && json.data?.accessToken) {
        const newAccessToken: string = json.data.accessToken;
        const newRefreshToken: string = json.data.refreshToken || refreshToken;
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('accessToken', newAccessToken);
          localStorage.setItem('refreshToken', newRefreshToken);
          localStorage.setItem('token', newAccessToken);
        }
        return newAccessToken;
      } else {
        throw new Error(json.message || '刷新令牌失败');
      }
    } catch {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('token');
      }
      return null;
    } finally {
      refreshTokenPromise = null;
    }
  })();

  return refreshTokenPromise;
}

const lastToastMap = new Map<string, number>();

/**
 * 全局轻量 Toast 提示器（集成 3 秒智能防重复节流）
 * 确保在纯浏览器环境中具备友好的无阻塞交互反馈
 */
export function showToast(message: string, type: 'error' | 'success' | 'warning' | 'info' = 'info'): void {
  if (typeof document === 'undefined' || !message) return;

  const now = Date.now();
  const lastTime = lastToastMap.get(message) || 0;
  if (now - lastTime < 3000) return;
  lastToastMap.set(message, now);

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

  const isTauri = isTauriEnvironment();
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('accessToken') : null;

  const finalHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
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

    // 401 自动无感续期重试拦截
    if (res.status === 401 && !options._isRetry && !endpoint.includes('/auth/refresh') && !endpoint.includes('/auth/login')) {
      const newToken = await silentRefreshToken();
      if (newToken) {
        return request<T>(endpoint, {
          ...options,
          _isRetry: true,
          headers: {
            ...headers,
            Authorization: `Bearer ${newToken}`
          }
        });
      }
    }

    // Check if the response returned HTML (e.g. Tauri embedded asset SPA fallback for unmatched /api routes)
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      const text = await res.text();
      if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
        const err: any = new Error(`本地单机原生模式：未连接远端服务器 (${endpoint})`);
        err.code = 404;
        err.isHtmlFallback = true;
        if (!skipToast && !isTauri) {
          showToast(err.message, 'warning');
        }
        throw err;
      }
    }

    let json: ApiResponse<T>;
    try {
      json = await res.json();
    } catch {
      if (isTauri) {
        const err: any = new Error(`本地单机模式：跳过未就绪接口 (${endpoint})`);
        err.code = 404;
        err.isHtmlFallback = true;
        throw err;
      }
      throw new Error(`无法解析服务端响应 (HTTP 状态码: ${res.status})`);
    }

    // 业务状态码校验
    if (json.code !== 200) {
      if (json.code === 401 && !options._isRetry && !endpoint.includes('/auth/refresh') && !endpoint.includes('/auth/login')) {
        const newToken = await silentRefreshToken();
        if (newToken) {
          return request<T>(endpoint, {
            ...options,
            _isRetry: true,
            headers: {
              ...headers,
              Authorization: `Bearer ${newToken}`
            }
          });
        }
      }
      const errMsg = json.message || `请求未成功 (状态码: ${json.code})`;
      const hasToken = typeof localStorage !== 'undefined' && !!localStorage.getItem('accessToken');
      if (!skipToast && !isTauri) {
        if (json.code === 401 && !hasToken) {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('ai_kb_require_auth'));
          }
        } else {
          showToast(errMsg, 'error');
        }
      }
      const err: any = new Error(errMsg);
      err.code = json.code;
      err.data = json.data;
      throw err;
    }

    return json;
  } catch (err: any) {
    if (err.name === 'AbortError' || err.isHtmlFallback) {
      throw err;
    }
    const message = err.message || '网络连接失败，请检查知识库后端是否正常运行';
    const hasToken = typeof localStorage !== 'undefined' && !!localStorage.getItem('accessToken');
    if (!skipToast && !err.code && !isTauri) {
      if ((err.message?.includes('401') || err.message?.includes('未登录') || err.message?.includes('登录已过期')) && !hasToken) {
        // 访客未登录状态下静默拦截 401 报错 Toast，避免多接口并发刷屏
      } else {
        showToast(message, 'error');
      }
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
  showToast,
  silentRefreshToken,
  isTauriEnvironment
};
