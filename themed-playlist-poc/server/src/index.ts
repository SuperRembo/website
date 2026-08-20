import crypto from "node:crypto";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import session from "express-session";
import { config } from "./config.js";
import { generateTracks } from "./trackGenerator.js";
import type { CreatePlaylistRequest, GenerateRequest, Track } from "./types.js";
import { buildAuthUrl, createPlaylist, exchangeCodeForTokens } from "./youtubePlaylist.js";
import { matchTracks } from "./youtubeSearch.js";

const app = express();

app.use(
  cors({
    origin: config.webOrigin,
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());
app.use(
  session({
    name: "themed_playlist_sid",
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  }),
);

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    features: {
      youtubeSearch: config.hasYouTubeSearch(),
      oauth: config.hasOAuth(),
      openAi: config.hasOpenAi(),
    },
  });
});

app.get("/api/auth/status", (req, res) => {
  res.json({ connected: Boolean(req.session.googleTokens?.accessToken) });
});

app.get("/api/auth/start", (req, res) => {
  if (!config.hasOAuth()) {
    res.status(503).json({ error: "Google OAuth is not configured" });
    return;
  }

  const state = crypto.randomBytes(16).toString("hex");
  req.session.oauthState = state;
  req.session.save(() => {
    res.json({ url: buildAuthUrl(state) });
  });
});

app.get("/auth/callback", async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    res.redirect(`${config.webOrigin}?auth=error&message=${encodeURIComponent(String(error))}`);
    return;
  }

  if (!code || !state || state !== req.session.oauthState) {
    res.redirect(`${config.webOrigin}?auth=error&message=invalid_oauth_state`);
    return;
  }

  try {
    req.session.googleTokens = await exchangeCodeForTokens(String(code));
    req.session.oauthState = undefined;
    res.redirect(`${config.webOrigin}?auth=success`);
  } catch (err) {
    const message = err instanceof Error ? err.message : "oauth_failed";
    res.redirect(`${config.webOrigin}?auth=error&message=${encodeURIComponent(message)}`);
  }
});

app.post("/api/playlists/generate", async (req, res) => {
  const body = req.body as GenerateRequest;
  if (!body?.theme?.trim()) {
    res.status(400).json({ error: "theme is required" });
    return;
  }

  try {
    const result = await generateTracks({
      theme: body.theme.trim(),
      mood: body.mood?.trim(),
      era: body.era?.trim(),
      count: body.count,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "generation failed" });
  }
});

app.post("/api/playlists/match", async (req, res) => {
  if (!config.hasYouTubeSearch()) {
    res.status(503).json({ error: "YOUTUBE_API_KEY is not configured" });
    return;
  }

  const tracks = req.body?.tracks as Track[] | undefined;
  if (!tracks?.length) {
    res.status(400).json({ error: "tracks array is required" });
    return;
  }

  try {
    const result = await matchTracks(tracks);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "matching failed" });
  }
});

app.post("/api/playlists/create", async (req, res) => {
  if (!config.hasOAuth()) {
    res.status(503).json({ error: "Google OAuth is not configured" });
    return;
  }

  const tokens = req.session.googleTokens;
  if (!tokens) {
    res.status(401).json({ error: "Not connected to YouTube. Sign in first." });
    return;
  }

  const body = req.body as CreatePlaylistRequest;
  if (!body?.title?.trim() || !body.videoIds?.length) {
    res.status(400).json({ error: "title and videoIds are required" });
    return;
  }

  try {
    const created = await createPlaylist(
      tokens,
      body.title.trim(),
      body.description?.trim() ?? "Created with Themed Playlist POC",
      body.videoIds,
    );

    req.session.googleTokens = created.tokens;
    res.json({
      playlistId: created.playlistId,
      playlistUrl: created.playlistUrl,
      addedCount: created.addedCount,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "playlist creation failed" });
  }
});

app.listen(config.port, () => {
  console.log(`Themed Playlist POC API on http://localhost:${config.port}`);
});
