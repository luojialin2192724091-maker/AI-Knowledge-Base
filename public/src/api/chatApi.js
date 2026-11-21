import { get, del, silentRefreshToken } from '../utils/request.js';

const BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || '/api';

/**
 * 阶段 13 & 16: SSE 流式大模型客户端 (JavaScript ES Module 版本)
 * 包含鉴权请求头自动挂载与 401 自动无感双 Token 续期重试
 */
export async function streamChat(params, handlers = {}, signal) {
  const url = `${BASE_URL.replace(/\/+$/, '')}/chat/stream`;

  const getHeaders = (tokenOverride) => {
    const token = tokenOverride !== undefined
      ? tokenOverride
      : (typeof localStorage !== 'undefined' ? localStorage.getItem('accessToken') : null);
    return {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
  };

  let response = await fetch(url, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(params),
    signal
  });

  // 401 自动无感续期重试机制
  if (response.status === 401) {
    const newToken = await silentRefreshToken();
    if (newToken) {
      response = await fetch(url, {
        method: 'POST',
        headers: getHeaders(newToken),
        body: JSON.stringify(params),
        signal
      });
    }
  }

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => '');
    let errMsg = `流式接口异常 (HTTP ${response.status})`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed.message) errMsg = parsed.message;
    } catch {
      // ignore
    }
    const err = new Error(errMsg);
    handlers.onError?.(err);
    throw err;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let accumulated = '';
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;

        const rawJson = trimmed.slice(5).trim();
        if (!rawJson) continue;

        try {
          const event = JSON.parse(rawJson);
          if (event.type === 'meta') {
            handlers.onMeta?.({
              sessionId: event.sessionId,
              sources: event.sources || []
            });
          } else if (event.type === 'delta') {
            accumulated += event.content || '';
            handlers.onDelta?.(event.content || '');
          } else if (event.type === 'done') {
            handlers.onDone?.(accumulated);
          } else if (event.type === 'error') {
            const err = new Error(event.message || '模型生成异常');
            handlers.onError?.(err);
          }
        } catch {
          // ignore parsing error
        }
      }
    }
  } catch (err) {
    if (signal?.aborted) {
      handlers.onDone?.(accumulated);
      return accumulated;
    }
    handlers.onError?.(err);
    throw err;
  }

  return accumulated;
}

export async function getSessions(workspaceId) {
  return get('/chat/sessions', { workspaceId });
}

export async function getSessionDetail(sessionId) {
  return get(`/chat/sessions/${sessionId}`);
}

export async function deleteSession(sessionId) {
  return del(`/chat/sessions/${sessionId}`);
}

export default {
  streamChat,
  getSessions,
  getSessionDetail,
  deleteSession
};
