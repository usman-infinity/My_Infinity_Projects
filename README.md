# 🔬 Infinity Research Assistant

<div align="center">

**An AI-powered research workspace designed to discover, understand, compare, and summarize academic knowledge.**

[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/) [![Flask](https://img.shields.io/badge/Flask-000000?style=for-the-badge&logo=flask&logoColor=white)](https://flask.palletsprojects.com/) [![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)

</div>

---

## ✨ Overview

**Infinity Research Assistant** is a browser-based research platform that brings search, document understanding, AI conversations, and writing assistance into one focused workflow.

It combines a Flask backend, a responsive local frontend, and integrations with major research and AI resources—giving researchers a practical foundation for early-stage academic exploration.

---

## 🚀 Key Capabilities

| Capability | What it enables |
|---|---|
| 💬 **AI Research Chat** | Ask focused questions and continue detailed follow-up discussions |
| 🔎 **Paper Discovery** | Search and explore research papers through connected services |
| 📄 **PDF Workspace** | Upload documents and build chat-with-PDF workflows |
| 🧠 **AI Summaries** | Generate concise summaries and literature-review material |
| ⚖️ **Paper Comparison** | Identify similarities, differences, and gaps across research |
| 📚 **Saved Library** | Keep track of useful papers and research resources |
| 🔗 **Citation Support** | Generate and organize references for academic writing |

> The project is actively evolving: the current repository provides the core application and integration foundation, with additional MVP and advanced features planned.

---

## 🧩 MVP Feature Set

- [ ] AI chat for research questions
- [ ] Academic paper search and metadata discovery
- [ ] Detailed paper views
- [ ] PDF upload and parsing
- [ ] Retrieval-Augmented Generation (RAG)
- [ ] AI-generated summaries
- [ ] Literature review generation
- [ ] Cross-paper comparison
- [ ] Citation generation
- [ ] Personal saved library
- [ ] Recommendations and research dashboard

---

## 🛠️ Technology Stack

- **Backend:** Python & Flask
- **Frontend:** HTML, CSS, JavaScript, JSX
- **API Support:** Flask-CORS & Requests
- **Data Sources:** Wikipedia, Hugging Face, Kaggle
- **AI:** Configurable messaging and AI provider integration
- **Architecture:** Modular service-oriented structure

---

## 📁 Repository Structure

```text
.
├── app.py                         # Flask application and API routes
├── index.html                     # Browser frontend entry point
├── app.browser.jsx                # Browser-compatible JSX application
├── research-writing-assistant.jsx # Research and writing interface
├── transform_jsx.py               # JSX transformation utility
├── wikipedia_service.py           # Wikipedia integration
├── huggingface_service.py         # Hugging Face integration
├── kaggle_service.py              # Kaggle integration
├── services/                      # Additional modular integrations
├── requirements.txt               # Python dependencies
├── .env.example                   # Example environment configuration
└── .gitignore                     # Ignored files and secrets
```

---

## ⚙️ Prerequisites

- Python **3.10 or newer**
- `pip`
- An optional AI provider API key, depending on enabled integrations

---

## 🏁 Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/usman-infinity/My_Infinity_Projects.git
cd My_Infinity_Projects
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and add credentials for any integrations you want to enable. Never commit real API keys or credentials to GitHub.

### 4. Start the backend

```bash
python app.py
```

### 5. Open the application

Visit:

```text
http://127.0.0.1:5000/
```

---

## 🔌 Available API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/status` | Backend health check |
| `GET` | `/api/wikipedia/search` | Search Wikipedia |
| `GET` | `/api/huggingface/models` | Discover Hugging Face models |
| `GET` | `/api/huggingface/datasets` | Discover Hugging Face datasets |
| `GET` | `/api/kaggle/datasets/search` | Search Kaggle datasets |
| `POST` | `/api/ai/messages` | Send a message to the AI endpoint |

> Some integrations may require valid environment variables or external service credentials.

---

## 🌱 Roadmap

### Next

- Complete the core MVP workflow
- Add persistent document and library storage
- Improve retrieval quality and source-grounded responses
- Build a polished research dashboard

### Future

- Systematic literature review support
- PRISMA-style project organization
- Research novelty scoring
- Fact-checking and claim verification
- Citation knowledge graphs
- Semantic search across personal libraries
- Multilingual translation and voice interaction
- Collaborative annotations and team workspaces

---

## 🤝 Contributing

Contributions are welcome.

1. Fork the repository
2. Create a feature branch
3. Commit your changes with a clear message
4. Open a pull request

Please keep contributions focused, documented, and easy to test.

---

## 📬 Contact

Created and maintained by [**@usman-infinity**](https://github.com/usman-infinity).

<p align="center"><strong>Building smarter tools for research, discovery, and knowledge.</strong></p>
