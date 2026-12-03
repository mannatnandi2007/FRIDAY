export type NavPageId =
  | 'command'
  | 'chat'
  | 'appointments'
  | 'history'
  | 'intelligence'
  | 'evolution'
  | 'knowledge'
  | 'settings';

export type ViewLoadState = 'ready' | 'loading' | 'empty' | 'error';

export type OrbState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'action_required'
  | 'error';

export type ThemePreference = 'dark' | 'light' | 'system';

export type LanguagePreference = 'English' | 'Hindi' | 'Hinglish' | 'Auto-Detect';

export type PersonalityMode =
  | 'executive_concise'
  | 'warm_empathetic'
  | 'technical_direct';

export interface AssistantSettings {
  theme: ThemePreference;
  speechOutputEnabled: boolean;
  browserVoiceUri: string;
  speakingRate: number;
  languagePreference: LanguagePreference;
  hinglishMode: boolean;
  personality: PersonalityMode;
  bargeInEnabled: boolean;
  wakeWordEnabled: boolean;
  transcriptAutoScroll: boolean;
  notificationsEnabled: boolean;
}

export interface AuthUserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  role?: 'user' | 'admin';
  preferred_language: string;
  preferences: Record<string, unknown>;
  has_completed_welcome_sequence?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface BackendHealthStatus {
  status: string;
  service?: string;
  environment?: string;
  timestamp?: string;
  database: {
    configured: boolean;
    connected: boolean;
    database: string;
    detail: string;
  };
  gemini: {
    configured: boolean;
    model: string;
    detail: string;
  };
  voice: {
    provider: string;
    gemini_live_ready: boolean;
  };
}

export interface ChatResponse {
  response: string;
  intent: string;
  action_required: boolean;
  action_status: string;
  data: Record<string, unknown>;
  confirmation_required: boolean;
  session_id: string;
}

export interface TranscriptMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  intent?: string;
  actionStatus?: string;
  latencyMs?: number;
}

export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'rescheduled'
  | 'cancelled';

export type AppointmentChannel = 'Voice Call' | 'Video Bridge' | 'In-Person';

export interface Appointment {
  id: string;
  user_id?: string;
  title: string;
  description: string;
  appointment_date: string; // YYYY-MM-DD
  start_time: string; // HH:mm
  end_time: string; // HH:mm
  channel: AppointmentChannel;
  client_name: string;
  client_contact: string;
  status: AppointmentStatus;
  confirmation_id: string;
  created_at: string;
  updated_at: string;
}

export interface AvailabilitySlot {
  start_time: string;
  end_time: string;
}

export interface AvailabilityResult {
  appointment_date: string;
  requested_slot_available: boolean | null;
  available_slots: AvailabilitySlot[];
  booked_count: number;
}

export interface ConversationMessage {
  role: string;
  content: string;
  timestamp?: string;
  intent?: string;
  tool_events?: Array<{
    tool: string;
    status: string;
    latency_ms?: number;
  }>;
}

export interface ConversationSession {
  id: string;
  session_id: string;
  language: string;
  status: string;
  messages: ConversationMessage[];
  started_at: string;
  updated_at: string;
}

export interface EscalationRecord {
  id: string;
  user_id: string;
  session_id: string;
  reason: string;
  conversation_summary: string;
  priority: 'high' | 'medium' | 'low';
  status: 'open' | 'reviewed' | 'resolved' | string;
  created_at: string;
  resolved_at?: string | null;
}

export interface AnalyticsOverview {
  total_conversations: number;
  total_calls: number;
  successful_task_completions: number;
  failed_tasks: number;
  escalated_interactions: number;
  task_completion_rate_pct: number | null;
  average_latency_ms: number | null;
  p95_latency_ms: number | null;
  total_token_usage: number | null;
  estimated_cost_usd: number | null;
  average_tool_latency_ms: number | null;
  successful_bookings: number;
  failed_booking_attempts: number;
}

export interface AnalyticsCallRow {
  id: string;
  session_id: string;
  transcript: string;
  intent: string;
  resolution_status: string;
  duration?: number | null;
  token_usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  } | null;
  estimated_cost?: number | null;
  latency_ms?: number | null;
  created_at: string;
}

export interface FailureRecord {
  id: string;
  session_id: string;
  failure_type: string;
  user_intent: string;
  expected_result: string;
  actual_result: string;
  sanitized_context: Record<string, unknown>;
  created_at: string;
}

export interface GeneratedRegressionTest {
  name?: string;
  description?: string;
  input?: string;
  expected?: string;
  passed?: boolean;
  [key: string]: unknown;
}

export interface ImprovementProposal {
  id: string;
  title: string;
  description: string;
  failure_cluster: string;
  proposed_change: Record<string, unknown>;
  generated_tests: GeneratedRegressionTest[];
  validation_status: string;
  approval_status: 'pending' | 'approved' | 'rejected' | string;
  version: string;
  operator_note: string;
  created_at: string;
  approved_at?: string | null;
}

export interface AgentConfigVersion {
  id: string;
  version: string;
  configuration: Record<string, unknown>;
  active: boolean;
  created_at: string;
  approved_by: string;
}

export interface KnowledgeDocument {
  id: string;
  title: string;
  content: string;
  category: string;
  keywords: string[];
  source: string;
  created_at: string;
  updated_at: string;
}
