"use client";

import { ArrowLeft, Info } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import Feed from "@/components/Feed";
import HowToCard from "@/components/HowToCard";
import { gamePuzzle } from "@/lib/api";
import { GAME_INFO } from "@/lib/gameInfo";
import { CARD_SIZE, GAME_THEME } from "@/lib/games";
import type { Card, GameId } from "@/lib/types";

/**
 * The one-game feed behind a Games tab tile: the For you feed's behavior with every card a puzzle of `game`
 * at the player's level. The header holds the way back and one How to play button, which opens the game's
 * HowToCard as a panel beside the cards (the cards themselves have no i button).
 */
export default function GameFeed({ game }: { game: GameId }) {
  const theme = GAME_THEME[game];
  const info = GAME_INFO[game];
  const [howTo, setHowTo] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const used = useRef(false);

  const toggle = useCallback((open: boolean) => {
    used.current = true;
    setHowTo(open);
  }, []);

  // Focus follows the panel: into its close button on open, back to the header button on close.
  useEffect(() => {
    if (!used.current) return;
    (howTo ? closer : opener).current?.focus({ preventScroll: true });
  }, [howTo]);

  useEffect(() => {
    if (!howTo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      toggle(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [howTo, toggle]);

  // Cards are fetched one at a time: each /puzzle call serves (and records) a card.
  const load = useCallback(async (count: number) => {
    const cards: Card[] = [];
    for (let i = 0; i < count; i++) {
      try {
        cards.push(await gamePuzzle(game));
      } catch (e) {
        if (cards.length === 0) throw e; // keep the cards that did arrive
        break;
      }
    }
    return cards;
  }, [game]);

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center gap-6 px-10 pt-6">
        <Link
          href="/games"
          className="flex items-center gap-1.5 rounded-full text-sm font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <ArrowLeft size={16} strokeWidth={2.5} aria-hidden />
          All games
        </Link>
        <h1 className="text-xl font-extrabold tracking-tight">{theme.name}</h1>
        {info && (
          <button
            ref={opener}
            type="button"
            aria-expanded={howTo}
            onClick={() => toggle(!howTo)}
            className="press ml-auto inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold"
          >
            <Info size={16} strokeWidth={2.5} aria-hidden />
            How to play
          </button>
        )}
      </header>
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">
          <Feed load={load} showHowTo={false} paused={howTo} />
        </div>
        {howTo && info && (
          <div className="flex shrink-0 items-center pr-10">
            {/* Turned half way round so HowToCard's own back-face shows it the right way up. */}
            <div className={`${CARD_SIZE} relative rotate-y-180 transform-3d`}>
              <HowToCard info={info} pastel={theme.pastel} open onClose={() => toggle(false)} closeRef={closer} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
