const API = "http://localhost:3001";

type Track = {
  artist: string;
  title: string;
  reason?: string;
};

type YouTubeMatch = {
  track: Track;
  videoId: string;
  videoTitle: string;
  channelTitle: string;
  score: number;
  url: string;
};

type UnmatchedTrack = {
  track: Track;
  error: string;
};

let currentTracks: Track[] = [];
let currentMatches: YouTubeMatch[] = [];

const generateForm = document.querySelector<HTMLFormElement>("#generate-form")!;
const generationMeta = document.querySelector<HTMLParagraphElement>("#generation-meta")!;
const matchBtn = document.querySelector<HTMLButtonElement>("#match-btn")!;
const tracksEl = document.querySelector<HTMLDivElement>("#tracks")!;
const unmatchedEl = document.querySelector<HTMLDivElement>("#unmatched")!;
const authStatus = document.querySelector<HTMLParagraphElement>("#auth-status")!;
const authBtn = document.querySelector<HTMLButtonElement>("#auth-btn")!;
const playlistTitle = document.querySelector<HTMLInputElement>("#playlist-title")!;
const createBtn = document.querySelector<HTMLButtonElement>("#create-btn")!;
const resultEl = document.querySelector<HTMLParagraphElement>("#result")!;

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...init,
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data as T;
}

function renderTracks(tracks: Track[]) {
  tracksEl.innerHTML = `<div class="track-list">${tracks
    .map(
      (track) => `
      <div class="track">
        <strong>${escapeHtml(track.artist)} — ${escapeHtml(track.title)}</strong>
        <small>${escapeHtml(track.reason ?? "")}</small>
      </div>`,
    )
    .join("")}</div>`;
}

function renderMatches(matched: YouTubeMatch[], unmatched: UnmatchedTrack[]) {
  tracksEl.innerHTML = `<div class="track-list">${matched
    .map(
      (match) => `
      <div class="track">
        <strong>${escapeHtml(match.track.artist)} — ${escapeHtml(match.track.title)}</strong>
        <small>Matched: ${escapeHtml(match.videoTitle)} (${match.score}% confidence score)</small><br />
        <a href="${match.url}" target="_blank" rel="noreferrer">Preview on YouTube</a>
      </div>`,
    )
    .join("")}</div>`;

  unmatchedEl.innerHTML = unmatched.length
    ? `<p class="warn">${unmatched.length} track(s) could not be matched confidently.</p>`
    : `<p class="ok">All tracks matched.</p>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function refreshAuthStatus() {
  try {
    const status = await api<{ connected: boolean }>("/api/auth/status");
    authStatus.textContent = status.connected
      ? "Signed in to YouTube. You can create a playlist."
      : "Not signed in. Connect Google to create playlists on your account.";
    createBtn.disabled = !status.connected || currentMatches.length === 0;
  } catch {
    authStatus.textContent = "Could not reach API. Is the server running on port 3001?";
    createBtn.disabled = true;
  }
}

generateForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  generationMeta.textContent = "Generating…";
  resultEl.textContent = "";
  unmatchedEl.innerHTML = "";

  const theme = (document.querySelector<HTMLInputElement>("#theme")!).value.trim();
  const mood = (document.querySelector<HTMLInputElement>("#mood")!).value.trim();
  const era = (document.querySelector<HTMLInputElement>("#era")!).value.trim();
  const count = Number((document.querySelector<HTMLInputElement>("#count")!).value);

  try {
    const result = await api<{ tracks: Track[]; source: string }>("/api/playlists/generate", {
      method: "POST",
      body: JSON.stringify({ theme, mood, era, count }),
    });

    currentTracks = result.tracks;
    currentMatches = [];
    renderTracks(currentTracks);
    generationMeta.textContent = `Generated ${result.tracks.length} tracks (${result.source}).`;
    matchBtn.disabled = false;
    createBtn.disabled = true;
    if (!playlistTitle.value) playlistTitle.value = theme;
  } catch (error) {
    generationMeta.textContent = error instanceof Error ? error.message : "Generation failed";
  }
});

matchBtn.addEventListener("click", async () => {
  generationMeta.textContent = "Matching on YouTube…";
  try {
    const result = await api<{ matched: YouTubeMatch[]; unmatched: UnmatchedTrack[] }>(
      "/api/playlists/match",
      {
        method: "POST",
        body: JSON.stringify({ tracks: currentTracks }),
      },
    );

    currentMatches = result.matched;
    renderMatches(result.matched, result.unmatched);
    generationMeta.textContent = `Matched ${result.matched.length} of ${currentTracks.length} tracks.`;
    await refreshAuthStatus();
  } catch (error) {
    generationMeta.textContent = error instanceof Error ? error.message : "Matching failed";
  }
});

authBtn.addEventListener("click", async () => {
  try {
    const result = await api<{ url: string }>("/api/auth/start");
    window.location.href = result.url;
  } catch (error) {
    authStatus.textContent = error instanceof Error ? error.message : "Could not start OAuth";
  }
});

createBtn.addEventListener("click", async () => {
  resultEl.textContent = "Creating playlist…";
  try {
    const created = await api<{ playlistUrl: string; addedCount: number }>("/api/playlists/create", {
      method: "POST",
      body: JSON.stringify({
        title: playlistTitle.value.trim() || "Themed playlist",
        description: "Generated by Themed Playlist POC",
        videoIds: currentMatches.map((match) => match.videoId),
      }),
    });

    resultEl.innerHTML = `Created playlist with ${created.addedCount} tracks. <a href="${created.playlistUrl}" target="_blank" rel="noreferrer">Open in YouTube Music</a>`;
  } catch (error) {
    resultEl.textContent = error instanceof Error ? error.message : "Create failed";
  }
});

const params = new URLSearchParams(window.location.search);
if (params.get("auth") === "success") {
  history.replaceState({}, "", window.location.pathname);
  authStatus.textContent = "Signed in successfully.";
}
if (params.get("auth") === "error") {
  authStatus.textContent = `Sign-in failed: ${params.get("message") ?? "unknown error"}`;
  history.replaceState({}, "", window.location.pathname);
}

void refreshAuthStatus();
