# Research Assistant Platform

This project is being built as a modern AI-powered research assistant that can help users discover papers, understand them, compare them, generate summaries, and accelerate writing. The goal is to create a platform that can compete with tools like Elicit, SciSpace, Consensus, and Perplexity AI by combining search, analysis, PDF interaction, citation support, and writing assistance in one experience.

## Final Delivery Vision

The final product will deliver a complete research workflow:

- AI chat for research questions and follow-up discussion
- Paper discovery and detailed paper analysis
- PDF upload and chat-with-PDF capabilities
- AI summarization and literature review generation
- Paper comparison and research gap detection
- Citation generation and saved research library
- Recommendations and a polished research dashboard

## What This Repository Delivers Right Now

The current version provides the foundation for that vision:

- A browser-accessible Flask backend
- A local web frontend entry point for practical testing
- REST API integrations for:
  - Wikipedia search
  - Hugging Face model and dataset discovery
  - Kaggle dataset discovery
  - AI messaging endpoints
- A modular architecture ready for future research features

## MVP Feature Set (Version 1)

The first release should focus on these core capabilities:

1. AI Chat
2. Paper Search
3. Paper Details
4. PDF Upload
5. Chat with PDFs (RAG)
6. AI Summaries
7. Literature Review Generator
8. Paper Comparison
9. Citation Generator
10. Research Gap Detection
11. Saved Library
12. Recommendations

This set provides a strong foundation while remaining realistic to build in an early production version.

## Advanced Features for Future Versions

After the MVP is stable, the project can expand into:

- AI-powered research roadmap
- Systematic literature review (SLR) workflow support
- PRISMA-style project organization
- Research novelty scoring
- Fact-checking and claim verification
- Citation graph exploration
- Semantic search across a user’s own library
- Multi-language translation and voice interaction
- Collaboration and team annotations

## Tech Stack

- Python
- Flask
- Flask-Cors
- Requests
- Wikipedia API
- Browser-based frontend served locally

## Prerequisites

- Python 3.10+
- pip

## Installation

Install dependencies:

```bash
pip install -r requirements.txt
```

## Run the Application

Start the backend:

```bash
python app.py
```

Then open the app in your browser at:

```text
http://127.0.0.1:5000/
```

## Available API Endpoints

- GET /api/status — backend health check
- GET /api/wikipedia/search — search Wikipedia
- GET /api/huggingface/models — search Hugging Face models
- GET /api/huggingface/datasets — search Hugging Face datasets
- GET /api/kaggle/datasets/search — search Kaggle datasets
- POST /api/ai/messages — AI chat endpoint

## Environment Notes

Some integrations require API credentials. If no AI provider key is configured, the AI chat endpoint will remain unavailable until the proper environment variables are set.

## Project Status

This repository now provides a practical starting point for a research assistant platform and a browser-testable foundation for future development. The next phase should focus on implementing the MVP feature set and turning the current architecture into a polished, full-featured research experience.
