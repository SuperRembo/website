# Themed Playlist POC

Proof-of-concept for a themed playlist app that:

1. **Generates** a track list from a theme (template fallback, optional OpenAI)
2. **Matches** each track to a YouTube video via the Data API
3. **Creates** a private playlist on your YouTube / YouTube Music account via OAuth

This validates the hard parts before building the full product UI.

## Why TypeScript (not .NET here)

The cloud environment has Node.js but not the .NET SDK. The API surface is small and maps cleanly to a future ASP.NET Core backend if you want one later.

## Prerequisites

1. A [Google Cloud project](https://console.cloud.google.com/) with **YouTube Data API v3** enabled
2. An **API key** (for search)
3. An **OAuth 2.0 Web client** (for playlist creation)
   - Authorized redirect URI: `http://localhost:3001/auth/callback`
4. Optional: **OpenAI API key** for LLM-curated playlists (otherwise uses built-in template pools)

## Setup

```bash
cd themed-playlist-poc
cp .env.example .env
# Edit .env with your keys

npm install
npm run dev
```

- API: http://localhost:3001
- UI: http://localhost:5173

## POC flow

1. Enter theme / mood / era → **Generate tracks**
2. **Match on YouTube** → preview matched videos and confidence scores
3. **Connect Google / YouTube** → OAuth consent
4. **Create private playlist** → opens in YouTube Music

## API endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/health` | Feature flags (what is configured) |
| POST | `/api/playlists/generate` | Themed track list |
| POST | `/api/playlists/match` | YouTube search + scoring |
| GET | `/api/auth/start` | Begin OAuth |
| GET | `/auth/callback` | OAuth redirect |
| GET | `/api/auth/status` | Session status |
| POST | `/api/playlists/create` | Create playlist (auth required) |

## Known POC limits

- Matching uses heuristics, not audio fingerprinting — wrong versions can slip through
- Playlists are created as **private** by default
- One track = one API search call (quota-aware production would batch/cache)
- Template generator only knows a few genre pools; LLM mode is much better

## Next steps (after POC)

- Regenerate / swap individual tracks
- Manual override when a match is wrong
- Better scoring (duration, "Topic" channels, exclude live/covers UI)
- Persist sessions and playlist drafts
- Azure hosting + proper secrets
- Port backend to .NET if you prefer that stack in production
