import type { AssistantSettings } from '../types/friday';

const SETTINGS_STORAGE_KEY = 'friday_user_settings_v1';

export const DEFAULT_ASSISTANT_SETTINGS: AssistantSettings = {
  theme: 'system',
  speechOutputEnabled: true,
  browserVoiceUri: '',
  speakingRate: 0.96,
  languagePreference: 'Hinglish',
  hinglishMode: true,
  personality: 'executive_concise',
  bargeInEnabled: true,
  wakeWordEnabled: false,
  transcriptAutoScroll: true,
  notificationsEnabled: false,
};

export function loadAssistantSettings(): AssistantSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_ASSISTANT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AssistantSettings>;
    return {
      ...DEFAULT_ASSISTANT_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_ASSISTANT_SETTINGS;
  }
}

export function saveAssistantSettings(settings: AssistantSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
