export type Track = {
  artist: string;
  title: string;
  reason?: string;
};

export type GenerateRequest = {
  theme: string;
  mood?: string;
  era?: string;
  count?: number;
};

export type YouTubeMatch = {
  track: Track;
  videoId: string;
  videoTitle: string;
  channelTitle: string;
  score: number;
  url: string;
};

export type UnmatchedTrack = {
  track: Track;
  error: string;
};

export type MatchResponse = {
  matched: YouTubeMatch[];
  unmatched: UnmatchedTrack[];
};

export type CreatePlaylistRequest = {
  title: string;
  description?: string;
  videoIds: string[];
};

export type CreatePlaylistResponse = {
  playlistId: string;
  playlistUrl: string;
  addedCount: number;
};

declare module "express-session" {
  interface SessionData {
    oauthState?: string;
    googleTokens?: {
      accessToken: string;
      refreshToken?: string;
      expiresAt: number;
    };
  }
}
