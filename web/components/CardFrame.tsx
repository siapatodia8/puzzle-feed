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
  List,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { GAME_RESULTS, GAME_SCREENS } from "@/components/games";
import { Chip, PillButton, RoundButton } from "@/components/ui";
import { endCard, like, move, showLess } from "@/lib/api";
import { elapsedSince, leaveBody } from "@/lib/feedLogic";
import { formatTime } from "@/lib/format";
import { GAME_THEME, MAX_LEVEL } from "@/lib/games";
import type { CardView, EndIn, EndOut, EndReason } from "@/lib/types";

type EndBody = Omit<EndIn, "local_date">;
type Outcome = { reason: EndReason; elapsed_ms: number; end: EndOut | null };

type Props = {
  view: CardView;
  active: boolean;
  /** The player's first key press on this card. */
  onStart?: (cardId: number) => void;
  /** The card just ended (its /end is on the way). */
  onEnded?: (cardId: number) => void;
};

/**
 * One card: header, the game screen, the button column and the result panel.
 * Every /end for the card goes through `finish`, which sends at most one.
 */
export default function CardFrame({ view, active, onStart, onEnded }: Props) {
  const id = view.card_id;
  const theme = GAME_THEME[view.game];
  const Screen = GAME_SCREENS[view.game];
  const copy = GAME_RESULTS[view.game];

  const endSent = useRef(view.ended);
  const started = useRef(view.started);
  const [ended, setEnded] = useState(view.ended);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [failedBody, setFailedBody] = useState<EndBody | null>(null);
  const [result, setResult] = useState(view.result);
  const [progress, setProgress] = useState(view.progress);
  const [liked, setLiked] = useState(false);
  const [less, setLess] = useState(false);

  const send = useCallback(
    async (body: EndBody) => {
      setFailedBody(null);
      try {
        const end = await endCard(id, body);
        setOutcome({ reason: body.reason, elapsed_ms: body.elapsed_ms, end });
      } catch {
        setFailedBody(body);
      }
    },
    [id],
  );

  const finish = useCallback(
    (body: EndBody) => {
      if (endSent.current) return;
      endSent.current = true;
      setEnded(true);
      setOutcome({ reason: body.reason, elapsed_ms: body.elapsed_ms, end: null });
      onEnded?.(id);
      void send(body);
    },
    [id, onEnded, send],
  );

  // Leaving an unfinished card ends it as "moved_on".
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current && !active) {
      const body = leaveBody({ ...view, started: view.started || started.current }, Date.now());
      if (body) finish(body);
    }
    wasActive.current = active;
  }, [active, view, finish]);

  const handleMove = useCallback(
    async (m: object) => {
      const out = await move(id, m);
      if (!out.error) setProgress(out.progress);
      if (out.solved || out.failed) {
        setResult(out.solved ? "solved" : "failed");
        finish({ reason: "completed", started: true, elapsed_ms: elapsedSince(view, Date.now()) });
      }
      return out;
    },
    [id, view, finish],
  );

  const handleFirstInput = useCallback(() => {
    started.current = true;
    onStart?.(id);
  }, [id, onStart]);

  const giveUp = () =>
    finish({
      reason: "gave_up",
      started: view.started || started.current,
      elapsed_ms: elapsedSince(view, Date.now()),
    });

  const toggleLike = () => {
    if (liked) return;
    setLiked(true);
    like(id).catch(() => {});
  };

  const toggleLess = () => {
    if (less) return;
    setLess(true);
    showLess(id).catch(() => {});
  };

  return (
    <div className="flex items-center gap-6">
      <article aria-label={theme.name} className={`sticker ${theme.pastel} flex w-[380px] flex-col gap-4 p-4`}>
        <header className="flex items-center justify-between px-1">
          <h2 className="text-lg font-extrabold tracking-tight">{theme.name}</h2>
          {view.streak > 0 && (
            <span aria-label={`${view.streak} day streak`} className="flex items-center gap-1 text-base font-extrabold">
              <Flame size={18} strokeWidth={2.5} className="text-flame" aria-hidden />
              {view.streak}
            </span>
          )}
        </header>
        <Screen card={view} active={active} ended={ended} onMove={handleMove} onFirstInput={handleFirstInput} />
        {outcome && (
          <ResultPanel
            outcome={outcome}
            solved={result === "solved"}
            failed={result === "failed"}
            tally={copy.tally(progress)}
            revealed={outcome.end ? copy.reveal(outcome.end.reveal) : null}
            failedLabel={copy.failedLabel}
            onRetry={failedBody ? () => void send(failedBody) : undefined}
          />
        )}
      </article>
      <div className="flex flex-col gap-4">
        <RoundButton icon={Heart} label="Like" pressed={liked} onClick={toggleLike} />
        <RoundButton icon={Flag} label="Give up" disabled={ended} onClick={giveUp} />
        <LevelButton gameName={theme.name} level={view.level} />
        <RoundButton icon={EyeOff} label="Less" pressed={less} onClick={toggleLess} />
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
  onRetry?: () => void;
};

function ResultPanel({ outcome, solved, failed, tally, revealed, failedLabel, onRetry }: ResultPanelProps) {
  const { end } = outcome;
  const before = end?.level_before ?? null;
  const after = end?.level_after ?? null;
  const stopLabel = failed ? failedLabel : outcome.reason === "gave_up" ? "Gave up" : "Moved on";

  return (
    <section aria-label="Result" className="flex flex-col items-center gap-3 border-t-2 border-ink pt-4">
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
        {before !== null && after !== null && after > before && (
          <Chip icon={ArrowUp} tone="hit">
            Level up
          </Chip>
        )}
        {before !== null && after !== null && after < before && <Chip icon={ArrowDown}>Level down</Chip>}
      </div>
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
      <RoundButton icon={Gauge} label="Level" expanded={open} onClick={() => setOpen((o) => !o)} />
      {open && (
        <div role="dialog" aria-label="Level" className="bubble absolute top-0 left-full ml-3 w-max px-3.5 py-2.5">
          <p className="text-[11px] text-muted">{gameName}</p>
          <p className="text-base font-extrabold">
            Level {level} of {MAX_LEVEL}
          </p>
        </div>
      )}
    </div>
  );
}
