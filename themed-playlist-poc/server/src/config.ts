import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const rootDir = path.resolve(fileURLToPath(import.meta.url), "../../..");
dotenv.config({ path: path.join(rootDir, ".env") });

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

function optional(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

export const config = {
  port: Number(process.env.PORT ?? 3001),
  webOrigin: optional("WEB_ORIGIN", "http://localhost:5173"),
  sessionSecret: optional("SESSION_SECRET", "dev-session-secret"),
  youtubeApiKey: optional("YOUTUBE_API_KEY"),
  googleClientId: optional("GOOGLE_CLIENT_ID"),
  googleClientSecret: optional("GOOGLE_CLIENT_SECRET"),
  openAiApiKey: optional("OPENAI_API_KEY"),
  openAiModel: optional("OPENAI_MODEL", "gpt-4o-mini"),
  redirectUri: `http://localhost:${Number(process.env.PORT ?? 3001)}/auth/callback`,
  hasYouTubeSearch: () => Boolean(process.env.YOUTUBE_API_KEY),
  hasOAuth: () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  hasOpenAi: () => Boolean(process.env.OPENAI_API_KEY),
  requireYouTubeSearch: () => required("YOUTUBE_API_KEY"),
  requireOAuth: () => {
    required("GOOGLE_CLIENT_ID");
    required("GOOGLE_CLIENT_SECRET");
    return {
      clientId: required("GOOGLE_CLIENT_ID"),
      clientSecret: required("GOOGLE_CLIENT_SECRET"),
    };
  },
};
