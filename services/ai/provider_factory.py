from __future__ import annotations

import os
import logging
from typing import Optional

from services.ai.base_provider import BaseProvider, ProviderUnavailable
from services.ai.huggingface_provider import HuggingFaceProvider
from services.ai.gemini_provider import GeminiProvider
from services.ai.groq_provider import GroqProvider


logger = logging.getLogger(__name__)


def create_provider() -> BaseProvider:
    """Create an AI provider based on environment configuration.

    Uses `AI_PROVIDER` env var to select provider. Falls back automatically
    to other providers if the requested one is unavailable.
    """
    provider = os.environ.get("AI_PROVIDER", "huggingface").lower()
    order = [provider]
    # append fallback order
    for p in ("gemini", "groq", "huggingface"):
        if p not in order:
            order.append(p)

    last_exc: Optional[Exception] = None
    for p in order:
        try:
            if p == "huggingface":
                api_token = os.environ.get("HF_TOKEN")
                logger.info("Trying Hugging Face provider")
                return HuggingFaceProvider(api_token=api_token)
            if p == "gemini":
                api_key = os.environ.get("GEMINI_API_KEY")
                logger.info("Trying Gemini provider")
                return GeminiProvider(api_key=api_key)
            if p == "groq":
                api_key = os.environ.get("GROQ_API_KEY")
                logger.info("Trying Groq provider")
                return GroqProvider(api_key=api_key)
        except ProviderUnavailable as exc:
            last_exc = exc
            logger.warning("Provider %s unavailable: %s", p, exc)
            continue
    raise ProviderUnavailable(f"No AI provider available: last error: {last_exc}")


__all__ = ["create_provider"]
