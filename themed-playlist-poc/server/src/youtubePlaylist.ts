import { config } from "./config.js";

const authBase = "https://accounts.google.com/o/oauth2/v2/auth";
const tokenUrl = "https://oauth2.googleapis.com/token";
const scopes = ["https://www.googleapis.com/auth/youtube.force-ssl"];

export type GoogleTokens = {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
};

export function buildAuthUrl(state: string): string {
  const { clientId } = config.requireOAuth();
  const url = new URL(authBase);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scopes.join(" "));
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", state);
  return url.toString();
}

export async function exchangeCodeForTokens(code: string): Promise<GoogleTokens> {
  const { clientId, clientSecret } = config.requireOAuth();
  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Token exchange failed (${response.status}): ${body}`);
  }

  const data = (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000 - 60_000,
  };
}

export async function refreshAccessToken(refreshToken: string): Promise<GoogleTokens> {
  const { clientId, clientSecret } = config.requireOAuth();
  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Token refresh failed (${response.status}): ${body}`);
  }

  const data = (await response.json()) as {
    access_token: string;
    expires_in: number;
  };

  return {
    accessToken: data.access_token,
    refreshToken,
    expiresAt: Date.now() + data.expires_in * 1000 - 60_000,
  };
}

export async function ensureFreshTokens(tokens: GoogleTokens): Promise<GoogleTokens> {
  if (Date.now() < tokens.expiresAt) return tokens;
  if (!tokens.refreshToken) throw new Error("Google session expired; sign in again");
  return refreshAccessToken(tokens.refreshToken);
}

async function youtubePost(accessToken: string, path: string, body: unknown): Promise<unknown> {
  const response = await fetch(`https://www.googleapis.com/youtube/v3/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`YouTube API ${path} failed (${response.status}): ${text}`);
  }

  return response.json();
}

export async function createPlaylist(
  tokens: GoogleTokens,
  title: string,
  description: string,
  videoIds: string[],
): Promise<{ playlistId: string; playlistUrl: string; addedCount: number; tokens: GoogleTokens }> {
  const fresh = await ensureFreshTokens(tokens);
  const created = (await youtubePost(fresh.accessToken, "playlists?part=snippet,status", {
    snippet: { title, description },
    status: { privacyStatus: "private" },
  })) as { id?: string };

  const playlistId = created.id;
  if (!playlistId) throw new Error("YouTube did not return a playlist id");

  let addedCount = 0;
  for (const videoId of videoIds) {
    await youtubePost(fresh.accessToken, "playlistItems?part=snippet", {
      snippet: {
        playlistId,
        resourceId: { kind: "youtube#video", videoId },
      },
    });
    addedCount += 1;
  }

  return {
    playlistId,
    playlistUrl: `https://music.youtube.com/playlist?list=${playlistId}`,
    addedCount,
    tokens: fresh,
  };
}
