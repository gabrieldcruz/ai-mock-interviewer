# Environment Variables

## Safe for the Vite frontend

These values are public in the browser bundle and may live in the project root `.env`.

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_API_BASE_URL=http://localhost:8000
```

## Server-side only

These values must be stored as Supabase Edge Function secrets. Do not add them to Vite env files, do not prefix them with `VITE_`, and do not commit them to GitHub.

```env
RAPIDAPI_KEY=your_rapidapi_key
RAPIDAPI_HOST=jsearch.p.rapidapi.com
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
```

Set them with:

```bash
supabase secrets set RAPIDAPI_KEY=your_rapidapi_key
supabase secrets set RAPIDAPI_HOST=jsearch.p.rapidapi.com
```

For the local FastAPI backend used by resume parsing and interview generation, you can also export:

```bash
export GEMINI_API_KEY=your_gemini_api_key
export GEMINI_MODEL=gemini-2.5-flash
```
