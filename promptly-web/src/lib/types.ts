/**
 * Frontend API contracts for Promptly backend integration.
 */

export type PromptIntent = 'GENERIC' | 'IMAGE' | 'VIDEO';

export type SessionState =
  | 'CREATED'
  | 'INTENT_ANALYZED'
  | 'QUESTIONNAIRE_READY'
  | 'QUESTIONNAIRE_COMPLETED'
  | 'OPTIMIZED_V1'
  | 'COMPLETED'
  | 'DELETED';

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
  };
}

export interface MeResponse {
  user_id: string;
  name: string | null;
  email: string | null;
  effective_plan: 'FREE' | 'PAID';
}

export interface CreateSessionRequest {
  original_prompt: string;
  user_intent: PromptIntent;
  use_auto_intent: boolean;
}

export interface CreateSessionResponse {
  session_id: string;
}

export interface SessionListItem {
  session_id: string;
  name: string | null;
  state: SessionState;
  created_at: string;
  saved_at: string | null;
  pinned_at?: string | null;
}

export interface SessionIntent {
  user_selected: PromptIntent;
  analyzed: PromptIntent | null;
  intent_summary?: string | null;
  confidence?: number | null;
}

export type QuestionType = 'MULTI_SELECT' | 'SINGLE_SELECT' | 'multi_choice' | 'text' | string;

export interface Question {
  id: string;
  question?: string;
  text?: string;
  type: QuestionType;
  options?: string[] | null;
  allow_other?: boolean;
  required?: boolean;
}

export interface SessionDetailResponse {
  session_id: string;
  name: string | null;
  state: SessionState;
  original_prompt: string;
  intent: SessionIntent;
  questions: Question[] | null;
  answers: Record<string, unknown> | unknown[] | null;
  created_at: string;
}

export interface AnalyzeResponse {
  analyzed_intent: PromptIntent;
}

export interface QuestionnaireResponse {
  questions: Question[];
}

export interface AnswersRequest {
  answers: Array<{
    question_id: string;
    selected_options: string[] | null;
    other_text: string | null;
  }>;
}

export interface OptimizeResponse {
  optimized_prompt: string;
  metrics: {
    processing_time_ms: number;
    word_count_delta: number;
  };
}

export interface ResultResponse {
  optimized_prompt: string;
  metrics: {
    processing_time_ms: number;
    word_count_delta: number;
  };
}

export interface RatingRequest {
  rating: number;
  feedback?: string | null;
}

export interface UsageResponse {
  current_month: {
    used: number;
    limit: number | null;
    remaining: number | null;
  };
}

export interface PlanResponse {
  effective_plan: 'FREE' | 'PAID';
  entitlements: Record<string, unknown>;
}
