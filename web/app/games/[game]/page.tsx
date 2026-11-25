import type { Metadata } from "next";
import { notFound } from "next/navigation";

import GameFeed from "@/components/GameFeed";
import { GAME_THEME } from "@/lib/games";
import type { GameId } from "@/lib/types";

export async function generateMetadata({ params }: { params: Promise<{ game: string }> }): Promise<Metadata> {
  const { game } = await params;
  return { title: Object.hasOwn(GAME_THEME, game) ? GAME_THEME[game as GameId].name : "Games" };
}

export default async function GamePage({ params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  if (!Object.hasOwn(GAME_THEME, game)) notFound();
  return <GameFeed game={game as GameId} />;
}
