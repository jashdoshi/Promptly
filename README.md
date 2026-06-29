# Promptly

Promptly is a multi-part prompt optimization platform built around four cooperating components:

- a React web app for managing sessions and reviewing results
- a Chrome extension that works inside supported LLM websites
- a FastAPI backend for auth, sessions, usage, and orchestration
- a reusable Python engine for intent analysis, questionnaire generation, and prompt optimization

## Architecture

Promptly is organized as a small monorepo with clear boundaries between product surfaces:

| Component | Path | Responsibility |
| --- | --- | --- |
| Web app | [`promptly-web/`](./promptly-web) | User-facing dashboard, auth flows, session history, and results |
| Browser extension | [`promptly-extension/`](./promptly-extension) | In-page assistant for supported LLM sites |
| Backend API | [`promptly-backend/`](./promptly-backend) | Session management, authentication checks, usage tracking, and engine orchestration |
| Prompt engine | [`promptly-engine/`](./promptly-engine) | Prompt analysis and optimization logic used by the backend and engine service |

The web app talks to the backend API. The backend coordinates with the engine service and Supabase. The extension talks to the backend and Supabase, then writes optimized prompts back into supported LLM composers.

## Repository Layout

- `promptly-web/` React + TypeScript + Vite front end
- `promptly-backend/` FastAPI service
- `promptly-engine/` Python service and reusable prompt logic
- `promptly-extension/` Manifest V3 browser extension

Each subproject also has its own README with component-specific notes.

## Prerequisites

- Node.js 18+ for the web app
- Python 3.11+ for the backend and engine
- Chrome or a Chromium-based browser for the extension
- Supabase project credentials
- OpenAI API key for the backend and engine runtime

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/jashdoshi/Promptly.git
cd Promptly
```

### 2. Configure the web app

```bash
cd promptly-web
npm install
cp .env.example .env
```

Populate the following values in `promptly-web/.env`:

- `VITE_BACKEND_BASE_URL`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

### 3. Configure the backend

```bash
cd ../promptly-backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -e .
cp .env.example .env
```

Populate the backend environment with the Supabase, JWT, engine, and OpenAI settings required by `promptly-backend/app/config.py`.

### 4. Configure the engine

```bash
cd ../promptly-engine
python3.11 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -e .
```

The engine expects its OpenAI credentials and runtime configuration in environment variables.

### 5. Load the extension

Open `chrome://extensions`, enable Developer Mode, then load the `promptly-extension/` directory as an unpacked extension.

## Environment Variables

### Web app

Defined in [`promptly-web/.env.example`](./promptly-web/.env.example):

- `VITE_BACKEND_BASE_URL`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

### Backend

Defined in [`promptly-backend/.env.example`](./promptly-backend/.env.example):

- `ENVIRONMENT`
- `LOG_LEVEL`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `JWT_AUDIENCE`
- `JWT_ISSUER`
- `ENGINE_BASE_URL`
- `ENGINE_REQUEST_TIMEOUT_SECONDS`
- `OPENAI_API_KEY`
- `EDGE_FUNCTIONS_ENABLED`
- `ALLOW_DIRECT_SESSION_NAME_WRITE`

### Engine

The engine reads its runtime settings from environment variables, including:

- `OPENAI_API_KEY`
- `LOG_LEVEL`

## Running Locally

### Web app

```bash
cd promptly-web
npm run dev
```

The Vite dev server runs on the default port `5173`.

### Backend API

```bash
cd promptly-backend
source .venv/bin/activate
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Engine service

```bash
cd promptly-engine
source .venv/bin/activate
python -m uvicorn server.app:app --reload --host 127.0.0.1 --port 8001
```

### Extension

After loading the unpacked extension, open one of the supported LLM sites and sign in when prompted. The extension currently targets:

- ChatGPT
- Claude
- Gemini
- Grok
- Perplexity
- DeepSeek

## Validation And Checks

- Web app: `npm run lint` and `npm run build`
- Engine: `pytest` from `promptly-engine/` if your Python environment includes pytest
- Backend and extension: follow the component-specific READMEs and Dockerfiles for the current runtime expectations

## Deployment Notes

- The backend and engine each have a Dockerfile in their own directories.
- The web app builds as a static front end from the Vite project in `promptly-web/`.
- The extension is distributed as a Chrome extension package built from `promptly-extension/`.

## Supporting Docs

- [`promptly-web/README.md`](./promptly-web/README.md)
- [`promptly-backend/README.md`](./promptly-backend/README.md)
- [`promptly-engine/README.md`](./promptly-engine/README.md)
- [`promptly-extension/README.md`](./promptly-extension/README.md)
