/** Canonical community dropdowns. Keep these lists exact and shared. */

export const MUSIC_GENRES = [
  "Hip-Hop",
  "Trap",
  "R&B",
  "Soul",
  "Pop",
  "Rock",
  "Alternative",
  "Indie",
  "Electronic/EDM",
  "Lo-Fi",
  "Jazz",
  "Drill",
  "Gospel",
  "Country",
  "Reggae/Dancehall",
  "Afrobeats",
  "Latin",
  "Metal",
  "Classical/Film Score",
  "Other",
] as const;

export const MOVIE_TV_GENRES = [
  "Action",
  "Adventure",
  "Animation",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Fantasy",
  "Horror",
  "Mystery",
  "Romance",
  "Sci-Fi",
  "Thriller",
  "Shonen",
  "Seinen",
  "Slice of Life",
  "Other",
] as const;

export const UNIVERSAL_CATEGORIES = [
  "Music / Music Video",
  "YouTube Video",
  "Movie / TV Show",
  "Anime",
  "Gaming",
  "Podcast / Interview / Clip",
  "Comedy / Meme / Viral",
  "Sports",
  "Tech / Creative / Editing",
  "Real Life / Advice / Relationship",
  "Pop Culture / News",
  "Other",
] as const;

export const MOVIE_TV_TYPES = ["Movie", "TV Show", "Anime", "Other"] as const;

export type MusicGenre = (typeof MUSIC_GENRES)[number];
export type MovieTvGenre = (typeof MOVIE_TV_GENRES)[number];
export type UniversalCategory = (typeof UNIVERSAL_CATEGORIES)[number];
export type MovieTvType = (typeof MOVIE_TV_TYPES)[number];

const MUSIC_GENRE_SET = new Set<string>(MUSIC_GENRES);
const MOVIE_TV_GENRE_SET = new Set<string>(MOVIE_TV_GENRES);
const UNIVERSAL_CATEGORY_SET = new Set<string>(UNIVERSAL_CATEGORIES);
const MOVIE_TV_TYPE_SET = new Set<string>(MOVIE_TV_TYPES);
const REACTION_GENRE_SET = new Set<string>([...MUSIC_GENRES, ...MOVIE_TV_GENRES]);

export function isMusicGenre(value: string): value is MusicGenre {
  return MUSIC_GENRE_SET.has(value);
}

export function isMovieTvGenre(value: string): value is MovieTvGenre {
  return MOVIE_TV_GENRE_SET.has(value);
}

export function isUniversalCategory(value: string): value is UniversalCategory {
  return UNIVERSAL_CATEGORY_SET.has(value);
}

export function isMovieTvType(value: string): value is MovieTvType {
  return MOVIE_TV_TYPE_SET.has(value);
}

export function isReactionGenre(value: string): boolean {
  return REACTION_GENRE_SET.has(value);
}

export function normalizeUniversalCategory(value: unknown, fallback: UniversalCategory = "Other"): UniversalCategory {
  const trimmed = String(value ?? "").trim();
  return isUniversalCategory(trimmed) ? trimmed : fallback;
}

export function genresForReactionCategory(category: string): readonly string[] | null {
  if (category === "Music / Music Video") return MUSIC_GENRES;
  if (category === "Movie / TV Show" || category === "Anime") return MOVIE_TV_GENRES;
  return null;
}

export function displayHandle(value: unknown): string {
  const trimmed = String(value ?? "").trim();
  return trimmed || "Anonymous";
}

export const PATREON_FIRST_DIBS_NOTE =
  "Anyone can submit. Tory still dips into free submissions sometimes. Patreon members get first dibs and help pick what hits the stream and the voting ballot.";
