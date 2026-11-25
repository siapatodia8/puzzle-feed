"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import CardFrame from "@/components/CardFrame";
import { MessageCard, PillButton } from "@/components/ui";
import { flushLeave } from "@/lib/activeCard";
import { nextCards } from "@/lib/api";
import { cardsToFetch, LEAVE_DISTANCE, WHEEL_IDLE, wheelGesture } from "@/lib/feedLogic";
import type { Card, CardView } from "@/lib/types";

const FIRST_LOAD = 3;
const ACTIVE_AT = 0.6;
const LINE_PX = 16;

const toView = (card: Card): CardView => ({ ...card, started: false });

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

/**
 * The For you feed: a scroll-snapped column of cards, one per screen. An IntersectionObserver picks the
 * active card; each CardFrame ends its own card and passes a left one (once the feed is LEAVE_DISTANCE past it).
 * Arrow keys, the nav arrows and one wheel or trackpad gesture each move exactly one card, counted from
 * where the feed is heading (`target`), so quick repeats move one card each.
 */
type Props = {
  /** Where cards come from: `count` of them. Defaults to the For you feed's `nextCards`. */
  load?: (count: number) => Promise<Card[]>;
  /** Show each card's i button (How to play on its back). The one-game page turns it off. */
  showHowTo?: boolean;
  /** The page shows its own How to play panel: no card takes keys or counts play time, and the nav arrows are hidden. */
  paused?: boolean;
};

export default function Feed({ load: loader = nextCards, showHowTo = true, paused = false }: Props) {
  const [views, setViews] = useState<CardView[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  /** Shown under the last card when a top-up failed or brought nothing new; the top-up waits for Try again. */
  const [tail, setTail] = useState<"error" | "empty" | null>(null);
  const [active, setActive] = useState(0);
  const fetching = useRef(false);
  /** The card the feed is on or scrolling to. */
  const target = useRef(0);
  /** `target` for rendering (the arrow buttons); the ref is what quick repeats read. */
  const [targetIndex, setTargetIndex] = useState(0);
  const aim = useCallback((index: number) => {
    target.current = index;
    setTargetIndex(index);
  }, []);
  /** Set while a scroll we started is on its way to `target`; the observer's cards in between don't count. */
  const heading = useRef<number | null>(null);
  /** The last card the observer reported. */
  const observed = useRef(0);
  const known = useRef(new Set<number>());
  const list = useRef<HTMLDivElement>(null);
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  }, [loader]);

  // State changes happen in the promise callbacks, after the request returns.
  const load = useCallback((count: number) => {
    if (fetching.current) return;
    fetching.current = true;
    loaderRef.current(count)
      .then((cards) => {
        const fresh = cards.filter((c) => !known.current.has(c.card_id));
        fresh.forEach((c) => known.current.add(c.card_id));
        if (fresh.length > 0) setViews((prev) => [...prev, ...fresh.map(toView)]);
        setStatus("ready");
        setTail(fresh.length > 0 ? null : "empty");
      })
      .catch(() => {
        setStatus((s) => (s === "ready" ? s : "error"));
        setTail("error");
      })
      .finally(() => {
        fetching.current = false;
      });
  }, []);

  // First load, then keep enough cards ahead of the active one.
  useEffect(() => {
    if (status === "loading") {
      load(FIRST_LOAD);
      return;
    }
    if (status !== "ready" || tail) return;
    const n = cardsToFetch(active, views.length);
    if (n > 0) load(n);
  }, [status, active, views.length, tail, load]);

  const retry = () => {
    if (status === "error") setStatus("loading");
    setTail(null);
  };

  // The card that is at least 60% on screen is the active one.
  useEffect(() => {
    const root = list.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < ACTIVE_AT) continue;
          const index = Number((entry.target as HTMLElement).dataset.cardIndex);
          observed.current = index;
          setActive(index);
          // Arrived where we were heading, or the user scrolled some other way: follow the observer.
          if (heading.current === null || heading.current === index) {
            heading.current = null;
            aim(index);
          }
        }
      },
      { root, threshold: ACTIVE_AT },
    );
    root.querySelectorAll("[data-card-index]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [views.length, aim]);

  /** Move one card from where the feed is heading. Arrow keys, arrow buttons and the wheel all use it. */
  const step = useCallback(
    (dir: number) => {
      const index = target.current + dir;
      if (index < 0 || index >= views.length) return;
      aim(index);
      heading.current = index === observed.current ? null : index;
      list.current
        ?.querySelector(`[data-card-index="${index}"]`)
        ?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    },
    [views.length, aim],
  );

  // A scroll that ends wherever it ends (smooth scroll interrupted, scrollbar drag) settles the target.
  const hasCards = views.length > 0;
  useEffect(() => {
    const root = list.current;
    if (!root) return;
    const onEnd = () => {
      heading.current = null;
      aim(observed.current);
    };
    root.addEventListener("scrollend", onEnd);
    return () => root.removeEventListener("scrollend", onEnd);
  }, [hasCards, aim]);

  // Arrow keys move one card. Games handle their own keys first (capture phase) and mark them handled.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      step(e.key === "ArrowDown" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, paused]);

  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  // One wheel or trackpad gesture moves one card (rules in wheelGesture, lib/feedLogic.ts).
  useEffect(() => {
    const root = list.current;
    if (!root) return;
    let state = WHEEL_IDLE;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // pinch-to-zoom
      const dy = e.deltaMode === 1 ? e.deltaY * LINE_PX : e.deltaY;
      if (Math.abs(e.deltaX) > Math.abs(dy)) return;
      e.preventDefault();
      const out = wheelGesture(state, dy, e.timeStamp);
      state = out.state;
      if (out.move !== 0) stepRef.current(out.move);
    };
    root.addEventListener("wheel", onWheel, { passive: false });
    return () => root.removeEventListener("wheel", onWheel);
  }, [hasCards]);

  // Focus left inside a card that is no longer active (a button clicked there, How to play's ×) moves to
  // the active card, so Space or Enter can't press an off-screen button.
  useEffect(() => {
    const root = list.current;
    const focused = document.activeElement;
    if (!root || !(focused instanceof HTMLElement) || !root.contains(focused)) return;
    const card = focused.closest<HTMLElement>("[data-card-index]");
    if (!card || Number(card.dataset.cardIndex) === active) return;
    root.querySelector<HTMLElement>(`[data-card-index="${active}"]`)?.focus({ preventScroll: true });
  }, [active]);

  // Closing or reloading the page passes the card on screen and any pending ones.
  useEffect(() => {
    const onHide = () => flushLeave();
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);

  const markStarted = useCallback((cardId: number) => {
    setViews((vs) => vs.map((v) => (v.card_id === cardId && !v.started ? { ...v, started: true } : v)));
  }, []);

  const markEnded = useCallback((cardId: number) => {
    setViews((vs) => vs.map((v) => (v.card_id === cardId && !v.ended ? { ...v, ended: true } : v)));
  }, []);

  const tailMessage =
    tail === "empty" ? "No more puzzles right now" : tail === "error" ? "Couldn't reach the puzzle server" : null;

  if (!hasCards) {
    return (
      <div className="flex h-full items-center justify-center">
        {status === "loading" || !tailMessage ? (
          <MessageCard title="Loading puzzles…" />
        ) : (
          <MessageCard title={tailMessage}>
            <PillButton onClick={retry}>Try again</PillButton>
          </MessageCard>
        )}
      </div>
    );
  }

  return (
    <div className="relative h-full">
      <div ref={list} data-feed-scroller className="h-full snap-y snap-mandatory overflow-y-auto">
        {views.map((view, i) => (
          <section
            key={view.card_id}
            data-card-index={i}
            aria-current={i === active || undefined}
            tabIndex={-1}
            className="flex h-full outline-none snap-start snap-always flex-col items-center justify-center gap-6 py-8"
          >
            <CardFrame
              view={view}
              active={i === active && !paused}
              showHowTo={showHowTo}
              far={Math.abs(i - active) >= LEAVE_DISTANCE}
              onStart={markStarted}
              onEnded={markEnded}
            />
            {tailMessage && i === views.length - 1 && (
              <div role="status" className="flex items-center gap-4 rounded-bubble border-[2.5px] border-ink bg-wg py-2 pr-2 pl-5 shadow-bubble">
                <p className="text-sm font-semibold">{tailMessage}</p>
                <PillButton onClick={retry}>Try again</PillButton>
              </div>
            )}
          </section>
        ))}
      </div>
      {/* Hidden while the page's How to play panel is open: the panel takes the room beside the cards. */}
      {!paused && (
      <nav aria-label="Cards" className="absolute top-1/2 right-8 flex -translate-y-1/2 flex-col gap-3">
        <button
          type="button"
          aria-label="Previous card"
          disabled={targetIndex === 0}
          onClick={() => step(-1)}
          className="press flex size-9 items-center justify-center rounded-full disabled:opacity-40"
        >
          <ChevronUp size={18} strokeWidth={2.5} aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Next card"
          disabled={targetIndex >= views.length - 1}
          onClick={() => step(1)}
          className="press flex size-9 items-center justify-center rounded-full disabled:opacity-40"
        >
          <ChevronDown size={18} strokeWidth={2.5} aria-hidden />
        </button>
      </nav>
      )}
    </div>
  );
}
