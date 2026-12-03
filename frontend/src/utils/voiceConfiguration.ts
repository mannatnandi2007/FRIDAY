/**
 * Centralized Indian English (en-IN) female voice selection and configuration for FRIDAY.
 * Prioritizes natural female Indian English voices across OS/browser SpeechSynthesis engines
 * with graceful fallbacks when en-IN voices are unavailable.
 */

const INDIAN_FEMALE_PATTERNS: RegExp[] = [
  /neerja.*natural/i,
  /neerja/i,
  /veena/i,
  /swara/i,
  /heera/i,
  /aditi/i,
  /raveena/i,
  /priya/i,
  /kavya/i,
  /google.*india/i,
  /india.*female/i,
];

const GENERAL_FEMALE_PATTERNS: RegExp[] = [
  /aria.*natural/i,
  /jenny.*natural/i,
  /zira/i,
  /aria/i,
  /jenny/i,
  /samantha/i,
  /google uk english female/i,
  /google us english/i,
  /victoria/i,
  /karen/i,
  /moira/i,
  /tessa/i,
  /female/i,
  /woman/i,
];

const MALE_VOICE_EXCLUDE =
  /\b(male|david|mark|daniel|alex|fred|rishi|prabhat|madhur|hemant|ravi|george|ryan|guy)\b/i;

export const FRIDAY_VOICE_DEFAULTS = {
  rate: 0.96,
  pitch: 1.04,
  lang: 'en-IN',
};

function isIndianEnglishVoice(voice: SpeechSynthesisVoice): boolean {
  const norm = voice.lang.replace('_', '-').toLowerCase();
  return norm === 'en-in' || norm.startsWith('en-in-');
}

export function loadAvailableVoices(
  timeoutMs = 500,
): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve([]);
  }
  const immediate = window.speechSynthesis.getVoices();
  if (immediate.length > 0) {
    return Promise.resolve(immediate);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener('voiceschanged', onVoices);
      resolve(window.speechSynthesis.getVoices());
    };
    const onVoices = () => finish();
    window.speechSynthesis.addEventListener('voiceschanged', onVoices);
    window.setTimeout(finish, timeoutMs);
  });
}

export function selectFridayFemaleVoice(
  voices: SpeechSynthesisVoice[],
  preferredUri?: string,
  preferredLangPrefix = 'en-IN',
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;

  if (preferredUri) {
    const explicit = voices.find((v) => v.voiceURI === preferredUri);
    if (explicit) return explicit;
  }

  const indianVoices = voices.filter(isIndianEnglishVoice);
  const wantIndian =
    preferredLangPrefix.replace('_', '-').toLowerCase().startsWith('en');

  // 1. Prefer female-sounding Indian English (en-IN) voices
  if (wantIndian && indianVoices.length > 0) {
    for (const pattern of [...INDIAN_FEMALE_PATTERNS, ...GENERAL_FEMALE_PATTERNS]) {
      const match = indianVoices.find(
        (v) => pattern.test(v.name) && !MALE_VOICE_EXCLUDE.test(v.name),
      );
      if (match) return match;
    }
    const nonMaleIndian = indianVoices.find(
      (v) => !MALE_VOICE_EXCLUDE.test(v.name),
    );
    if (nonMaleIndian) return nonMaleIndian;
  }

  // 2. Fallback to requested language prefix (e.g. hi-IN or en-*)
  const basePrefix = preferredLangPrefix.split(/[-_]/)[0].toLowerCase();
  const langVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(basePrefix),
  );
  const pool = langVoices.length > 0 ? langVoices : voices;

  for (const pattern of [...INDIAN_FEMALE_PATTERNS, ...GENERAL_FEMALE_PATTERNS]) {
    const match = pool.find(
      (v) => pattern.test(v.name) && !MALE_VOICE_EXCLUDE.test(v.name),
    );
    if (match) return match;
  }

  // 3. Fallback across all voices matching female pattern
  for (const pattern of [...INDIAN_FEMALE_PATTERNS, ...GENERAL_FEMALE_PATTERNS]) {
    const match = voices.find(
      (v) => pattern.test(v.name) && !MALE_VOICE_EXCLUDE.test(v.name),
    );
    if (match) return match;
  }

  // 4. Deterministic non-male fallback
  const nonMale = pool.find((v) => !MALE_VOICE_EXCLUDE.test(v.name));
  return nonMale || pool[0] || null;
}

export function sortVoicesForPicker(
  voices: SpeechSynthesisVoice[],
): SpeechSynthesisVoice[] {
  return [...voices].sort((a, b) => {
    const aIn = isIndianEnglishVoice(a) ? 0 : a.lang.toLowerCase().startsWith('en') ? 1 : 2;
    const bIn = isIndianEnglishVoice(b) ? 0 : b.lang.toLowerCase().startsWith('en') ? 1 : 2;
    if (aIn !== bIn) return aIn - bIn;
    return a.name.localeCompare(b.name);
  });
}

export async function prepareFemaleVoice(): Promise<SpeechSynthesisVoice | null> {
  const voices = await loadAvailableVoices(400);
  return selectFridayFemaleVoice(voices);
}
