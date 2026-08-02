from __future__ import annotations

import json
import logging
from typing import Any, Dict, List, Optional

import requests

from services.ai.base_provider import BaseProvider, ProviderUnavailable, ProviderError


logger = logging.getLogger(__name__)


class GeminiProvider(BaseProvider):
    """Google Gemini provider implementation using the Gemini REST API."""

    BASE_URL = "https://gemini.googleapis.com/v1"
    DEFAULT_MODEL = "gemini-3.5-flash"
    DEFAULT_EMBEDDING_MODEL = "gemini-3.5-embed-lite"

    def __init__(self, api_key: Optional[str] = None):
        if not api_key:
            raise ProviderUnavailable("GEMINI_API_KEY not configured")
        self.api_key = api_key
        self.session = requests.Session()
        self.session.headers.update({
            "Content-Type": "application/json",
            "X-Goog-Api-Key": self.api_key,
        })

    def _build_messages(self, system: Optional[str], messages: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        built_messages: List[Dict[str, Any]] = []
        if system:
            built_messages.append(
                {
                    "author": "system",
                    "content": [{"type": "text", "text": str(system)}],
                }
            )

        for message in messages:
            role = str(message.get("role", "user")).lower()
            content = message.get("content") or message.get("text") or ""
            if isinstance(content, list):
                content = "\n".join(str(item) for item in content)
            text = str(content)
            if not text.strip():
                continue
            if role not in ("user", "assistant", "system"):
                role = "user"
            built_messages.append(
                {
                    "author": role,
                    "content": [{"type": "text", "text": text}],
                }
            )
        return built_messages

    def _request(self, path: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        url = f"{self.BASE_URL}{path}"
        try:
            response = self.session.post(url, params={"key": self.api_key}, json=payload, timeout=25)
            response.raise_for_status()
            return response.json()
        except requests.RequestException as exc:
            logger.exception("Gemini API request failed")
            raise ProviderError(str(exc)) from exc
        except ValueError as exc:
            raise ProviderError("Gemini API returned invalid JSON") from exc

    def _extract_text(self, result: Dict[str, Any]) -> str:
        if not isinstance(result, dict):
            raise ProviderError("Unexpected Gemini response format")

        for key in ("candidates", "output", "outputs", "choices"):
            data = result.get(key)
            if not data:
                continue
            if isinstance(data, list) and data:
                first = data[0]
                if isinstance(first, dict):
                    if "content" in first:
                        content = first["content"]
                        if isinstance(content, str):
                            return content
                        if isinstance(content, list) and content:
                            if isinstance(content[0], dict) and "text" in content[0]:
                                return content[0]["text"]
                    if "text" in first:
                        return first["text"]
                    if "message" in first and isinstance(first["message"], dict):
                        return first["message"].get("content", "")
                if isinstance(first, str):
                    return first
            if isinstance(data, dict):
                if "content" in data and isinstance(data["content"], str):
                    return data["content"]
                if "text" in data:
                    return data["text"]
        raise ProviderError("Could not parse Gemini text response")

    def generate(self, *, system: Optional[str], messages: List[Dict[str, Any]], max_tokens: int = 1024, **kwargs) -> Dict[str, Any]:
        model = kwargs.get("model_id", self.DEFAULT_MODEL)
        temperature = kwargs.get("temperature", 0.7)
        top_p = kwargs.get("top_p")
        max_output_tokens = kwargs.get("max_output_tokens", max_tokens)
        built_messages = self._build_messages(system=system, messages=messages or [])
        if not built_messages:
            raise ProviderError("Gemini provider requires at least one message or system prompt")

        payload: Dict[str, Any] = {
            "prompt": {"messages": built_messages},
            "temperature": temperature,
            "maxOutputTokens": max_output_tokens,
        }
        if top_p is not None:
            payload["topP"] = top_p
        if kwargs.get("candidate_count") is not None:
            payload["candidateCount"] = int(kwargs.get("candidate_count"))

        result = self._request(f"/models/{model}:generate", payload)
        return {"text": self._extract_text(result), "raw": result}

    def embeddings(self, inputs: List[str]) -> List[List[float]]:
        if not inputs:
            return []
        model = self.DEFAULT_EMBEDDING_MODEL
        payload = {"instances": inputs}
        result = self._request(f"/models/{model}:embed", payload)
        if "embeddings" in result and isinstance(result["embeddings"], list):
            return result["embeddings"]
        if "data" in result and isinstance(result["data"], list):
            embeddings = []
            for item in result["data"]:
                if isinstance(item, dict) and "embedding" in item:
                    embeddings.append(item["embedding"])
            if embeddings:
                return embeddings
        if "outputs" in result and isinstance(result["outputs"], list):
            embeddings = []
            for item in result["outputs"]:
                if isinstance(item, dict) and "embedding" in item:
                    embeddings.append(item["embedding"])
            if embeddings:
                return embeddings
        raise ProviderError("Could not parse Gemini embeddings response")


__all__ = ["GeminiProvider"]
