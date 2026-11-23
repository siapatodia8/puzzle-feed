"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import CardFrame from "@/components/CardFrame";
import { MessageCard, PillButton } from "@/components/ui";
import { nextCards } from "@/lib/api";
import { cardsToFetch } from "@/lib/feedLogic";
import type { Card, CardView } from "@/lib/types";

const FIRST_LOAD = 3;
const ACTIVE_AT = 0.6;

const toView = (card: Card): CardView => ({ ...card, shown_at: null, started: false });

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

/**
 * The For you feed: a scroll-snapped column of cards, one per screen. An IntersectionObserver picks the
 * active card; each CardFrame ends its own card when it stops being active.
 */
export default function Feed() {
  const [views, setViews] = useState<CardView[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [moreFailed, setMoreFailed] = useState(false);
  const [active, setActive] = useState(0);
  const fetching = useRef(false);
  const list = useRef<HTMLDivElement>(null);

  // State changes happen in the promise callbacks, after the request returns.
  const load = useCallback((count: number) => {
    if (fetching.current) return;
    fetching.current = true;
    nextCards(count)
      .then((cards) => {
        setViews((prev) => {
          const known = new Set(prev.map((v) => v.card_id));
          return [...prev, ...cards.filter((c) => !known.has(c.card_id)).map(toView)];
        });
        setStatus("ready");
        setMoreFailed(false);
      })
      .catch(() => {
        setStatus((s) => (s === "ready" ? s : "error"));
        setMoreFailed(true);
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
    if (status !== "ready" || moreFailed) return;
    const n = cardsToFetch(active, views.length);
    if (n > 0) load(n);
  }, [status, active, views.length, moreFailed, load]);

  const retry = () => {
    if (status === "error") setStatus("loading");
    else load(cardsToFetch(active, views.length) || 1);
  };

  // The card that is at least 60% on screen is the active one; it is "shown" from then on.
  useEffect(() => {
    const root = list.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < ACTIVE_AT) continue;
          const index = Number((entry.target as HTMLElement).dataset.cardIndex);
          setActive(index);
          setViews((vs) =>
            vs[index] && vs[index].shown_at === null
              ? vs.map((v, i) => (i === index ? { ...v, shown_at: Date.now() } : v))
              : vs,
          );
        }
      },
      { root, threshold: ACTIVE_AT },
    );
    root.querySelectorAll("[data-card-index]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [views.length]);

  const goTo = useCallback(
    (index: number) => {
      if (index < 0 || index >= views.length) return;
      list.current
        ?.querySelector(`[data-card-index="${index}"]`)
        ?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    },
    [views.length],
  );

  // Arrow keys move one card. Games handle their own keys first (capture phase) and mark them handled.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      goTo(active + (e.key === "ArrowDown" ? 1 : -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, goTo]);

  const markStarted = useCallback((cardId: number) => {
    setViews((vs) => vs.map((v) => (v.card_id === cardId && !v.started ? { ...v, started: true } : v)));
  }, []);

  const markEnded = useCallback((cardId: number) => {
    setViews((vs) => vs.map((v) => (v.card_id === cardId && !v.ended ? { ...v, ended: true } : v)));
  }, []);

  if (views.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        {status === "error" ? (
          <MessageCard title="Couldn't reach the puzzle server">
            <PillButton onClick={retry}>Try again</PillButton>
          </MessageCard>
        ) : (
          <MessageCard title="Loading puzzles…" />
        )}
      </div>
    );
  }

  return (
    <div className="relative h-full">
      <div ref={list} className="h-full snap-y snap-mandatory overflow-y-auto">
        {views.map((view, i) => (
          <section
            key={view.card_id}
            data-card-index={i}
            aria-current={i === active || undefined}
            className="flex h-full snap-start snap-always items-center justify-center py-8"
          >
            <CardFrame view={view} active={i === active} onStart={markStarted} onEnded={markEnded} />
          </section>
        ))}
        {moreFailed && (
          <section className="flex h-full snap-start snap-always items-center justify-center">
            <MessageCard title="Couldn't reach the puzzle server">
              <PillButton onClick={retry}>Try again</PillButton>
            </MessageCard>
          </section>
        )}
      </div>
      <nav aria-label="Cards" className="absolute top-1/2 right-8 flex -translate-y-1/2 flex-col gap-3">
        <button
          type="button"
          aria-label="Previous card"
          disabled={active === 0}
          onClick={() => goTo(active - 1)}
          className="press flex size-9 items-center justify-center rounded-full disabled:opacity-40"
        >
          <ChevronUp size={18} strokeWidth={2.5} aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Next card"
          disabled={active >= views.length - 1}
          onClick={() => goTo(active + 1)}
          className="press flex size-9 items-center justify-center rounded-full disabled:opacity-40"
        >
          <ChevronDown size={18} strokeWidth={2.5} aria-hidden />
        </button>
      </nav>
    </div>
  );
}
