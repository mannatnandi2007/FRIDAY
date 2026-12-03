import type { AuthUserProfile, BackendHealthStatus } from '../../types/friday';
import { apiRequest, getAccessToken, setAccessToken } from './client';

export interface RegisterPayload {
  name: string;
  email: string;
  phone: string;
  password: string;
  pin: string;
  preferred_language: 'English' | 'Hindi' | 'Hinglish' | 'Auto-Detect';
}

export interface PreferencesUpdatePayload {
  preferred_language?: 'English' | 'Hindi' | 'Hinglish' | 'Auto-Detect';
  hinglish_mode?: boolean;
  voice_profile?: 'aria_neural' | 'kieran_warm' | 'nova_crisp';
  speaking_rate?: number;
  personality?: 'executive_concise' | 'warm_empathetic' | 'technical_direct';
  barge_in_enabled?: boolean;
  speech_output_enabled?: boolean;
  browser_voice_uri?: string;
  wake_word_enabled?: boolean;
  theme?: 'dark' | 'light';
}

export const authApi = {
  isAuthenticated(): boolean {
    return Boolean(getAccessToken());
  },

  logout(): void {
    setAccessToken(null);
  },

  async getHealth(signal?: AbortSignal): Promise<BackendHealthStatus> {
    return apiRequest<BackendHealthStatus>('/api/health', {
      method: 'GET',
      signal,
    });
  },

  async register(payload: RegisterPayload): Promise<AuthUserProfile> {
    const res = await apiRequest<{
      access_token: string;
      user: AuthUserProfile;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAccessToken(res.access_token);
    return res.user;
  },

  async login(email: string, password: string): Promise<AuthUserProfile> {
    const res = await apiRequest<{
      access_token: string;
      user: AuthUserProfile;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAccessToken(res.access_token);
    return res.user;
  },

  async getMe(signal?: AbortSignal): Promise<AuthUserProfile> {
    return apiRequest<AuthUserProfile>('/api/auth/me', {
      method: 'GET',
      signal,
    });
  },

  async updatePreferences(
    payload: PreferencesUpdatePayload,
  ): Promise<AuthUserProfile> {
    return apiRequest<AuthUserProfile>('/api/auth/preferences', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async completeWelcomeSequence(): Promise<AuthUserProfile> {
    return apiRequest<AuthUserProfile>('/api/auth/welcome-complete', {
      method: 'POST',
    });
  },
};
