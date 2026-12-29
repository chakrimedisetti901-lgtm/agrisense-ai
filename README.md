# AgriSense AI — Full-Stack Crop Advisory Assistant

AgriSense AI is a responsive, low-bandwidth-friendly crop advisory web application built with **React 18 + TypeScript + Vite + Tailwind CSS + TanStack Query + Recharts** on the frontend, and **Node.js + Express + TypeScript + Zod + SQLite (`node:sqlite`)** on the backend.

## Features

- **Onboarding & Farm Profile Setup**: Instant Guest Demo mode or email/password registration with farm location, preferred UI language (`en`, `te`, `hi`, `ta`, `kn`, `mr`), farm size, unit (`acres` / `hectares`), primary soil type, and saved farm plots.
- **Smart Crop Advisory Generator**: Implements the complete plot, crop, symptom category, observation description, and advisory preference form with live geolocation, Open-Meteo geocoding search, crop autocomplete, and crop-age calculation.
- **Photo-Assisted Pest & Disease Check**: Drag-and-drop or mobile camera upload (JPEG/PNG/WebP, max 5 MB) with on-device compression, preview, removal, and strict server-side MIME + magic-byte signature validation.
- **Live Weather & Spray Window Widget**: Fetches 7-day forecasts from Open-Meteo (no API key needed) and computes an actionable **Best Spraying Window** rating (`Optimal`, `Caution`, `Avoid`) from wind speed, humidity, heat, and rainfall probability.
- **Structured Advisory Report & PDF Export**: Scannable accordion sections (Executive Summary, Likely Causes, Immediate Actions, Treatment Options with Dosage & Safety Intervals, Soil Nutrient Focus chart, 14–30 Day Preventive Checklist, Escalation Triggers) with one-click print/export to PDF layout.
- **Contextual Follow-Up Chat Drawer**: Persistent chat thread grounded in the active advisory JSON and weather snapshot with quick-prompt chips for organic substitutes, smaller-tank dosage calculations, and pre-harvest waiting periods.
- **Deterministic Agronomic Fallback**: Works reliably out of the box even without external LLM keys or live internet access, displaying a clear inline fallback banner instead of failing or hanging.
- **Security & Guardrails**: Helmet headers, HMAC-signed HttpOnly session cookies, scrypt password hashing, server-side rate limiting on AI endpoints, banned-pesticide filtering, PPE & PHI reminders, and UUID upload names with automatic cleanup on delete.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Configure environment variables
cp .env.example .env
# Add GEMINI_API_KEY or OPENAI_API_KEY to enable live multimodal LLM generation.
# Without keys, AgriSense AI runs in deterministic agronomic fallback mode.

# 3. Start API (port 3001) + Vite dev server (port 5173)
npm run dev
```

## Verification Commands

```bash
npm run typecheck   # Strict TypeScript checks (client + server)
npm test            # Unit & API integration tests
npm run build       # Typecheck + Vite production build + server compilation
npm start           # Run compiled production server serving built frontend
```

## Database

- **Local self-contained**: Uses Node.js built-in `node:sqlite` (`DatabaseSync`) stored at `./server/data/agrisense.sqlite` with foreign keys enabled and Guest Demo seed data.
- **Supabase / PostgreSQL**: See [`supabase/schema.sql`](./supabase/schema.sql) for the equivalent PostgreSQL schema with Row Level Security (RLS) policies and the `leaf-images` Storage bucket.

## REST API Endpoints

- `GET /api/health`
- `GET /api/auth/me`, `POST /api/auth/guest`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`
- `PATCH /api/profile`
- `GET /api/plots`, `POST /api/plots`, `DELETE /api/plots/:id`
- `GET /api/weather?lat=<num>&lon=<num>&name=<opt>`
- `GET /api/geocode?q=<query>`
- `POST /api/advisories/generate`
- `GET /api/advisories?crop=&severity=&search=`
- `GET /api/advisories/:id`
- `POST /api/advisories/:id/chat`
- `DELETE /api/advisories/:id`
