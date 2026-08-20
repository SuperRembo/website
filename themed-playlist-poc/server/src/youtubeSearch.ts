import type { Track, YouTubeMatch, UnmatchedTrack } from "./types.js";
import { config } from "./config.js";

type SearchItem = {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
  };
};

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function scoreResult(track: Track, item: SearchItem): number {
  const videoTitle = item.snippet?.title ?? "";
  const channelTitle = item.snippet?.channelTitle ?? "";
  const haystack = normalize(`${videoTitle} ${channelTitle}`);
  const artist = normalize(track.artist);
  const title = normalize(track.title);
  let score = 0;

  if (haystack.includes(title)) score += 40;
  if (haystack.includes(artist)) score += 35;

  const artistTokens = artist.split(" ").filter((t) => t.length > 2);
  const titleTokens = title.split(" ").filter((t) => t.length > 2);
  for (const token of artistTokens) if (haystack.includes(token)) score += 5;
  for (const token of titleTokens) if (haystack.includes(token)) score += 4;

  if (/official audio|official video|provided to youtube|topic/i.test(`${videoTitle} ${channelTitle}`)) score += 20;
  if (/live|cover|karaoke|reaction|tutorial|lesson|remix/i.test(videoTitle)) score -= 15;
  if (/vevo/i.test(channelTitle)) score += 8;

  return score;
}

async function searchYouTube(query: string): Promise<SearchItem[]> {
  const apiKey = config.requireYouTubeSearch();
  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("type", "video");
  url.searchParams.set("maxResults", "5");
  url.searchParams.set("q", query);
  url.searchParams.set("key", apiKey);

  const response = await fetch(url);
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`YouTube search failed (${response.status}): ${body}`);
  }

  const data = (await response.json()) as { items?: SearchItem[] };
  return data.items ?? [];
}

export async function matchTracks(tracks: Track[]): Promise<{ matched: YouTubeMatch[]; unmatched: UnmatchedTrack[] }> {
  const matched: YouTubeMatch[] = [];
  const unmatched: UnmatchedTrack[] = [];

  for (const track of tracks) {
    try {
      const query = `${track.artist} ${track.title} official audio`;
      const items = await searchYouTube(query);
      const ranked = items
        .filter((item) => item.id?.videoId)
        .map((item) => ({
          item,
          score: scoreResult(track, item),
        }))
        .sort((a, b) => b.score - a.score);

      const best = ranked[0];
      if (!best || best.score < 25) {
        unmatched.push({ track, error: "No confident YouTube match" });
        continue;
      }

      const videoId = best.item.id!.videoId!;
      matched.push({
        track,
        videoId,
        videoTitle: best.item.snippet?.title ?? "",
        channelTitle: best.item.snippet?.channelTitle ?? "",
        score: best.score,
        url: `https://www.youtube.com/watch?v=${videoId}`,
      });
    } catch (error) {
      unmatched.push({
        track,
        error: error instanceof Error ? error.message : "Unknown search error",
      });
    }
  }

  return { matched, unmatched };
}
