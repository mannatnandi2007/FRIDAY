import type { ChatResponse, ConversationSession } from '../../types/friday';
import { apiRequest } from './client';

export interface SendChatPayload {
  message: string;
  session_id?: string;
  language?: string;
  hinglish_mode?: boolean;
  pin?: string;
  confirm_action?: boolean;
}

export const chatApi = {
  async sendMessage(
    payload: SendChatPayload,
    signal?: AbortSignal,
  ): Promise<ChatResponse> {
    return apiRequest<ChatResponse>('/api/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
      timeoutMs: 30000,
    });
  },

  async listHistory(signal?: AbortSignal): Promise<ConversationSession[]> {
    const res = await apiRequest<{ conversations: ConversationSession[] }>(
      '/api/chat/history',
      { method: 'GET', signal },
    );
    return res.conversations;
  },

  async getSession(
    sessionId: string,
    signal?: AbortSignal,
  ): Promise<ConversationSession> {
    return apiRequest<ConversationSession>(
      `/api/chat/${encodeURIComponent(sessionId)}`,
      { method: 'GET', signal },
    );
  },

  async transcribeVoice(payload: {
    transcript: string;
    confidence?: number;
    language?: string;
    session_id?: string;
  }): Promise<{
    transcript: string;
    confidence?: number;
    language: string;
    session_id?: string;
  }> {
    return apiRequest('/api/voice/transcribe', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async speakVoice(payload: {
    text: string;
    voice_profile?: string;
    speaking_rate?: number;
    language?: string;
  }): Promise<unknown> {
    return apiRequest('/api/voice/speak', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
