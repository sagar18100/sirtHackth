# Scheme Discovery and Application Planning Agent

> **Problem Statement:** `Open Innovation – Scheme Discovery and Application Planning Agent` *(replace with exact Problem Statement ID & Title if submitted under one of the 55 listed statements)*  
> **Event:** HyperLearningTech Winter Hackathon '26 (26–27 December 2026)  
> **Live App (Custom Domain):** https://www.shivamai.site  
> **Vercel Mirror:** https://sirt-hackth.vercel.app  
> **Backend API Health (Render):** https://sirthackth.onrender.com/api/health

---

## 1. Problem Statement

Citizens frequently miss out on government welfare benefits or waste hours on incorrect portals because:

- Eligibility criteria, required documents, exceptions, and deadlines are scattered across multiple government websites and PDFs.
- Generic AI chatbots often hallucinate rules or give outdated eligibility advice.
- Language barriers and complex forms make it difficult for everyday users to understand what applies to them.

## 2. Proposed Solution

We built the **Scheme Discovery and Application Planning Agent** — a bounded, citation-backed AI Agent that combines **Gemini 3.5 tool-calling orchestration** with **verified official rule evaluation** and **privacy-first guardrails**. Instead of letting an LLM guess eligibility from memory, the agent fetches official `.gov.in` / `.nic.in` sources, verifies supporting quotes verbatim, asks adaptive free-text questions one at a time, checks official exceptions before ruling anyone out, and produces a printable/downloadable checklist that requires human approval — **without collecting Aadhaar, PAN, or bank numbers, and without ever auto-submitting applications**.

## 3. Agent Orchestration: How the AI Agent Works

```text
[1. Entry / Trigger]
   Sign In / Sign Up / Continue as Guest
   User discovers schemes via AI Agent prompt, 4 category grids, OR EN/HI "AI Voice Chat"
         │
         ▼
[2. Perception — Live Official Source Fetch (<= 10s)]
   Fetches live .gov.in / .nic.in HTML or PDF (fetch + cheerio / pdf-parse)
   Gate check: falls back cleanly with timestamp warning if unreadable or timed out
         │
         ▼
[3. Gemini 3.5 Tool-Calling Orchestrator (max 6 bounded steps)]
   Safe read-only tools with live Agent Tool Trace shown in UI:
     • search_matching_schemes       • get_scheme_corpus
     • evaluate_eligibility_rules    • suggest_alternative_schemes
     • build_personalized_checklist
         │
         ▼
[4. Adaptive Free-Text Interview & Exception Guardrail]
   • Extracts structured facts from typed answers (handles "I don't know" safely)
   • Never repeats already-given facts; checks official exceptions (e.g., SC/ST relaxation, twins/triplets)
   • Stops early when definitively Not Eligible and recommends alternative schemes
   • Hides verdict & rule thresholds until the interview completes (unbiased intake)
         │
         ▼
[5. Three Grounded Outcomes + Verbatim Citations]
   Eligible  |  Not Eligible (failed rule)  |  Cannot Determine (exact missing info)
   Every rule displays clickable Official URL, exact quote, and last-checked date
         │
         ▼
[6. Optional Privacy-First OCR Pre-Check & Human-Approved Checklist]
   • Optional in-memory OCR (JPG/PNG/WEBP/PDF <= 4 MB, blocks Aadhaar/PAN/bank docs)
   • Real-time field matching: Document vs. Your Answer vs. Official Rule
   • Completion progress bar, status badges, Download .txt & Print / Save as PDF
   • Locked portal button until user explicitly checks Approve & Finalize (never auto-submits)
```

## 4. Implemented Features

- **Entry Gate, Auth & Guest Mode:**
  - First-visit choice between **Sign In**, **Sign Up**, and **Continue as Guest**.
  - **Guest Mode:** Full scheme discovery, eligibility checks, and in-memory OCR work locally with no account required (hamburger menu stays hidden).
  - **Signed-In Accounts:** Top-left slide-out menu (`☰`) unlocks cloud-backed **Saved Checklists** and **Past Eval Reports** (stored in MongoDB Atlas), plus **Forgot Password / Reset Password** email flow (Gmail SMTP over TLS + Resend HTTPS support).
- **4 Active Categories — 16 Official Schemes:**
  - **Students (4):** NMMSS Scholarship, AICTE Pragati Scholarship, Saksham Scholarship, PM Vidyalaxmi
  - **Farmers (4):** PM-KISAN, PM-KMY, Agriculture Infrastructure Fund (AIF), PM-KUSUM
  - **Women (4):** PM Ujjwala Yojana (PMUY), Stand-Up India, Sukanya Samriddhi Yojana (SSY), PM Matru Vandana Yojana (PMMVY)
  - **Persons with Disabilities — PwD (4):** Niramaya Health Insurance, ADIP Scheme, Gharaunda Scheme, Samarth Scheme
- **Cross-Scheme AI Agent Discovery:** Describe your situation once in English or Hindi; Gemini calls bounded read-only tools and displays the live **Agent Tool Trace**.
- **Adaptive Eligibility Interview:** Free-text Q&A (plus quick chips & `"I don't know"` option), optional Quick Form toggle, exception checking, early stop on `Not Eligible`, and automatic alternative scheme suggestions.
- **Unbiased Intake:** Verdict, missing fields, decision reasons, and citations stay hidden until the interview finishes so users cannot tailor answers.
- **Optional Privacy-First Document OCR:** In-memory Gemini Vision pre-check (`<= 4 MB`, zero disk/DB storage) with sensitive ID blocking and **Real-Time Field Matching Feedback** (`Matched` / `Mismatch` / `Missing in Doc`).
- **AI Voice Chat (EN/HI):** Two-way hands-free voice assistant reading **live official pages** (with saved official snapshot and catalog fallback) and showing a source-mode badge.
- **Personalized Checklist & Exports:** Per-item status badges (`Verified (OCR)`, `Done`, `Pending`), completion progress bar, category tags, conditional document filtering, **Copy**, **Download `.txt`**, **Print / Save as PDF**, and mandatory **Approve & Finalize** gate.
- **Privacy-Safe Persistence:** `localStorage` caches non-PII eligibility facts and checklist progress across refreshes (strictly blocking Aadhaar, PAN, bank, phone, address, name, email).
- **5-Profile Judge Evaluation Report:** Built-in **Eval Report** page displaying deterministic + **live Gemini 3.5 tool-calling** runs across 5 fictional profiles.
- **Bilingual UI, Theme & Visual Polish:** Complete English / Hindi (`i18next`) localization, light/dark mode, myScheme.gov.in-inspired civic emerald theme, and 4 bespoke beneficiary cover photos (`Students`, `Farmers`, `Women`, `PwD`).
- **Abuse Protection:** Per-IP rate limiting on `/api/agent`, `/api/voice-assistant`, `/api/ocr`, `/api/auth`, `/api/schemes/:slug/check`, and `/api/schemes/:slug/adaptive-turn`.

## 5. Verified Quality Metrics

| Check | Result |
|---|---|
| Backend unit tests (`npm test`, Vitest) | **12/12 test files, 56/56 tests passed** |
| Deterministic 5-profile eval (`node scripts/runEvaluation.js`) | **5/5 passed** (3 Eligible, 1 Not Eligible early stop, 1 Cannot Determine) |
| Live Gemini 3.5 tool-calling eval (`node scripts/runEvaluation.js --live`) | **5/5 passed** (5/5 used live Gemini, 3 tools each, avg ~5.7s) |
| Live OCR synthetic PDF check (Valid / Over-limit / Aadhaar block) | **3/3 passed** (`Ready`, `Needs Attention`, `Blocked (Sensitive ID)`) |
| Official corpus snapshots (initial 12 schemes + secondary portals) | **12/12 primary URLs readable**, **37/37 rule quotes verbatim**; **27/57 doc citations** & **4/12 deadline citations** verbatim (gaps honestly marked `"Not found in official source"`) |
| Frontend production build (`npm run build`, Vite) | **Passed cleanly** (deployed live on Vercel) |

## 6. Project Structure

```text
winterhackathon/
├── backend/
│   ├── corpus/         # Official page snapshots & readability report
│   ├── eval/           # 5 fictional eval profiles, deterministic & live reports
│   ├── scripts/        # fetchCorpus, enrichCorpusCitations, seed, markVerified, runEvaluation
│   ├── seeds/          # students.json, farmers.json, women.json, pwd.json (16 schemes)
│   ├── src/
│   │   ├── config/     # MongoDB connection
│   │   ├── engine/     # Evaluator (exceptions + Cannot Determine), questionBank, ruleComparator, checklistBuilder, schemeMatcher
│   │   ├── middleware/ # Auth (scrypt + HMAC-SHA256) & per-IP rateLimiter
│   │   ├── models/     # Scheme, User, SavedChecklist, SavedEvalReport
│   │   ├── routes/     # schemes, voice, agent, ocr, evaluation, auth, userData
│   │   ├── services/   # liveFetcher, aiExtractor, schemeCheckService, adaptiveAgent, agentOrchestrator, voiceAssistant, documentOcr, mailer
│   │   ├── validation/ # Zod schemas & PII field guards
│   │   └── server.js   # Express entry point
│   └── tests/          # 12 Vitest test files (56 tests)
├── frontend/
│   ├── public/images/  # Beneficiary photos (students, farmers, women, pwd)
│   ├── src/
│   │   ├── api/        # REST client with bearer-token support
│   │   ├── components/ # CategoryGrid, SchemeList, SchemeChecker, AgentDiscoveryBox, AgentToolTrace, DocumentOcrPanel, YourSiriPopup, EvaluationReport, AccountDrawer, AuthModal, TopBar, FooterInfoBox
│   │   ├── i18n/       # Complete English (en.json) & Hindi (hi.json) translations
│   │   ├── styles/     # Responsive light/dark & print CSS (app.css)
│   │   ├── utils/      # beneficiaryImages.js, userProfileStorage.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── vercel.json
│   └── vite.config.js
└── README.md
```

## 7. Local Setup & Run Instructions

### Prerequisites
- Node.js 18+
- MongoDB Atlas (or local MongoDB)
- Gemini API key (for live AI extraction, tool-calling, OCR, and voice)

### Backend Setup

```bash
cd backend
npm install
cp .env.example .env   # Fill MONGODB_URI, GEMINI_API_KEY, AUTH_JWT_SECRET, optional SMTP/RESEND keys
npm run seed           # Seed all 16 schemes across Students, Farmers, Women, PwD
npm start              # Runs API at http://localhost:5001
```

Useful scripts:
```bash
npm test                                 # Run all 12 test files (56 tests)
node scripts/fetchCorpus.js              # Re-fetch official URLs & update corpus report
node scripts/enrichCorpusCitations.js    # Match verbatim doc/deadline quotes
node scripts/runEvaluation.js            # Run deterministic 5-profile eval
node scripts/runEvaluation.js --live     # Run live Gemini 3.5 tool-calling eval
npm run mark-verified -- <scheme-slug>   # Mark manually reviewed scheme as verified
```

### Frontend Setup

```bash
cd frontend
npm install
npm run dev            # Runs Vite dev server at http://localhost:5173 (proxies /api -> :5001)
npm run build          # Production build to dist/
```

## 8. Deployment Summary (Vercel + Render)

- **Backend (Render Web Service):** Root `backend`, Build `npm install`, Start `npm start`, Health Check `/api/health`. Environment vars: `MONGODB_URI`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `AUTH_JWT_SECRET`, `CORS_ORIGIN=https://www.shivamai.site,https://shivamai.site,https://sirt-hackth.vercel.app`, `APP_URL=https://www.shivamai.site`, and email keys (`RESEND_API_KEY` + `EMAIL_FROM` recommended on Render Free tier, or `SMTP_*`).
- **Frontend (Vercel Vite Project):** Root `frontend`, Build `npm run build`, Output `dist`. Environment var: `VITE_API_BASE_URL=https://sirthackth.onrender.com`.

## 9. Seed Data, Simulated Data & Verification Notice

- Scheme seed files reference real `.gov.in` / `.nic.in` sources and start with `verified: false` and `lastVerified: null` until manually reviewed.
- All 5 evaluation profiles in `backend/eval/profiles.json` are **fictional test profiles** with zero real personal data and remain flagged `verifiedAgainstOfficial: false` for owner review.
- Any document or deadline detail not found verbatim in the fetched official snapshots is explicitly labeled **`"Not found in official source"`**.

## 10. AI & External Contributions Disclosure (Rule 10)

- **Runtime AI API:** Google Gemini (`@google/genai`, `gemini-3.5-flash-lite`) is used for structured rule/quote extraction, adaptive free-text intake, tool-calling orchestration, live-page voice Q&A, and optional in-memory OCR pre-checks. Final eligibility verdicts are evaluated strictly by rule-checking code (`evaluator.js`).
- **Development AI Assistance:** Built with assistance from AI coding tools (Antigravity / Gemini) for architecture upgrades, debugging, test authoring, corpus citation verification, UI polish, and bespoke royalty-free beneficiary photo generation.
- **Open-Source Packages:** Express, Mongoose, Zod, Cheerio, `pdf-parse`, `dotenv`, `cors`, `@google/genai`, Vitest, React 19, Vite, `i18next`, `react-i18next`.

## 11. Known Limitations

- Some `.gov.in` portals (e.g., `pmkisan.gov.in`, `pmkmy.gov.in`, `pmkusum.mnre.gov.in`) block automated requests or render via JavaScript; the app falls back transparently to saved records with a warning rather than guessing.
- Not all primary PIB press releases include full document lists or fixed deadlines; missing citations remain honestly labeled `"Not found in official source"`.
- Render Free tier sleeps after ~15 minutes of inactivity and may restrict outbound SMTP ports (`465`/`587`) — `RESEND_API_KEY` (HTTPS port `443`) is supported as a cloud-friendly email fallback.
- The OCR feature is strictly an optional AI-assisted pre-check (in-memory only); official document verification happens on the government portal.
- The app never collects Aadhaar, PAN, or bank account numbers and never submits applications automatically.
