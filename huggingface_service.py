import logging
import json
from typing import Any, Dict, Optional, Union

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

HUGGINGFACE_SEARCH_URL = "https://huggingface.co/api"
HUGGINGFACE_INFERENCE_URL = "https://api-inference.huggingface.co/models"


class HuggingFaceError(Exception):
    """Generic Hugging Face client error."""


class HuggingFaceClient:
    def __init__(
        self,
        api_token: str,
        timeout: int = 15,
        retries: int = 3,
        backoff_factor: float = 0.3,
    ) -> None:
        if not api_token:
            raise ValueError("Hugging Face API token is required.")

        self.api_token = api_token
        self.timeout = timeout
        self.logger = logging.getLogger(self.__class__.__name__)
        self.session = requests.Session()
        self.session.headers.update(
            {
                "Authorization": f"Bearer {self.api_token}",
                "Accept": "application/json",
            }
        )

        retry = Retry(
            total=retries,
            backoff_factor=backoff_factor,
            status_forcelist=[429, 500, 502, 503, 504],
            allowed_methods=["GET", "POST", "PUT", "DELETE", "HEAD", "OPTIONS"],
            raise_on_status=False,
        )
        adapter = HTTPAdapter(max_retries=retry)
        self.session.mount("https://", adapter)
        self.session.mount("http://", adapter)

    def _request(
        self,
        method: str,
        url: str,
        params: Optional[Dict[str, Any]] = None,
        json_body: Optional[Dict[str, Any]] = None,
        data: Optional[Union[bytes, str]] = None,
        headers: Optional[Dict[str, str]] = None,
    ) -> Any:
        request_headers = self.session.headers.copy()
        if headers:
            request_headers.update(headers)

        self.logger.debug(
            "Hugging Face request %s %s params=%s headers=%s",
            method,
            url,
            params,
            {k: v for k, v in request_headers.items() if k != "Authorization"},
        )

        try:
            response = self.session.request(
                method=method,
                url=url,
                params=params,
                json=json_body,
                data=data,
                headers=request_headers,
                timeout=self.timeout,
            )
        except requests.RequestException as exc:
            self.logger.error("Hugging Face request failed: %s", exc)
            raise HuggingFaceError(f"Hugging Face request failed: {exc}") from exc

        return self._handle_response(response)

    def _handle_response(self, response: requests.Response) -> Any:
        try:
            payload = response.json()
        except ValueError:
            payload = response.text

        if response.status_code >= 400:
            message = (
                payload.get("error")
                if isinstance(payload, dict)
                else str(payload)
                or f"HTTP {response.status_code}"
            )
            self.logger.error(
                "Hugging Face API error %s: %s",
                response.status_code,
                message,
            )
            raise HuggingFaceError(
                f"Hugging Face API error {response.status_code}: {message}"
            )

        return payload

    def _search(
        self,
        endpoint: str,
        query: str,
        limit: int = 20,
        filters: Optional[Dict[str, Any]] = None,
    ) -> Any:
        params = {"search": query, "limit": limit}
        if filters:
            params.update(filters)

        return self._request(
            method="GET",
            url=f"{HUGGINGFACE_SEARCH_URL}/{endpoint}",
            params=params,
        )

    def search_models(
        self,
        query: str,
        limit: int = 20,
        filters: Optional[Dict[str, Any]] = None,
    ) -> Any:
        return self._search("models", query, limit, filters)

    def search_datasets(
        self,
        query: str,
        limit: int = 20,
        filters: Optional[Dict[str, Any]] = None,
    ) -> Any:
        return self._search("datasets", query, limit, filters)

    def search_spaces(
        self,
        query: str,
        limit: int = 20,
        filters: Optional[Dict[str, Any]] = None,
    ) -> Any:
        return self._search("spaces", query, limit, filters)

    def inference(
        self,
        model_id: str,
        inputs: Any,
        task: Optional[str] = None,
        parameters: Optional[Dict[str, Any]] = None,
        options: Optional[Dict[str, Any]] = None,
    ) -> Any:
        if not model_id:
            raise ValueError("model_id is required for inference.")

        url = f"{HUGGINGFACE_INFERENCE_URL}/{model_id}"
        payload: Dict[str, Any] = {"inputs": inputs}
        if task:
            payload["task"] = task
        if parameters:
            payload["parameters"] = parameters
        if options:
            payload["options"] = options

        if isinstance(inputs, (bytes, bytearray)):
            headers = {"Content-Type": "application/octet-stream"}
            return self._request(
                method="POST",
                url=url,
                data=inputs,
                headers=headers,
                json_body={k: v for k, v in payload.items() if k != "inputs"},
            )

        return self._request(method="POST", url=url, json_body=payload)

    def summarization(
        self,
        model_id: str,
        text: str,
        max_length: int = 128,
        min_length: Optional[int] = None,
    ) -> Any:
        parameters = {"max_length": max_length}
        if min_length is not None:
            parameters["min_length"] = min_length
        return self.inference(
            model_id=model_id,
            inputs=text,
            task="summarization",
            parameters=parameters,
        )

    def translation(
        self,
        model_id: str,
        text: str,
        target_language: str,
    ) -> Any:
        return self.inference(
            model_id=model_id,
            inputs=text,
            task="translation",
            parameters={"target_language": target_language},
        )

    def ocr(self, model_id: str, inputs: Any) -> Any:
        return self.inference(model_id=model_id, inputs=inputs, task="ocr")

    def computer_vision(
        self,
        model_id: str,
        inputs: Any,
        task: str = "image-classification",
        parameters: Optional[Dict[str, Any]] = None,
    ) -> Any:
        return self.inference(
            model_id=model_id,
            inputs=inputs,
            task=task,
            parameters=parameters,
        )

    def speech_to_text(self, model_id: str, audio_data: Any) -> Any:
        return self.inference(
            model_id=model_id,
            inputs=audio_data,
            task="automatic-speech-recognition",
        )

    def embeddings(self, model_id: str, inputs: Any) -> Any:
        return self.inference(
            model_id=model_id,
            inputs=inputs,
            task="feature-extraction",
        )

    def feature_extraction(self, model_id: str, inputs: Any) -> Any:
        return self.embeddings(model_id, inputs)

    def question_answering(
        self,
        model_id: str,
        question: str,
        context: str,
    ) -> Any:
        return self.inference(
            model_id=model_id,
            inputs={"question": question, "context": context},
            task="question-answering",
        )

    def text_classification(self, model_id: str, inputs: Any) -> Any:
        return self.inference(
            model_id=model_id,
            inputs=inputs,
            task="text-classification",
        )
