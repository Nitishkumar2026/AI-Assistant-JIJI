# Learn with Jiji Backend (VeidaLabs Assignment)

This repository contains a backend implementation for **Learn with Jiji - The AI Learning Companion**.

It implements one main API flow:
1. Accept a user query
2. Fetch relevant resources from Supabase
3. Return a structured response (answer + PPT/video links)

## Tech Stack

- Node.js + Express
- Supabase (Postgres DB + Auth + Storage)
- `@supabase/supabase-js`
- Zod (request validation)

## Project Structure

```bash
.
├── src/
│   ├── app.js              # Express app + /ask-jiji endpoint
│   ├── config.js           # Environment configuration
│   ├── server.js           # Server bootstrap
│   └── supabase.js         # Supabase client setup
├── supabase/
│   └── schema.sql          # DB schema + RLS + storage policies + seed data
├── .env.example
├── package.json
└── README.md
```

## Setup & Run

### 1) Install dependencies

```bash
npm install
```

### 2) Configure environment

Create `.env` from `.env.example`:

```env
PORT=3000
SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
AUTH_MODE=mock
```

Notes:
- `SUPABASE_SERVICE_ROLE_KEY` is optional but recommended for server-side trusted operations.
- `AUTH_MODE=mock` uses `x-user-id` header for assignment-friendly auth simulation.
- `AUTH_MODE=supabase` expects a real Supabase Bearer access token.

### 3) Apply schema in Supabase

Run `supabase/schema.sql` in your Supabase SQL editor.

Then upload one sample `.pptx` and one sample `.mp4` file in bucket `learning-resources` using paths:
- `rag/presentation-on-rag.pptx`
- `rag/what-is-rag.mp4`

### 4) Start server

```bash
npm run start
```

Health check:

```bash
curl http://localhost:3000/health
```

## API Endpoint

### `POST /ask-jiji`

Accepts user query and returns structured answer with resource links.

#### Request Headers

- For mock auth mode:
  - `x-user-id: <uuid>`
- For supabase auth mode:
  - `Authorization: Bearer <access_token>`

#### Request Body

```json
{
  "query": "Explain RAG"
}
```

#### Success Response (200)

```json
{
  "answer": "Here is a Jiji response for: \"Explain RAG\". I found 2 ppt and video resource(s) that can help you learn quickly.",
  "resources": [
    {
      "id": "resource-uuid",
      "title": "Presentation on RAG",
      "description": "PowerPoint deck introducing Retrieval-Augmented Generation and enterprise use-cases.",
      "type": "ppt",
      "url": "https://...",
      "tags": ["rag", "retrieval", "llm"]
    }
  ],
  "metadata": {
    "query": "Explain RAG",
    "resourceCount": 2
  }
}
```

#### Validation Error (400)

```json
{
  "error": "validation_error",
  "details": {
    "formErrors": [],
    "fieldErrors": {
      "query": ["query is required"]
    }
  }
}
```

#### Auth Error (401)

```json
{
  "error": "auth_error",
  "message": "Missing x-user-id header (mock auth mode). Provide a valid profile UUID from Supabase."
}
```

## How Auth & RLS Work

### Auth

- **Mock mode (`AUTH_MODE=mock`)**: API expects `x-user-id` UUID; this enables quick demo/testing without full frontend auth integration.
- **Supabase mode (`AUTH_MODE=supabase`)**: API verifies Bearer token via Supabase Auth.

### RLS

Defined in `supabase/schema.sql`:
- `profiles`: users can select/insert/update only their own row (`auth.uid() = id`)
- `queries`: users can read/insert/delete only their own query history (`auth.uid() = profile_id`)
- `resources`: authenticated users can read learning resources
- `storage.objects`: authenticated users can read objects in `learning-resources` bucket

## Security Notes

- No secrets are hardcoded; all credentials are environment-driven.
- Input validation on `/ask-jiji` is done with Zod.
- Request body size is capped (`100kb`) to reduce abuse risk.

## One Improvement with More Time

Implement semantic search using embeddings (`pgvector`) so resource retrieval is relevance-based, not plain text matching. This would significantly improve answer quality for varied query wording.
