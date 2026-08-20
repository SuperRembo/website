import type { GenerateRequest, Track } from "./types.js";
import { config } from "./config.js";

const genrePools: Record<string, Track[]> = {
  synthwave: [
    { artist: "The Midnight", title: "Sunset", reason: "Core synthwave atmosphere" },
    { artist: "FM-84", title: "Running in the Night", reason: "Driving neon energy" },
    { artist: "Timecop1983", title: "Lovers", reason: "Melodic retro pulse" },
    { artist: "Gunship", title: "Tech Noir", reason: "Cinematic 80s tension" },
    { artist: "Dana Jean Phoenix", title: "Last Christmas", reason: "Pop-synth crossover" },
    { artist: "Le Matos", title: "No Tomorrow", reason: "Film-score synth" },
    { artist: "Perturbator", title: "Future Club", reason: "Dark club edge" },
    { artist: "HOME", title: "Resonance", reason: "Iconic nostalgic hook" },
  ],
  jazz: [
    { artist: "Miles Davis", title: "So What", reason: "Cool jazz foundation" },
    { artist: "John Coltrane", title: "Blue Train", reason: "Hard bop warmth" },
    { artist: "Bill Evans", title: "Waltz for Debby", reason: "Intimate piano trio" },
    { artist: "Chet Baker", title: "My Funny Valentine", reason: "Mellow trumpet vocal" },
    { artist: "Dave Brubeck", title: "Take Five", reason: "Odd-meter classic" },
    { artist: "Nina Simone", title: "Feeling Good", reason: "Soul-jazz lift" },
    { artist: "Herbie Hancock", title: "Cantaloupe Island", reason: "Groove-forward jazz" },
    { artist: "Stan Getz", title: "The Girl from Ipanema", reason: "Bossa nova ease" },
  ],
  coding: [
    { artist: "Tycho", title: "Awake", reason: "Focus-friendly electronic" },
    { artist: "Boards of Canada", title: "Dayvan Cowboy", reason: "Deep work haze" },
    { artist: "Bonobo", title: "Kerala", reason: "Steady rhythmic flow" },
    { artist: "Emancipator", title: "Soon It Will Be Cold Enough", reason: "Ambient momentum" },
    { artist: "Rival Consoles", title: "Recovery", reason: "Minimal propulsion" },
    { artist: "Kiasmos", title: "Looped", reason: "Repetitive calm drive" },
    { artist: "Nujabes", title: "Aruarian Dance", reason: "Laid-back concentration" },
    { artist: "Carbon Based Lifeforms", title: "Interloper", reason: "Long-session ambient" },
  ],
  rock: [
    { artist: "Foo Fighters", title: "Everlong", reason: "Anthemic energy" },
    { artist: "Queens of the Stone Age", title: "No One Knows", reason: "Stoner-rock groove" },
    { artist: "Radiohead", title: "Reckoner", reason: "Textured modern rock" },
    { artist: "The Strokes", title: "Reptilia", reason: "Indie rock punch" },
    { artist: "Arctic Monkeys", title: "Do I Wanna Know?", reason: "Slow-burn riff" },
    { artist: "Pixies", title: "Where Is My Mind?", reason: "Alt classic" },
    { artist: "Led Zeppelin", title: "Kashmir", reason: "Epic scale" },
    { artist: "Red Hot Chili Peppers", title: "Under the Bridge", reason: "Melodic contrast" },
  ],
};

function pickPool(theme: string, mood: string, era: string): Track[] {
  const text = `${theme} ${mood} ${era}`.toLowerCase();
  if (/synth|80s|retro|neon|drive|night/.test(text)) return genrePools.synthwave;
  if (/jazz|lounge|smoke|cocktail|blue/.test(text)) return genrePools.jazz;
  if (/code|focus|study|work|ambient|chill/.test(text)) return genrePools.coding;
  if (/rock|guitar|indie|punk|metal/.test(text)) return genrePools.rock;
  return genrePools.coding;
}

function templateGenerate(request: GenerateRequest): Track[] {
  const count = Math.min(Math.max(request.count ?? 10, 3), 25);
  const pool = pickPool(request.theme, request.mood ?? "", request.era ?? "");
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const selected = shuffled.slice(0, count);

  return selected.map((track) => ({
    ...track,
    reason: track.reason ?? `Fits "${request.theme}"`,
  }));
}

async function openAiGenerate(request: GenerateRequest): Promise<Track[]> {
  const count = Math.min(Math.max(request.count ?? 10, 3), 25);
  const prompt = [
    `Create a playlist of exactly ${count} real, well-known songs.`,
    `Theme: ${request.theme}`,
    request.mood ? `Mood: ${request.mood}` : "",
    request.era ? `Era: ${request.era}` : "",
    "Return ONLY valid JSON: an array of objects with keys artist, title, reason.",
    "Use songs that are likely findable on YouTube.",
  ]
    .filter(Boolean)
    .join("\n");

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.openAiApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.openAiModel,
      temperature: 0.8,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "You are a music curator. Respond with JSON: {\"tracks\": [{\"artist\",\"title\",\"reason\"}]}" },
        { role: "user", content: prompt },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`OpenAI request failed (${response.status}): ${body}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("OpenAI returned empty content");

  const parsed = JSON.parse(content) as { tracks?: Track[] } | Track[];
  const tracks = Array.isArray(parsed) ? parsed : parsed.tracks;
  if (!tracks?.length) throw new Error("OpenAI returned no tracks");

  return tracks.slice(0, count).map((track) => ({
    artist: track.artist.trim(),
    title: track.title.trim(),
    reason: track.reason?.trim(),
  }));
}

export async function generateTracks(request: GenerateRequest): Promise<{ tracks: Track[]; source: "openai" | "template" }> {
  if (config.hasOpenAi()) {
    try {
      const tracks = await openAiGenerate(request);
      return { tracks, source: "openai" };
    } catch (error) {
      console.warn("OpenAI generation failed, falling back to template:", error);
    }
  }

  return { tracks: templateGenerate(request), source: "template" };
}
