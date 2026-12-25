import { MoviesTvSuggestions } from "@/components/movies-tv-suggestions";
import { communityPageMetadata } from "@/lib/page-metadata";

export const metadata = communityPageMetadata({
  title: "Movies, TV Shows & Anime",
  description:
    "Suggest a movie, TV show, or anime for 10K to react to. Vote and comment. Anyone can submit. You don't need a paid membership to join or participate — Patreon has a free option too.",
  path: "/reactions/movies-tv",
});

export default function MoviesTvPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <MoviesTvSuggestions showShareHint={false} />
    </div>
  );
}
