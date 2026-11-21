import { SourceReference, ChatSessionDetail, ApiResponse } from '../types/knowledge.js';
import { get, del, silentRefreshToken } from '../utils/request.js';

export interface ChatStreamParams {
  sessionId?: string;
  workspaceId?: string;
  message: string;
  referencedFileIds?: string[];
  enableRag?: boolean;
}

export interface ChatStreamHandlers {
  onMeta?: (meta: { sessionId: string; sources: SourceReference[] }) => void;
  onDelta?: (delta: string) => void;
  onDone?: (fullContent: string) => void;
  onError?: (err: any) => void;
}

const BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || '/api';

/**
 * 阶段 13: SSE 流式大模型客户端
 */
export async function streamChat(
  params: ChatStreamParams,
  handlers: ChatStreamHandlers = {},
  signal?: AbortSignal
): Promise<string> {
  const url = `${BASE_URL.replace(/\/+$/, '')}/chat/stream`;

  const getHeaders = (tokenOverride?: string | null): Record<string, string> => {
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
      buffer = lines.pop() || ''; // 保留未完整的片段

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
          // 忽略格式解析残缺
        }
      }
    }
  } catch (err: any) {
    if (signal?.aborted) {
      handlers.onDone?.(accumulated);
      return accumulated;
    }
    handlers.onError?.(err);
    throw err;
  } finally {
    reader.releaseLock();
  }

  return accumulated;
}

/**
 * 查询历史会话列表
 */
export async function getChatSessions(workspaceId?: string): Promise<ApiResponse<ChatSessionDetail[]>> {
  return get<ChatSessionDetail[]>('/chat/sessions', { workspaceId });
}

/**
 * 查询单条会话历史消息
 */
export async function getSessionDetail(sessionId: string): Promise<ApiResponse<ChatSessionDetail>> {
  return get<ChatSessionDetail>(`/sessions/${sessionId}`);
}

/**
 * 删除指定会话记录
 */
export async function deleteChatSession(sessionId: string): Promise<ApiResponse<{ success: boolean; deletedId: string }>> {
  return del<{ success: boolean; deletedId: string }>(`/sessions/${sessionId}`);
}

export const ChatApi = {
  streamChat,
  getChatSessions,
  getSessionDetail,
  deleteChatSession
};

if (typeof window !== 'undefined') {
  (window as any).ChatApi = ChatApi;
}

export default ChatApi;
