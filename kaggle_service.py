import logging
import os
from typing import Any, Dict, List, Optional

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

KAGGLE_API_BASE = "https://www.kaggle.com/api/v1"


class KaggleError(Exception):
    """Generic Kaggle client error."""


class KaggleClient:
    def __init__(
        self,
        username: str,
        key: str,
        timeout: int = 15,
        retries: int = 3,
        backoff_factor: float = 0.3,
    ) -> None:
        if not username or not key:
            raise ValueError("Kaggle username and key are required.")

        self.username = username
        self.key = key
        self.timeout = timeout
        self.logger = logging.getLogger(self.__class__.__name__)
        self.session = requests.Session()
        self.session.auth = (username, key)
        self.session.headers.update({"Accept": "application/json"})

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
        path: str,
        params: Optional[Dict[str, Any]] = None,
        stream: bool = False,
    ) -> Any:
        url = f"{KAGGLE_API_BASE}{path}"
        self.logger.debug("Kaggle request %s %s params=%s stream=%s", method, url, params, stream)

        try:
            response = self.session.request(
                method=method,
                url=url,
                params=params,
                timeout=self.timeout,
                stream=stream,
            )
        except requests.RequestException as exc:
            self.logger.error("Kaggle request failed: %s", exc)
            raise KaggleError(f"Kaggle request failed: {exc}") from exc

        if stream:
            if response.status_code >= 400:
                self._handle_response(response)
            return response

        return self._handle_response(response)

    def _handle_response(self, response: requests.Response) -> Any:
        try:
            payload = response.json()
        except ValueError:
            payload = response.text

        if response.status_code >= 400:
            message = (
                payload.get("message")
                if isinstance(payload, dict)
                else str(payload)
                or f"HTTP {response.status_code}"
            )
            self.logger.error("Kaggle API error %s: %s", response.status_code, message)
            raise KaggleError(f"Kaggle API error {response.status_code}: {message}")

        return payload

    def search_datasets(self, query: str, page: int = 1, page_size: int = 20) -> Any:
        return self._request(
            "GET",
            "/datasets/list",
            params={"search": query, "page": page, "pageSize": page_size},
        )

    def download_dataset(
        self,
        dataset: str,
        file_name: Optional[str] = None,
    ) -> requests.Response:
        path = f"/datasets/download/{dataset}"
        if file_name:
            path = f"{path}/{file_name}"
        return self._request("GET", path, stream=True)

    def search_notebooks(self, query: str, page: int = 1, page_size: int = 20) -> Any:
        return self._request("GET", "/kernels/list", params={"search": query, "page": page, "pageSize": page_size})

    def search_competitions(self, query: str, page: int = 1, page_size: int = 20) -> Any:
        return self._request("GET", "/competitions/list", params={"search": query, "page": page, "pageSize": page_size})

    def search_models(self, query: str, page: int = 1, page_size: int = 20) -> Any:
        return self._request("GET", "/models/list", params={"search": query, "page": page, "pageSize": page_size})

    def dataset_metadata(self, dataset: str) -> Any:
        return self._request("GET", f"/datasets/view/{dataset}")

    def dataset_preview(self, dataset: str) -> Any:
        return self._request("GET", f"/datasets/data/{dataset}")

    def trending_datasets(self, page: int = 1, page_size: int = 20) -> Any:
        return self._request("GET", "/datasets/list", params={"sortBy": "hottest", "page": page, "pageSize": page_size})

    def recommended_datasets(self, page: int = 1, page_size: int = 20) -> Any:
        return self._request("GET", "/datasets/list", params={"sortBy": "active", "page": page, "pageSize": page_size})
