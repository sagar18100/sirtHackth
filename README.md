# Scheme Discovery and Application Planning Agent

> **Problem Statement:** `TODO: Add official Problem Statement ID & Title, or "Open Innovation – Scheme Discovery and Application Planning Agent"`  
> **Event:** HyperLearningTech Winter Hackathon '26 (26–27 December 2026)

## 1. Problem Statement

Citizens frequently miss out on government benefits or waste hours on incorrect portals because:

- Eligibility criteria, required documents, and deadlines are scattered across multiple government websites and PDFs.
- Generic AI chatbots often hallucinate rules or give outdated eligibility advice.
- Language barriers and complex forms make it difficult for everyday users to understand what applies to them.

## 2. Proposed Solution

We are building the **Scheme Discovery and Application Planning Agent** — a bounded, verifiable AI Agent that separates AI perception/extraction from deterministic decision-making. Instead of letting an LLM guess eligibility from memory, the agent orchestrates live web/PDF reading, verbatim quote verification, minimal user questioning, and deterministic JavaScript rule evaluation — without ever collecting sensitive IDs or auto-submitting applications.

## 3. Agent Orchestration: How the AI Agent Works

Unlike a traditional website or an unconstrained chatbot, the system runs a 7-step guarded agent loop for every user request:

```text
[1. Intent / Trigger]
   User picks a scheme OR speaks in EN/HI via "AI Voice Chat"
         │
         ▼
[2. Perception — Live Official Portal Fetch (<= 10s)]
   Agent fetches live .gov.in HTML/PDF (fetch + cheerio / pdf-parse)
   Gate check: Fails if timeout >10s OR missing scheme name / eligibility section
         │
    ┌────┴────────────────────────────────────────┐
    │ (Fetch OK)                                  │ (Fetch / Gate Failed)
    ▼                                             ▼
[3. AI Reasoning & Extraction]             [Safe Fallback Path]
   Gemini (@google/genai) extracts rules     Uses saved MongoDB record & warns:
   + exact verbatim quotes from page text    "Live check failed. Based on <date|Unverified>"
   (Page text treated strictly as data)
         │
         ▼
[4. Grounding & Rule-Diff Guardrail]
   • Code verifies every quote exists verbatim on the fetched page
   • Ungrounded rules rejected -> marked "Could not check"
   • Live rules compared with MongoDB record -> shows both if changed (never guesses)
         │
         ▼
[5. Targeted Information Gathering]
   Agent asks ONLY missing questions needed by this scheme's rules
   (Never asks twice; strictly blocks Aadhaar, PAN, or bank numbers)
         │
         ▼
[6. Deterministic Decision Engine (No AI)]
   Plain JavaScript evaluates user answers against rules:
   -> Eligible / Not eligible / Need more information
         │
         ▼
[7. Planning & Human-in-the-Loop Handoff]
   Generates cited personalised checklist + dates + official source link
   User reviews & approves checklist -> unlocks Official Portal button (never auto-submits)
```

## 4. Implemented Features

- **Bilingual UI (English & Hindi):** Powered by `i18next` / `react-i18next` (`frontend/src/i18n/en.json`, `hi.json`) with light/dark mode support.
- **Category-based Scheme Discovery:** Curated schemes across **Farmers**, **Students**, and **Women** (`backend/seeds/`).
- **Live Portal Fetching & Extraction:** Fetches official `.gov.in` HTML/PDF pages (`cheerio`, `pdf-parse`) and extracts structured rules with verbatim quotes via Gemini (`@google/genai`).
- **Grounding & Rule Comparison Guardrail:** Verifies extracted quotes exist verbatim on the source page and compares live rules against the saved MongoDB record.
- **Deterministic Eligibility Evaluator:** Pure JavaScript rule evaluation (`backend/src/engine/`) with targeted follow-up questioning and PII blocking (no Aadhaar, PAN, or bank numbers).
- **Voice Assistant ("AI Voice Chat"):** Accepts English/Hindi text or audio input via `/api/voice-assistant` and reads live official pages (with snapshot/catalog fallback).
- **Personalised Checklist & Safe Handoff:** Produces a cited checklist with official source links for human review before opening the official portal.
- **Automated Unit Tests:** Vitest test suite covering profiles, rule comparison, seed data validation, live fetching, AI extraction, and voice assistant logic.

## 5. Project Structure

```text
winterhackathon/
├── backend/
│   ├── scripts/        # Seed and manual verification scripts
│   ├── seeds/          # Seed JSON datasets (farmers, students, women)
│   ├── src/
│   │   ├── config/     # MongoDB connection
│   │   ├── engine/     # Deterministic evaluator, question bank, comparator, checklist builder
│   │   ├── models/     # Mongoose Scheme model
│   │   ├── routes/     # Express API routes (schemes, voice)
│   │   ├── services/   # Live fetcher, AI extractor, scheme check, voice assistant
│   │   ├── validation/ # Zod schemas and PII field guards
│   │   └── server.js   # Express entry point
│   └── tests/          # Vitest unit tests
├── frontend/
│   ├── scripts/        # Single-file HTML merge & offline bridge utilities
│   ├── src/
│   │   ├── api/        # Backend API client
│   │   ├── components/ # React UI components
│   │   ├── i18n/       # English and Hindi translations
│   │   ├── styles/     # Application styles
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── vercel.json
│   └── vite.config.js
└── README.md
```

## 6. Setup & Run Instructions

### Prerequisites
- Node.js 18+
- MongoDB Atlas (or local MongoDB instance)
- Gemini API key (optional for running unit tests; required for live AI extraction and audio/voice features)

### Backend Setup

```bash
cd backend
npm install
cp .env.example .env   # Fill in MONGODB_URI and GEMINI_API_KEY (default PORT=5001)
npm run seed           # Seed scheme records into MongoDB (records start unverified)
npm run dev            # Starts API at http://localhost:5001
```

To run backend unit tests:

```bash
cd backend
npm test
```

To manually mark a reviewed scheme as verified in MongoDB:

```bash
cd backend
npm run mark-verified -- <scheme-slug>
```

### Frontend Setup

```bash
cd frontend
npm install
npm run dev            # Starts Vite dev server at http://localhost:5173 (proxies /api -> :5001)
```

For production builds:

```bash
cd frontend
npm run build
```

Set `VITE_API_BASE_URL` in `frontend/.env` when deploying the frontend separately from the backend.

## 7. Seed Data & Verification Note

- Seed datasets in `backend/seeds/` (`farmers.json`, `students.json`, `women.json`) store baseline scheme metadata, rules, quotes, and official portal URLs referencing public government sources (e.g., `gov.in` / `pib.gov.in`).
- `npm run seed` intentionally enforces `verified: false` and `lastVerified: null` until a record is manually reviewed (`npm run mark-verified -- <slug>`).
- When a live portal fetch fails or times out, the app falls back to the stored MongoDB record and clearly flags the result as unverified or based on the last verified date.

## 8. AI & External Contributions Disclosure

- **Runtime AI API:** Uses Google Gemini via `@google/genai` solely for structured rule/quote extraction from fetched portal text and for voice assistant query understanding. Final eligibility decisions are made deterministically in JavaScript.
- **Development AI Assistance:** `TODO: List the AI coding tools used during development (e.g., ChatGPT, Gemini, Copilot, Antigravity) and briefly describe how they assisted.`
- **Open-Source Packages:** Express, Mongoose, Zod, Cheerio, `pdf-parse`, `@google/genai`, Vitest, React, Vite, `i18next`, `react-i18next`.

## 9. Known Limitations

- Some `.gov.in` portals block automated server requests, require JavaScript rendering, or time out beyond the 10-second live-check limit, triggering the saved-record fallback warning.
- Live AI rule extraction depends on `GEMINI_API_KEY` availability and quota.
- Seeded scheme records start unverified until checked against live official sources; eligibility rules and deadlines can change and should always be confirmed on the official portal.
- The application never collects sensitive IDs (Aadhaar, PAN, bank account numbers) and never auto-submits applications—users must complete submission directly on the official portal.
