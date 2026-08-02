from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional


class ProviderError(Exception):
    pass


class ProviderUnavailable(Exception):
    pass


class BaseProvider(ABC):
    """Abstract AI provider interface."""

    @abstractmethod
    def generate(self, *, system: Optional[str], messages: List[Dict[str, Any]], max_tokens: int = 1024, **kwargs) -> Dict[str, Any]:
        """Generate a response given system prompt and messages.

        Returns a JSON-serializable dict with at least `text` or `content`.
        """

    @abstractmethod
    def embeddings(self, inputs: List[str]) -> List[List[float]]:
        """Return embeddings for inputs."""

    def healthcheck(self) -> bool:
        return True


__all__ = ["BaseProvider", "ProviderError", "ProviderUnavailable"]
