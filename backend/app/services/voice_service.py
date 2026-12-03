from __future__ import annotations

from typing import Any, Dict, Optional

from ..models.conversation import VoiceSpeakRequest, VoiceTranscribeRequest


class VoiceProvider:
    """Modular voice provider interface ready for future Gemini Live speech-to-speech."""

    name: str = "browser_web_speech_fallback"

    def process_transcript(self, req: VoiceTranscribeRequest) -> Dict[str, Any]:
        return {
            "provider": self.name,
            "transcript": req.transcript.strip(),
            "confidence": req.confidence,
            "language": req.language,
        }

    def prepare_speech_output(self, req: VoiceSpeakRequest) -> Dict[str, Any]:
        return {
            "provider": self.name,
            "mode": "client_speech_synthesis",
            "text": req.text,
            "voice_profile": req.voice_profile,
            "speaking_rate": req.speaking_rate,
            "language": req.language,
            "gemini_live_available": False,
        }


class GeminiLiveProviderStub(VoiceProvider):
    """Reserved interface for future low-latency Gemini Live bidirectional audio streaming."""

    name: str = "gemini_live_future"

    def prepare_speech_output(self, req: VoiceSpeakRequest) -> Dict[str, Any]:
        return {
            "provider": self.name,
            "mode": "client_speech_synthesis_fallback",
            "text": req.text,
            "voice_profile": req.voice_profile,
            "speaking_rate": req.speaking_rate,
            "language": req.language,
            "gemini_live_available": False,
        }


class VoiceService:
    def __init__(self, provider: Optional[VoiceProvider] = None) -> None:
        self.provider = provider or VoiceProvider()

    def transcribe(self, req: VoiceTranscribeRequest) -> Dict[str, Any]:
        return self.provider.process_transcript(req)

    def synthesize(self, req: VoiceSpeakRequest) -> Dict[str, Any]:
        return self.provider.prepare_speech_output(req)
