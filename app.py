import json
import logging
import os
from typing import Any, Dict, Optional

import requests
from flask import Flask, jsonify, request, Response, send_file
from flask_cors import CORS

from huggingface_service import HuggingFaceClient, HuggingFaceError
from kaggle_service import KaggleClient, KaggleError
from wikipedia_service import WikipediaClient, WikipediaError
from services.ai.provider_factory import create_provider
from services.ai.base_provider import ProviderError, ProviderUnavailable


class MissingService:
    def __init__(self, service_name: str) -> None:
        self.service_name = service_name

    def __getattr__(self, _name: str) -> Any:
        raise ValueError(f"{self.service_name} service is not configured")


def load_environment() -> None:
    try:
        from dotenv import load_dotenv
    except ImportError:
        return
    load_dotenv()


def create_app() -> Flask:
    load_environment()
    app = Flask(__name__)
    CORS(app, resources={r"/api/*": {"origins": "*"}})
    configure_logging(app)

    @app.route("/")
    @app.route("/index.html")
    def serve_index() -> Response:
        return send_file(os.path.join(os.path.dirname(__file__), "index.html"))

    @app.route("/app.browser.jsx")
    def serve_browser_js() -> Response:
        return send_file(
            os.path.join(os.path.dirname(__file__), "app.browser.jsx"),
            mimetype="application/javascript",
        )

    hf_client = create_huggingface_client() or MissingService("Hugging Face")
    kaggle_client = create_kaggle_client() or MissingService("Kaggle")
    wiki_client = create_wikipedia_client()
    ai_provider = None
    try:
        ai_provider = create_provider()
    except Exception as exc:
        app.logger.warning("AI provider creation failed: %s", exc)

    @app.errorhandler(Exception)
    def handle_general_error(error: Exception) -> Response:
        app.logger.exception("Unhandled exception")
        status_code = 500
        payload = {
            "success": False,
            "error": {
                "type": error.__class__.__name__,
                "message": str(error),
            },
        }
        if isinstance(error, (HuggingFaceError, KaggleError, ValueError)):
            status_code = 400
        return jsonify(payload), status_code

    def make_response(data: Any = None, message: str = "OK") -> Dict[str, Any]:
        return {"success": True, "message": message, "data": data}

    def get_query_param(name: str, default: Optional[Any] = None, cast_type: Optional[type] = None) -> Any:
        value = request.args.get(name, default)
        if cast_type and value is not None:
            try:
                value = cast_type(value)
            except (ValueError, TypeError):
                raise ValueError(f"Invalid query parameter '{name}'")
        return value

    # Hugging Face endpoints

    @app.route("/api/huggingface/models", methods=["GET"])
    def hf_search_models() -> Response:
        query = get_query_param("q")
        limit = get_query_param("limit", 20, int)
        filters = request.args.get("filters")
        result = hf_client.search_models(query=query, limit=limit, filters=parse_json(filters))
        return jsonify(make_response(result))

    def parse_json(value: Optional[str]) -> Optional[Dict[str, Any]]:
        if not value:
            return None
        try:
            return json.loads(value)
        except ValueError as exc:
            raise ValueError("Invalid JSON in filters parameter") from exc

    @app.route("/api/huggingface/datasets", methods=["GET"])
    def hf_search_datasets() -> Response:
        query = get_query_param("q")
        limit = get_query_param("limit", 20, int)
        filters = request.args.get("filters")
        result = hf_client.search_datasets(query=query, limit=limit, filters=parse_json(filters))
        return jsonify(make_response(result))

    @app.route("/api/huggingface/spaces", methods=["GET"])
    def hf_search_spaces() -> Response:
        query = get_query_param("q")
        limit = get_query_param("limit", 20, int)
        filters = request.args.get("filters")
        result = hf_client.search_spaces(query=query, limit=limit, filters=parse_json(filters))
        return jsonify(make_response(result))

    @app.route("/api/huggingface/inference", methods=["POST"])
    def hf_inference() -> Response:
        payload = request.get_json(force=True)
        result = hf_client.inference(
            model_id=payload.get("model_id"),
            inputs=payload.get("inputs"),
            task=payload.get("task"),
            parameters=payload.get("parameters"),
            options=payload.get("options"),
        )
        return jsonify(make_response(result))

    @app.route("/api/huggingface/summarization", methods=["POST"])
    def hf_summarization() -> Response:
        payload = request.get_json(force=True)
        result = hf_client.summarization(
            model_id=payload.get("model_id"),
            text=payload.get("text"),
            max_length=payload.get("max_length", 128),
            min_length=payload.get("min_length"),
        )
        return jsonify(make_response(result))

    @app.route("/api/huggingface/translation", methods=["POST"])
    def hf_translation() -> Response:
        payload = request.get_json(force=True)
        result = hf_client.translation(
            model_id=payload.get("model_id"),
            text=payload.get("text"),
            target_language=payload.get("target_language"),
        )
        return jsonify(make_response(result))

    @app.route("/api/huggingface/ocr", methods=["POST"])
    def hf_ocr() -> Response:
        payload = request.get_json(force=True)
        result = hf_client.ocr(model_id=payload.get("model_id"), inputs=payload.get("inputs"))
        return jsonify(make_response(result))

    @app.route("/api/huggingface/computer-vision", methods=["POST"])
    def hf_computer_vision() -> Response:
        payload = request.get_json(force=True)
        result = hf_client.computer_vision(
            model_id=payload.get("model_id"),
            inputs=payload.get("inputs"),
            task=payload.get("task", "image-classification"),
            parameters=payload.get("parameters"),
        )
        return jsonify(make_response(result))

    @app.route("/api/huggingface/speech-to-text", methods=["POST"])
    def hf_speech_to_text() -> Response:
        payload = request.get_json(force=True)
        result = hf_client.speech_to_text(model_id=payload.get("model_id"), audio_data=payload.get("audio_data"))
        return jsonify(make_response(result))

    @app.route("/api/huggingface/embeddings", methods=["POST"])
    def hf_embeddings() -> Response:
        payload = request.get_json(force=True)
        result = hf_client.embeddings(model_id=payload.get("model_id"), inputs=payload.get("inputs"))
        return jsonify(make_response(result))

    @app.route("/api/huggingface/feature-extraction", methods=["POST"])
    def hf_feature_extraction() -> Response:
        payload = request.get_json(force=True)
        result = hf_client.feature_extraction(model_id=payload.get("model_id"), inputs=payload.get("inputs"))
        return jsonify(make_response(result))

    @app.route("/api/huggingface/question-answering", methods=["POST"])
    def hf_question_answering() -> Response:
        payload = request.get_json(force=True)
        result = hf_client.question_answering(
            model_id=payload.get("model_id"),
            question=payload.get("question"),
            context=payload.get("context"),
        )
        return jsonify(make_response(result))

    @app.route("/api/huggingface/text-classification", methods=["POST"])
    def hf_text_classification() -> Response:
        payload = request.get_json(force=True)
        result = hf_client.text_classification(model_id=payload.get("model_id"), inputs=payload.get("inputs"))
        return jsonify(make_response(result))

    # Kaggle endpoints

    @app.route("/api/kaggle/datasets/search", methods=["GET"])
    def kaggle_search_datasets() -> Response:
        result = kaggle_client.search_datasets(
            query=get_query_param("q"),
            page=get_query_param("page", 1, int),
            page_size=get_query_param("page_size", 20, int),
        )
        return jsonify(make_response(result))

    @app.route("/api/kaggle/datasets/download", methods=["GET"])
    def kaggle_download_dataset() -> Response:
        dataset = get_query_param("dataset")
        file_name = get_query_param("file_name")
        response = kaggle_client.download_dataset(dataset=dataset, file_name=file_name)
        return Response(
            response.iter_content(chunk_size=8192),
            headers={
                "Content-Type": response.headers.get("Content-Type", "application/octet-stream"),
                "Content-Disposition": response.headers.get("Content-Disposition", "attachment"),
            },
        )

    @app.route("/api/kaggle/notebooks/search", methods=["GET"])
    def kaggle_search_notebooks() -> Response:
        result = kaggle_client.search_notebooks(
            query=get_query_param("q"),
            page=get_query_param("page", 1, int),
            page_size=get_query_param("page_size", 20, int),
        )
        return jsonify(make_response(result))

    @app.route("/api/kaggle/competitions/search", methods=["GET"])
    def kaggle_search_competitions() -> Response:
        result = kaggle_client.search_competitions(
            query=get_query_param("q"),
            page=get_query_param("page", 1, int),
            page_size=get_query_param("page_size", 20, int),
        )
        return jsonify(make_response(result))

    @app.route("/api/kaggle/models/search", methods=["GET"])
    def kaggle_search_models() -> Response:
        result = kaggle_client.search_models(
            query=get_query_param("q"),
            page=get_query_param("page", 1, int),
            page_size=get_query_param("page_size", 20, int),
        )
        return jsonify(make_response(result))

    @app.route("/api/kaggle/datasets/metadata", methods=["GET"])
    def kaggle_dataset_metadata() -> Response:
        result = kaggle_client.dataset_metadata(dataset=get_query_param("dataset"))
        return jsonify(make_response(result))

    @app.route("/api/kaggle/datasets/preview", methods=["GET"])
    def kaggle_dataset_preview() -> Response:
        result = kaggle_client.dataset_preview(dataset=get_query_param("dataset"))
        return jsonify(make_response(result))

    @app.route("/api/kaggle/datasets/trending", methods=["GET"])
    def kaggle_trending_datasets() -> Response:
        result = kaggle_client.trending_datasets(
            page=get_query_param("page", 1, int),
            page_size=get_query_param("page_size", 20, int),
        )
        return jsonify(make_response(result))

    @app.route("/api/kaggle/datasets/recommended", methods=["GET"])
    def kaggle_recommended_datasets() -> Response:
        result = kaggle_client.recommended_datasets(
            page=get_query_param("page", 1, int),
            page_size=get_query_param("page_size", 20, int),
        )
        return jsonify(make_response(result))

    # Wikipedia endpoints
    @app.route("/api/wikipedia/search", methods=["GET"])
    def wikipedia_search() -> Response:
        query = get_query_param("q")
        limit = get_query_param("limit", 10, int)
        if not query:
            raise ValueError("Missing query parameter 'q'")
        result = wiki_client.search(query=query, limit=limit)
        return jsonify(make_response(result))

    @app.route("/api/wikipedia/summary", methods=["GET"])
    def wikipedia_summary() -> Response:
        title = get_query_param("title") or get_query_param("q")
        if not title:
            raise ValueError("Missing title (query parameter 'title' or 'q')")
        result = wiki_client.summary(title=title)
        return jsonify(make_response(result))

    @app.route("/api/wikipedia/page", methods=["GET"])
    def wikipedia_page() -> Response:
        title = get_query_param("title")
        if not title:
            raise ValueError("Missing title (query parameter 'title')")
        include_content = get_query_param("content", "false")
        include_content = str(include_content).lower() in ("1", "true", "yes")
        related_limit = get_query_param("related_limit", 10, int)
        result = wiki_client.page(title=title, include_content=include_content, related_limit=related_limit)
        return jsonify(make_response(result))

    @app.route("/api/ai/messages", methods=["POST"])
    def ai_messages() -> Response:
        payload = request.get_json(force=True)
        system = payload.get("system")
        messages = payload.get("messages") or payload.get("content") or []
        max_tokens = payload.get("max_tokens") or payload.get("maxTokens") or 1024

        if ai_provider is None:
            prompt_text = ""
            if isinstance(messages, list):
                prompt_text = "\n".join(
                    str(item.get("content") or item.get("text") or "") for item in messages if isinstance(item, dict)
                )
            elif isinstance(messages, str):
                prompt_text = messages
            demo_text = (
                f"Demo AI response: the backend is connected and ready. "
                f"Your request was received as: {prompt_text or 'a general research prompt'}."
            )
            return jsonify(make_response({"content": [{"type": "text", "text": demo_text}], "text": demo_text}))

        try:
            result = ai_provider.generate(system=system, messages=messages, max_tokens=max_tokens, **(payload.get("options") or {}))
            return jsonify(make_response(result))
        except ProviderUnavailable as exc:
            app.logger.exception("AI provider unavailable")
            raise
        except ProviderError as exc:
            app.logger.exception("AI provider error")
            raise

    @app.route("/api/status", methods=["GET"])
    def status() -> Response:
        return jsonify(
            make_response(
                {
                    "huggingface": not isinstance(hf_client, MissingService),
                    "kaggle": not isinstance(kaggle_client, MissingService),
                    "wikipedia": True,
                    "ai_provider": ai_provider is not None,
                },
                "Service available",
            )
        )

    return app


def configure_logging(app: Flask) -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    app.logger.handlers = logging.getLogger().handlers


def create_huggingface_client() -> Optional[HuggingFaceClient]:
    token = os.environ.get("HUGGINGFACE_API_TOKEN")
    if not token:
        return None
    return HuggingFaceClient(api_token=token)


def create_kaggle_client() -> Optional[KaggleClient]:
    username = os.environ.get("KAGGLE_USERNAME")
    key = os.environ.get("KAGGLE_KEY")
    if not username or not key:
        return None
    return KaggleClient(username=username, key=key)


def create_wikipedia_client() -> WikipediaClient:
    # Language could be made configurable later via env var
    return WikipediaClient()


if __name__ == "__main__":
    app = create_app()
    app.run(host="0.0.0.0", port=5000)
