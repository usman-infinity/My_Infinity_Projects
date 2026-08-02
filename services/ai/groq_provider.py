from __future__ import annotations

import json
import logging
from typing import Any, Dict, List, Optional

import requests

from services.ai.base_provider import BaseProvider, ProviderUnavailable, ProviderError


logger = logging.getLogger(__name__)


class GroqProvider(BaseProvider):
    """Groq model provider implementation using the Groq REST API."""

    BASE_URL = "https://api.groq.com/v1"
    DEFAULT_MODEL = "groq-1.0"
    DEFAULT_EMBEDDING_MODEL = "groq-1.0-embed"

    def __init__(self, api_key: Optional[str] = None):
        if not api_key:
            raise ProviderUnavailable("GROQ_API_KEY not configured")
        self.api_key = api_key
        self.session = requests.Session()
        self.session.headers.update({
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}",
            "apiKey": self.api_key,
        })

    def _request(self, path: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        url = f"{self.BASE_URL}{path}"
        try:
            response = self.session.post(url, json=payload, timeout=25)
            response.raise_for_status()
            return response.json()
        except requests.RequestException as exc:
            logger.exception("Groq API request failed")
            raise ProviderError(str(exc)) from exc
        except ValueError as exc:
            raise ProviderError("Groq API returned invalid JSON") from exc

    def _build_prompt(self, system: Optional[str], messages: List[Dict[str, Any]]) -> str:
        lines: List[str] = []
        if system:
            lines.append(f"System: {system}")
        for message in messages:
            role = str(message.get("role", "user")).lower()
            content = message.get("content") or message.get("text") or ""
            if isinstance(content, list):
                content = "\n".join(str(item) for item in content)
            text = str(content).strip()
            if not text:
                continue
            if role == "assistant":
                lines.append(f"Assistant: {text}")
            elif role == "system":
                lines.append(f"System: {text}")
            else:
                lines.append(f"User: {text}")
        return "\n".join(lines).strip()

    def _extract_text(self, result: Dict[str, Any]) -> str:
        if not isinstance(result, dict):
            raise ProviderError("Unexpected Groq response format")

        if "outputs" in result and isinstance(result["outputs"], list) and result["outputs"]:
            first = result["outputs"][0]
            if isinstance(first, dict):
                if "content" in first and isinstance(first["content"], str):
                    return first["content"]
                if "text" in first:
                    return str(first["text"])
                if "data" in first and isinstance(first["data"], list):
                    for item in first["data"]:
                        if isinstance(item, dict) and "text" in item:
                            return str(item["text"])
            if isinstance(first, str):
                return first

        if "data" in result and isinstance(result["data"], list) and result["data"]:
            first = result["data"][0]
            if isinstance(first, dict) and "text" in first:
                return str(first["text"])
            if isinstance(first, list) and first:
                return str(first[0])

        if "choices" in result and isinstance(result["choices"], list) and result["choices"]:
            first_choice = result["choices"][0]
            if isinstance(first_choice, dict) and "text" in first_choice:
                return str(first_choice["text"])

        raise ProviderError("Could not parse Groq text response")

    def generate(self, *, system: Optional[str], messages: List[Dict[str, Any]], max_tokens: int = 1024, **kwargs) -> Dict[str, Any]:
        model = kwargs.get("model_id", self.DEFAULT_MODEL)
        prompt = self._build_prompt(system=system, messages=messages or [])
        if not prompt:
            raise ProviderError("Groq provider requires at least one message or system prompt")

        payload: Dict[str, Any] = {
            "instances": [{"prompt": prompt}],
            "temperature": kwargs.get("temperature", 0.7),
        }
        if max_tokens:
            payload["max_tokens"] = max_tokens
        if kwargs.get("top_p") is not None:
            payload["top_p"] = kwargs.get("top_p")
        if kwargs.get("candidate_count") is not None:
            payload["candidate_count"] = int(kwargs.get("candidate_count"))

        result = self._request(f"/models/{model}/infer", payload)
        return {"text": self._extract_text(result), "raw": result}

    def embeddings(self, inputs: List[str]) -> List[List[float]]:
        if not inputs:
            return []
        model = self.DEFAULT_EMBEDDING_MODEL
        payload = {"instances": inputs}
        result = self._request(f"/models/{model}/embed", payload)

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
            for output in result["outputs"]:
                if isinstance(output, dict) and "embedding" in output:
                    embeddings.append(output["embedding"])
            if embeddings:
                return embeddings
        raise ProviderError("Could not parse Groq embeddings response")


__all__ = ["GroqProvider"]
