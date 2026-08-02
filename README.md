# Research Writing Assistant

A small research-writing demo: a Flask backend with a lightweight React frontend. The project demonstrates a multi-agent "research → draft → verify → format → deck" pipeline and includes a working Wikipedia search fallback so the frontend is usable without any AI provider keys.

## Prerequisites
- Python 3.10+ (Windows)
- pip

## Python dependencies
Install the runtime dependencies:

```bash
pip install Flask Flask-Cors requests python-dotenv wikipedia-api
```

If you prefer a requirements file, you can create one with the packages above.

## Environment
Copy `.env.example` to `.env` and fill any provider API keys you have (Gemini, Groq, Hugging Face). If no provider keys are set, the frontend will still work using the Wikipedia search endpoint.

## Run the backend

Start the Flask app (from the project root):

```bash
python app.py
# backend listens on http://127.0.0.1:5000 by default
```

## Run the frontend

- The frontend is static: open `index.html` in a browser, or serve the folder with a simple HTTP server for proper relative fetch behaviour:

```bash
python -m http.server 8000
# then open http://localhost:8000 in your browser
```

The frontend expects the backend at `http://127.0.0.1:5000` (see `API_BASE_URL` in `app.browser.jsx`). Adjust if you run the backend elsewhere.

## Useful API endpoints
- `GET /api/wikipedia/search?q=TOPIC&limit=5` — search Wikipedia (used as a working demo/fallback).
- `POST /api/ai/messages` — chat-style AI endpoint (requires a configured AI provider in `.env`).

## Notes & troubleshooting
- If you see CORS errors, ensure the Flask backend is running and that `Flask-Cors` is installed.
- If `ProviderUnavailable: No AI provider configured` appears from `/api/ai/messages`, add provider keys to `.env` or use the Wikipedia search flow from the frontend.

If you'd like, I can also add a `requirements.txt` or a small `start` script to streamline local dev.
