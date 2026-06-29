/**
 * Backend API client with auth token attachment and uniform errors.
 */

import axios, { type AxiosError, type AxiosInstance, type AxiosRequestConfig } from 'axios';
import { env } from './env';
import { log } from './logger';
import { supabase } from './supabase';
import type {
  AnalyzeResponse,
  AnswersRequest,
  ApiErrorPayload,
  CreateSessionRequest,
  CreateSessionResponse,
  MeResponse,
  OptimizeResponse,
  PlanResponse,
  QuestionnaireResponse,
  RatingRequest,
  ResultResponse,
  SessionDetailResponse,
  SessionListItem,
  UsageResponse,
} from './types';

export class ApiClientError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = 'UNKNOWN_ERROR', status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const client: AxiosInstance = axios.create({
  baseURL: env.backendBaseUrl,
  // Engine-backed operations (especially optimize) can take a while on larger models.
  // Keep this comfortably above typical LLM latencies to avoid surfacing false timeouts
  // when the backend is still working.
  timeout: 120000,
});

client.interceptors.request.use(async (config) => {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function parseApiError(error: unknown): ApiClientError {
  const axiosError = error as AxiosError<ApiErrorPayload>;
  // If there's no HTTP response at all, this is a network/CORS/connectivity failure.
  const status = axiosError.response?.status ?? 0;
  const apiError = axiosError.response?.data?.error;
  if (apiError?.code && apiError.message) {
    return new ApiClientError(apiError.message, apiError.code, status);
  }

  if (axiosError.message) {
    const code = axiosError.code ?? 'NETWORK_ERROR';
    return new ApiClientError(axiosError.message, code, status);
  }

  return new ApiClientError('Unknown error', 'UNKNOWN_ERROR', status);
}

async function request<T>(config: AxiosRequestConfig, event: string): Promise<T> {
  const method = String(config.method ?? 'GET').toUpperCase();
  const path = config.url ?? '/';

  log.info('api.request.start', { event, method, path });

  try {
    const response = await client.request<T>(config);
    log.info('api.request.success', {
      event,
      method,
      path,
      status: response.status,
    });
    return response.data;
  } catch (error) {
    const parsed = parseApiError(error);
    log.error('api.request.failure', {
      event,
      method,
      path,
      status: parsed.status,
      code: parsed.code,
      message: parsed.message,
    });
    throw parsed;
  }
}

async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

type OptimizeStreamHandlers = {
  onDelta: (delta: string) => void;
  onDone?: (metrics: { processing_time_ms: number; word_count_delta: number }) => void;
};

export const api = {
  getMe(): Promise<MeResponse> {
    return request({ method: 'GET', url: '/me' }, 'get_me');
  },

  listSessions(params?: { state?: string; include_deleted?: boolean }): Promise<SessionListItem[]> {
    return request({ method: 'GET', url: '/sessions', params }, 'list_sessions');
  },

  createSession(payload: CreateSessionRequest): Promise<CreateSessionResponse> {
    return request({ method: 'POST', url: '/sessions', data: payload }, 'create_session');
  },

  getSession(sessionId: string): Promise<SessionDetailResponse> {
    return request({ method: 'GET', url: `/sessions/${sessionId}` }, 'get_session');
  },

  renameSession(sessionId: string, name: string): Promise<void> {
    return request({ method: 'PATCH', url: `/sessions/${sessionId}/name`, data: { name } }, 'rename_session');
  },

  pinSession(sessionId: string): Promise<void> {
    return request({ method: 'POST', url: `/sessions/${sessionId}/pin` }, 'pin_session');
  },

  unpinSession(sessionId: string): Promise<void> {
    return request({ method: 'DELETE', url: `/sessions/${sessionId}/pin` }, 'unpin_session');
  },

  deleteSession(sessionId: string): Promise<void> {
    return request({ method: 'DELETE', url: `/sessions/${sessionId}` }, 'delete_session');
  },

  analyzeSession(sessionId: string): Promise<AnalyzeResponse> {
    return request({ method: 'POST', url: `/engine/${sessionId}/analyze` }, 'analyze_session');
  },

  generateQuestionnaire(sessionId: string): Promise<QuestionnaireResponse> {
    return request({ method: 'POST', url: `/engine/${sessionId}/questionnaire` }, 'generate_questionnaire');
  },

  submitAnswers(sessionId: string, payload: AnswersRequest): Promise<void> {
    return request({ method: 'POST', url: `/engine/${sessionId}/answers`, data: payload }, 'submit_answers');
  },

  optimizeSession(sessionId: string): Promise<OptimizeResponse> {
    return request({ method: 'POST', url: `/engine/${sessionId}/optimize` }, 'optimize_session');
  },

  async optimizeSessionStream(
    sessionId: string,
    handlers: OptimizeStreamHandlers,
  ): Promise<{ processing_time_ms: number; word_count_delta: number }> {
    const path = `/engine/${sessionId}/optimize/stream`;
    const method = 'POST';
    const event = 'optimize_session_stream';

    log.info('api.request.start', { event, method, path });

    const token = await getAccessToken();
    const url = `${env.backendBaseUrl.replace(/\/$/, '')}${path}`;

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          Accept: 'text/event-stream',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
    } catch (error) {
      const parsed = new ApiClientError('Network Error', 'ERR_NETWORK', 0);
      log.error('api.request.failure', { event, method, path, status: parsed.status, code: parsed.code, message: parsed.message });
      throw parsed;
    }

    if (!response.ok) {
      // Try to parse the JSON error shape from the backend.
      try {
        const body = (await response.json()) as ApiErrorPayload;
        const code = body?.error?.code ?? 'UNKNOWN_ERROR';
        const message = body?.error?.message ?? 'Request failed';
        const parsed = new ApiClientError(message, code, response.status);
        log.error('api.request.failure', { event, method, path, status: parsed.status, code: parsed.code, message: parsed.message });
        throw parsed;
      } catch {
        const parsed = new ApiClientError('Request failed', 'UNKNOWN_ERROR', response.status);
        log.error('api.request.failure', { event, method, path, status: parsed.status, code: parsed.code, message: parsed.message });
        throw parsed;
      }
    }

    if (!response.body) {
      const parsed = new ApiClientError('Missing response body', 'ERR_NETWORK', 0);
      log.error('api.request.failure', { event, method, path, status: parsed.status, code: parsed.code, message: parsed.message });
      throw parsed;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalMetrics: { processing_time_ms: number; word_count_delta: number } | null = null;
    let bytesReceived = 0;
    let blocksParsed = 0;
    // Never allow arbitrary strings to become keys here (can leak prompt text if a parsing bug occurs).
    const eventCounts: Record<'open' | 'chunk' | 'done' | 'error' | 'message' | 'unknown', number> = {
      open: 0,
      chunk: 0,
      done: 0,
      error: 0,
      message: 0,
      unknown: 0,
    };

    function handleEventBlock(block: string) {
      blocksParsed += 1;
      const lines = block.split('\n');
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice('event:'.length).trim();
          continue;
        }
        if (line.startsWith('data:')) {
          dataLines.push(line.slice('data:'.length).trimStart());
        }
      }
      const normalizedEvent =
        eventName === 'open' ||
        eventName === 'chunk' ||
        eventName === 'done' ||
        eventName === 'error' ||
        eventName === 'message'
          ? (eventName as keyof typeof eventCounts)
          : 'unknown';
      eventCounts[normalizedEvent] += 1;
      if (dataLines.length === 0) return;
      const dataText = dataLines.join('\n');

      try {
        const payload = JSON.parse(dataText) as any;
        if (eventName === 'chunk') {
          const delta = typeof payload?.delta === 'string' ? payload.delta : '';
          if (delta) {
            handlers.onDelta(delta);
          }
          return;
        }
        if (eventName === 'open') {
          // Debug-only signal from backend to confirm SSE connectivity. No UI impact.
          return;
        }
        if (eventName === 'done') {
          const processing_time_ms = Number(payload?.processing_time_ms ?? 0);
          const word_count_delta = Number(payload?.word_count_delta ?? 0);
          finalMetrics = { processing_time_ms, word_count_delta };
          handlers.onDone?.(finalMetrics);
          return;
        }
        if (eventName === 'error') {
          const code = typeof payload?.code === 'string' ? payload.code : 'UNKNOWN_ERROR';
          const message = typeof payload?.message === 'string' ? payload.message : 'Request failed';
          throw new ApiClientError(message, code, 500);
        }
      } catch (err) {
        throw err;
      }
    }

    function processBuffer() {
      // Normalize CRLF to LF so frame splitting is consistent across environments.
      buffer = buffer.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

      // SSE frames are separated by a blank line.
      let separatorIndex = buffer.indexOf('\n\n');
      while (separatorIndex !== -1) {
        const part = buffer.slice(0, separatorIndex);
        buffer = buffer.slice(separatorIndex + 2);
        if (part.trim()) {
          handleEventBlock(part);
        }
        separatorIndex = buffer.indexOf('\n\n');
      }
    }

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        bytesReceived += value?.byteLength ?? 0;
        buffer += decoder.decode(value, { stream: true });
        processBuffer();
      }

      // Flush any remaining decoder bytes and process trailing buffer.
      buffer += decoder.decode();
      processBuffer();
      if (buffer.trim()) {
        handleEventBlock(buffer);
        buffer = '';
      }
    } catch (err) {
      const parsed = err instanceof ApiClientError ? err : new ApiClientError('Network Error', 'ERR_NETWORK', 0);
      log.error('api.request.failure', { event, method, path, status: parsed.status, code: parsed.code, message: parsed.message });
      log.warn('api.stream.stats', {
        event,
        method,
        path,
        bytes_received: bytesReceived,
        blocks_parsed: blocksParsed,
        event_counts: eventCounts,
        had_done: Boolean(finalMetrics),
      });
      throw parsed;
    }

    if (!finalMetrics) {
      // If the stream ended without a done event, treat as a network failure.
      const parsed = new ApiClientError('Stream ended unexpectedly', 'ERR_NETWORK', 0);
      log.error('api.request.failure', { event, method, path, status: parsed.status, code: parsed.code, message: parsed.message });
      log.warn('api.stream.stats', {
        event,
        method,
        path,
        bytes_received: bytesReceived,
        blocks_parsed: blocksParsed,
        event_counts: eventCounts,
        had_done: false,
      });
      throw parsed;
    }

    log.info('api.request.success', { event, method, path, status: 200 });
    return finalMetrics;
  },

  getResult(sessionId: string): Promise<ResultResponse> {
    return request({ method: 'GET', url: `/sessions/${sessionId}/result` }, 'get_result');
  },

  rateSession(sessionId: string, payload: RatingRequest): Promise<void> {
    return request({ method: 'POST', url: `/engine/${sessionId}/rating`, data: payload }, 'rate_session');
  },

  getUsage(): Promise<UsageResponse> {
    return request({ method: 'GET', url: '/usage' }, 'get_usage');
  },

  getPlan(): Promise<PlanResponse> {
    return request({ method: 'GET', url: '/plan' }, 'get_plan');
  },
};
