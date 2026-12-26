1. Problem Statement

Citizens frequently miss out on government benefits or waste hours on incorrect portals because:

Eligibility criteria, required documents, and deadlines are scattered across multiple government websites and PDFs.
Generic AI chatbots often hallucinate rules or give outdated eligibility advice.
Language barriers and complex forms make it difficult for everyday users to understand what applies to them.
2. Proposed Solution

We are building the Scheme Discovery and Application Planning Agent — a bounded, verifiable AI Agent that separates AI perception/extraction from deterministic decision-making. Instead of letting an LLM guess eligibility from memory, the agent orchestrates live web/PDF reading, verbatim quote verification, minimal user questioning, and deterministic JavaScript rule evaluation — without ever collecting sensitive IDs or auto-submitting applications.

3. Agent Orchestration: How the AI Agent Works

Unlike a traditional website or an unconstrained chatbot, the system runs a 7-step guarded agent loop for every user request:

text
[1. Intent / Trigger]
   User picks a scheme OR speaks in EN/HI via "Your Siri" Voice Agent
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