import { MoviesTvSuggestions } from "@/components/movies-tv-suggestions";
import { communityPageMetadata } from "@/lib/page-metadata";

export const metadata = communityPageMetadata({
  title: "Movies & TV Shows",
  description:
    "Suggest a movie or TV show for 10K to react to. Vote and comment. Anyone can submit. You don't need a paid membership to join or participate — Patreon has a free option too.",
  path: "/reactions/movies-tv",
});

export default function MoviesTvPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <MoviesTvSuggestions showShareHint={false} />
    </div>
  );
}
