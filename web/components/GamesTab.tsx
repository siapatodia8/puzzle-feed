"use client";

import GameTile from "@/components/GameTile";
import { MessageCard, PillButton } from "@/components/ui";
import { games as fetchGames } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";

/** The Games tab: a tile per game with its streak, level and a Play / Try it link. */
export default function GamesTab() {
  const { data: games, failed, retry } = useLoad(fetchGames);

  return (
    <div className="h-full overflow-y-auto px-10 py-12">
      <h1 className="mb-8 text-3xl font-extrabold tracking-tight">Games</h1>
      {games ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-6 pb-8">
          {games.map((g) => (
            <GameTile key={g.game} game={g} />
          ))}
        </div>
      ) : failed ? (
        <MessageCard title="Couldn't reach the puzzle server">
          <PillButton onClick={retry}>Try again</PillButton>
        </MessageCard>
      ) : (
        <MessageCard title="Loading games…" />
      )}
    </div>
  );
}
