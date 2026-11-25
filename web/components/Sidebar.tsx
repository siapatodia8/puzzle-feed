"use client";

import { ChartColumn, House, LayoutGrid, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type MouseEvent, useCallback, useEffect, useRef, useState } from "react";

import LivesHearts from "@/components/LivesHearts";
import TodayProgress from "@/components/TodayProgress";
import { flushLeave } from "@/lib/activeCard";
import { games } from "@/lib/api";
import { reloadLives, useLives } from "@/lib/lives";
import { summarizeProgress, type ProgressSummary } from "@/lib/progress";
import { PROGRESS_CHANGED } from "@/lib/progressEvents";

const TABS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "For you", icon: House },
  { href: "/games", label: "Games", icon: LayoutGrid },
  { href: "/stats", label: "Stats", icon: ChartColumn },
];

/** A click that opens a new tab or window, or that something else already handled, doesn't leave the feed. */
function leavesPage(e: MouseEvent): boolean {
  return !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

const NO_PROGRESS: ProgressSummary = { counted: 0, keptToday: 0, solvedToday: 0, longestStreak: 0 };
const NEW_DAY_MS = 1000;

/** Milliseconds until the next local midnight (plus a beat, so the server's date has turned too). */
function untilMidnight(): number {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return midnight.getTime() - now.getTime() + NEW_DAY_MS;
}

/** Run `reload` on mount, on `event` (if any), when the page is shown again and when the local day turns over. */
function useRefresh(reload: () => void, event?: string) {
  useEffect(() => {
    reload();
    if (event) window.addEventListener(event, reload);
    // A laptop asleep over midnight misses the timer: reload when the page is shown again.
    const onVisible = () => {
      if (document.visibilityState === "visible") reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    let timer: ReturnType<typeof setTimeout>;
    const nextDay = () => {
      reload();
      timer = setTimeout(nextDay, untilMidnight());
    };
    timer = setTimeout(nextDay, untilMidnight());
    return () => {
      if (event) window.removeEventListener(event, reload);
      document.removeEventListener("visibilitychange", onVisible);
      clearTimeout(timer);
    };
  }, [reload, event]);
}

/** Today's progress from the games list: reloaded after a solve (PROGRESS_CHANGED) too. */
function useTodayProgress(): ProgressSummary {
  const [progress, setProgress] = useState(NO_PROGRESS);
  const reload = useCallback(() => {
    games()
      .then((list) => setProgress(summarizeProgress(list)))
      .catch(() => {}); // keep what is shown
  }, []);
  useRefresh(reload, PROGRESS_CHANGED);
  return progress;
}

/** The feed pages: For you, and a game's one-game feed. */
const inFeed = (pathname: string) => pathname === "/" || pathname.startsWith("/games/");

export default function Sidebar() {
  const pathname = usePathname();
  const progress = useTodayProgress();
  // The hearts also follow each move's lives_left (setLivesLeft), so no event is needed here.
  useRefresh(reloadLives);
  const lives = useLives();

  // Any route other than the feed means the feed was left (back/forward included): end its pending cards.
  // Next swaps the page before this runs; the cards stay registered for exactly this (lib/activeCard.ts).
  // Going between two feed pages ("/" and /games/x, back/forward included) leaves a feed too.
  const lastPath = useRef<string | null>(null);
  useEffect(() => {
    const changed = lastPath.current !== null && lastPath.current !== pathname;
    lastPath.current = pathname;
    if (changed || !inFeed(pathname)) flushLeave();
  }, [pathname]);

  return (
    <aside className="flex h-screen w-60 shrink-0 flex-col justify-between px-5 pb-14 pt-7">
      <div className="flex flex-col gap-8">
        <p className="px-3 text-xl font-extrabold tracking-tighter">Nybblets</p>
        <nav aria-label="Main" className="flex flex-col gap-1">
          {TABS.map(({ href, label, icon: Icon }) => {
            const current = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={current ? "page" : undefined}
                onClick={(e) => {
                  // Leaving the feed ends the card on screen and any pending ones.
                  if (inFeed(pathname) && href !== pathname && leavesPage(e)) flushLeave();
                }}
                className={`flex items-center gap-2.5 rounded-full px-3 py-2 text-[15px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  current ? "bg-ink font-semibold text-page" : "font-medium text-muted hover:text-ink"
                }`}
              >
                <Icon size={17} strokeWidth={2.25} aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
      <div className="flex flex-col gap-7">
        {lives && <LivesHearts left={lives.left} max={lives.max} />}
        <TodayProgress {...progress} />
      </div>
    </aside>
  );
}
