"use client";

import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  EyeOff,
  Flag,
  Flame,
  Gauge,
  Heart,
  Info,
  List,
  Target,
} from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { GAME_RESULTS, GAME_SCREENS, type GameResult } from "@/components/games";
import HowToCard from "@/components/HowToCard";
import { Chip, PillButton, RoundButton } from "@/components/ui";
import { clearPendingLeave, setPendingLeave } from "@/lib/activeCard";
import { endCard, like, move, revealAnswer, showLess, undoShowLess, unlike } from "@/lib/api";
import { leaveBody, readWatch, runWatch, SEEN_MS, STOPPED } from "@/lib/feedLogic";
import { formatTime } from "@/lib/format";
import { GAME_INFO } from "@/lib/gameInfo";
import { CARD_SIZE, GAME_THEME, MAX_LEVEL } from "@/lib/games";
import type { CardView, EndIn, EndOut, EndReason, MoveOut } from "@/lib/types";

type EndBody = Omit<EndIn, "local_date">;
type Outcome = { reason: EndReason; started: boolean; elapsed_ms: number; end: EndOut | null };

type Props = {
  view: CardView;
  active: boolean;
  /** At least LEAVE_DISTANCE cards from the active one: a left card's pending moved_on goes out. */
  far?: boolean;
  /** The player's first key press on this card. */
  onStart?: (cardId: number) => void;
  /** The card just ended (its /end is on the way). */
  onEnded?: (cardId: number) => void;
};

/**
 * One card: header, the game screen, the button column, the result panel, and How to play on its back.
 * Every /end for the card goes through `finish`, which sends at most one, and only after any move in
 * flight has landed (so a solve that lands is recorded as completed).
 * Leaving is pending (web/CLAUDE.md, "Leaving a card"): a seen card that stops being active ends as
 * moved_on only once it is `far`, or when the feed is left.
 */
export default function CardFrame({ view, active, far = false, onStart, onEnded }: Props) {
  const id = view.card_id;
  const theme = GAME_THEME[view.game];
  const Screen = GAME_SCREENS[view.game];
  const copy = GAME_RESULTS[view.game];
  const info = GAME_INFO[view.game];

  const endSent = useRef(view.ended);
  const started = useRef(view.started);
  const pendingMove = useRef<Promise<MoveOut> | null>(null);
  const finalResult = useRef<"solved" | "failed" | null>(view.result);
  /** `seen`: active and visible. `play`: also with How to play closed; that is the elapsed_ms sent. */
  const watch = useRef({ seen: STOPPED, play: STOPPED });
  const [ended, setEnded] = useState(view.ended);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [failedBody, setFailedBody] = useState<EndBody | null>(null);
  const [result, setResult] = useState(view.result);
  const [progress, setProgress] = useState(view.progress);
  const [liked, setLiked] = useState(false);
  const [less, setLess] = useState(false);
  /** Like/Less calls go out one at a time, in click order; `confirmed` is what the server last accepted. */
  const reactions = useRef({ queue: Promise.resolve(), latest: 0, confirmed: { liked: false, less: false } });
  const [howTo, setHowTo] = useState(false);
  const [answer, setAnswer] = useState<Record<string, unknown> | null>(null);
  const [revealFailed, setRevealFailed] = useState(false);

  const send = useCallback(
    async (body: EndBody) => {
      setFailedBody(null);
      try {
        const end = await endCard(id, body);
        setOutcome({ reason: body.reason, started: body.started, elapsed_ms: body.elapsed_ms, end });
      } catch {
        setFailedBody(body);
      }
    },
    [id],
  );

  const start = useCallback(
    (body: EndBody) => {
      setOutcome({ reason: body.reason, started: body.started, elapsed_ms: body.elapsed_ms, end: null });
      void send(body);
    },
    [send],
  );

  /** End the card once. `immediate` skips waiting for a move in flight (the page is closing). */
  const finish = useCallback(
    (body: EndBody, immediate = false) => {
      if (endSent.current) return;
      endSent.current = true;
      clearPendingLeave(id);
      setEnded(true);
      onEnded?.(id);
      const inFlight = pendingMove.current;
      if (!inFlight || immediate) {
        start(body);
        return;
      }
      void inFlight
        .catch(() => null)
        .then(() => start(finalResult.current ? { ...body, reason: "completed", started: true } : body));
    },
    [id, onEnded, start],
  );

  const playedMs = useCallback(() => readWatch(watch.current.play, Date.now()), []);
  const seen = () => started.current || readWatch(watch.current.seen, Date.now()) >= SEEN_MS;

  /** End a seen, unfinished card as moved_on. Never-seen cards send nothing. */
  const leave = (immediate: boolean) => {
    if (endSent.current || !seen()) return;
    const body = leaveBody({ ended: false, started: started.current }, playedMs());
    if (body) finish(body, immediate);
  };
  const leaveRef = useRef(leave);
  useEffect(() => {
    leaveRef.current = leave;
  });

  // Time runs only while this card is active and the page is visible (play time: How to play closed too).
  useEffect(() => {
    if (!active) return;
    const run = (seenOn: boolean, playOn: boolean) => {
      const now = Date.now();
      const w = watch.current;
      watch.current = { seen: runWatch(w.seen, seenOn, now), play: runWatch(w.play, playOn, now) };
    };
    const sync = () => {
      const visible = document.visibilityState === "visible";
      run(visible, visible && !howTo);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      run(false, false);
    };
  }, [active, howTo]);

  // The active card, and a seen card after it stops being active (pending), stay registered so that
  // leaving the feed ends them. No unregister on unmount: see lib/activeCard.ts.
  useEffect(() => {
    if (ended) clearPendingLeave(id);
    else if (active) setPendingLeave(id, (immediate) => leaveRef.current(immediate));
    else if (!seen()) clearPendingLeave(id);
  }, [active, ended, id]);

  // A pending card ends once the feed is far enough past it.
  useEffect(() => {
    if (far && !active) leaveRef.current(false);
  }, [far, active]);

  const handleMove = useCallback(
    async (m: object) => {
      const request = move(id, m);
      pendingMove.current = request;
      let out: MoveOut;
      try {
        out = await request;
      } finally {
        if (pendingMove.current === request) pendingMove.current = null;
      }
      if (!out.error) setProgress(out.progress);
      if (out.solved || out.failed) {
        finalResult.current = out.solved ? "solved" : "failed";
        setResult(finalResult.current);
        finish({ reason: "completed", started: true, elapsed_ms: playedMs() });
      }
      return out;
    },
    [id, finish, playedMs],
  );

  const handleFirstInput = useCallback(() => {
    started.current = true;
    onStart?.(id);
  }, [id, onStart]);

  const giveUp = () => finish({ reason: "gave_up", started: started.current, elapsed_ms: playedMs() });

  /**
   * Optimistic Like/Less; the server keeps them exclusive too. Each call waits for the previous one, so
   * they reach the server in click order. When the last queued call settles, the buttons show what the
   * server confirmed (so a failure rolls back to it).
   */
  const react = (next: { liked: boolean; less: boolean }, call: (cardId: number) => Promise<void>) => {
    const r = reactions.current;
    const n = ++r.latest;
    setLiked(next.liked);
    setLess(next.less);
    r.queue = r.queue
      .then(() => call(id))
      .then(
        () => {
          r.confirmed = next;
        },
        () => {},
      )
      .then(() => {
        if (r.latest !== n) return;
        setLiked(r.confirmed.liked);
        setLess(r.confirmed.less);
      });
  };
  const toggleLike = () => (liked ? react({ liked: false, less }, unlike) : react({ liked: true, less: false }, like));
  const toggleLess = () =>
    less ? react({ liked, less: false }, undoShowLess) : react({ liked: false, less: true }, showLess);

  const reveal = () => {
    setRevealFailed(false);
    revealAnswer(id)
      .then(setAnswer)
      .catch(() => setRevealFailed(true));
  };

  // How to play: the i button flips the card; Got it, the close button or Escape flips it back.
  const infoButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const howToUsed = useRef(false);
  const toggleHowTo = useCallback((open: boolean) => {
    howToUsed.current = true;
    setHowTo(open);
  }, []);
  useEffect(() => {
    if (!howToUsed.current) return;
    (howTo ? closeButton : infoButton).current?.focus({ preventScroll: true });
  }, [howTo]);
  // Only the active card's How to play answers Escape.
  useEffect(() => {
    if (!howTo || !active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      toggleHowTo(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [howTo, active, toggleHowTo]);

  const endReveal = outcome?.end?.reveal ?? answer;

  return (
    <div className="flex items-center gap-6">
      <div className={`${CARD_SIZE} perspective-[1200px]`}>
        <div
          className={`relative h-full transition-transform duration-350 ease-out transform-3d motion-reduce:transition-none ${
            howTo ? "rotate-y-180" : ""
          }`}
        >
          <article
            aria-label={theme.name}
            aria-hidden={howTo || undefined}
            inert={howTo}
            className={`sticker ${theme.pastel} flex h-full flex-col gap-4 p-4 backface-hidden`}
          >
            <header className="flex items-center justify-between px-1">
              <h2 className="text-lg font-extrabold tracking-tight">{theme.name}</h2>
              <div className="flex items-center gap-2.5">
                {view.streak > 0 && (
                  <span aria-label={`${view.streak} day streak`} className="flex items-center gap-1 text-base font-extrabold">
                    <Flame size={18} strokeWidth={2.5} className="text-flame" aria-hidden />
                    {view.streak}
                  </span>
                )}
                {info && (
                  <button
                    ref={infoButton}
                    type="button"
                    aria-label="How to play"
                    onClick={() => toggleHowTo(true)}
                    className="info-button"
                  >
                    <Info size={16} strokeWidth={2.5} aria-hidden />
                  </button>
                )}
              </div>
            </header>
            <div data-part="screen" className="flex min-h-0 flex-1 flex-col">
              <Screen
                card={view}
                active={active && !howTo}
                ended={ended}
                onMove={handleMove}
                onFirstInput={handleFirstInput}
              />
            </div>
            {outcome && (
              <ResultPanel
                outcome={outcome}
                solved={result === "solved"}
                failed={result === "failed"}
                tally={copy.tally(progress)}
                revealed={endReveal ? copy.reveal(endReveal) : null}
                failedLabel={copy.failedLabel}
                badge={result === "solved" ? (copy.badge?.(view.puzzle, progress) ?? null) : null}
                section={endReveal && copy.Section ? { Section: copy.Section, reveal: endReveal, progress } : null}
                onReveal={outcome.end && !endReveal ? reveal : undefined}
                revealFailed={revealFailed}
                onRetry={failedBody ? () => void send(failedBody) : undefined}
              />
            )}
          </article>
          {info && (
            <HowToCard
              info={info}
              pastel={theme.pastel}
              open={howTo}
              onClose={() => toggleHowTo(false)}
              closeRef={closeButton}
            />
          )}
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <RoundButton icon={Heart} label="Like" pressed={liked} onClick={toggleLike} />
        <RoundButton icon={Flag} label="Give up" disabled={ended} onClick={giveUp} />
        <LevelButton gameName={theme.name} level={view.level} />
        <RoundButton icon={EyeOff} label="Less" pressed={less} tone="ink" onClick={toggleLess} />
      </div>
    </div>
  );
}

type ResultPanelProps = {
  outcome: Outcome;
  solved: boolean;
  failed: boolean;
  tally: string;
  revealed: { label: string; value: string } | null;
  failedLabel: string;
  badge: { text: string; tone: "plain" | "hit" } | null;
  /** The game's own result block, when it has one and reveal data is available. */
  section: {
    Section: NonNullable<GameResult["Section"]>;
    reveal: Record<string, unknown>;
    progress: Record<string, unknown>;
  } | null;
  /** Set for a moved-on card whose answer hasn't been asked for yet. */
  onReveal?: () => void;
  revealFailed: boolean;
  onRetry?: () => void;
};

function stopLabelFor(outcome: Outcome, failed: boolean, failedLabel: string): string {
  if (failed) return failedLabel;
  if (outcome.reason === "gave_up") return "Gave up";
  return outcome.started ? "Moved on" : "Skipped";
}

function ResultPanel(props: ResultPanelProps) {
  const { outcome, solved, failed, tally, revealed, failedLabel, badge, section, onReveal, revealFailed, onRetry } = props;
  const { end } = outcome;
  const before = end?.level_before ?? null;
  const after = end?.level_after ?? null;
  const stopLabel = stopLabelFor(outcome, failed, failedLabel);

  return (
    <section aria-label="Result" className="flex shrink-0 flex-col items-center gap-3 border-t-2 border-ink pt-4">
      {!solved && revealed && (
        <div className="flex flex-col items-center gap-0.5">
          <p className="text-xs text-muted">{revealed.label}</p>
          <p className="text-2xl font-extrabold tracking-[0.18em]">{revealed.value.toUpperCase()}</p>
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {solved ? <Chip icon={Check}>Solved</Chip> : <Chip icon={Flag}>{stopLabel}</Chip>}
        <Chip icon={Clock}>{formatTime(outcome.elapsed_ms)}</Chip>
        {solved && tally && <Chip icon={List}>{tally}</Chip>}
        {solved && badge && (
          <Chip icon={Target} tone={badge.tone}>
            {badge.text}
          </Chip>
        )}
        {before !== null && after !== null && after > before && (
          <Chip icon={ArrowUp} tone="hit">
            Level up
          </Chip>
        )}
        {before !== null && after !== null && after < before && <Chip icon={ArrowDown}>Level down</Chip>}
      </div>
      {section && <section.Section reveal={section.reveal} progress={section.progress} solved={solved} />}
      {!solved && onReveal && (
        <button
          type="button"
          onClick={onReveal}
          className="rounded-full border-2 border-ink bg-page px-4 py-1.5 text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Reveal answer
        </button>
      )}
      {!solved && onReveal && revealFailed && (
        <p className="text-[13px] font-semibold text-error">Couldn&apos;t load the answer</p>
      )}
      {onRetry && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-[13px] font-semibold text-error">Couldn&apos;t save the result</p>
          <PillButton onClick={onRetry}>Try again</PillButton>
        </div>
      )}
    </section>
  );
}

/** The Level button and its popover. Closes on Escape or a click outside. */
function LevelButton({ gameName, level }: { gameName: string; level: number }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <RoundButton
        icon={Gauge}
        label="Level"
        expanded={open}
        controls={popoverId}
        onClick={() => setOpen((o) => !o)}
      />
      {open && (
        <div id={popoverId} className="bubble absolute top-0 left-full ml-3 w-max px-3.5 py-2.5">
          <p className="text-[11px] text-muted">{gameName}</p>
          <p className="text-base font-extrabold">
            Level {level} of {MAX_LEVEL}
          </p>
        </div>
      )}
    </div>
  );
}
