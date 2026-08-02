from __future__ import annotations

from typing import Any, Dict, List, Optional
import logging

from services.ai.base_provider import BaseProvider, ProviderUnavailable, ProviderError

try:
    from huggingface_service import HuggingFaceClient
except Exception:  # pragma: no cover - optional dependency
    HuggingFaceClient = None


logger = logging.getLogger(__name__)


class HuggingFaceProvider(BaseProvider):
    def __init__(self, api_token: Optional[str] = None):
        if HuggingFaceClient is None:
            raise ProviderUnavailable("Hugging Face client not available")
        if not api_token:
            # client will itself raise if env missing
            self.client = HuggingFaceClient(api_token=None)
        else:
            self.client = HuggingFaceClient(api_token=api_token)

    def generate(self, *, system: Optional[str], messages: List[Dict[str, Any]], max_tokens: int = 1024, **kwargs) -> Dict[str, Any]:
        # Map simple messages to text input for HF inference models
        try:
            inputs = "\n".join([m.get("content") or m.get("text") or "" for m in messages])
            result = self.client.inference(model_id=kwargs.get("model_id", "gpt2"), inputs=inputs, task=kwargs.get("task", "text-generation"))
            return {"text": result}
        except Exception as exc:
            logger.exception("Hugging Face provider error")
            raise ProviderError(str(exc))

    def embeddings(self, inputs: List[str]) -> List[List[float]]:
        try:
            res = self.client.embeddings(model_id="sentence-transformers/all-MiniLM-L6-v2", inputs=inputs)
            return res
        except Exception as exc:
            logger.exception("Hugging Face embeddings error")
            raise ProviderError(str(exc))


__all__ = ["HuggingFaceProvider"]
