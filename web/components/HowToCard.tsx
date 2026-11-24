import { X } from "lucide-react";
import type { Ref } from "react";

import { MARK_CLASS } from "@/components/tiles";
import type { GameInfo } from "@/lib/gameInfo";

const SMALL_TILE = "flex size-7 items-center justify-center rounded-key text-sm font-semibold";

type Props = {
  info: GameInfo;
  pastel: string;
  open: boolean;
  onClose: () => void;
  closeRef: Ref<HTMLButtonElement>;
};

/**
 * The back of a card: How to play, from GAME_INFO. Always rendered so the flip can show it; hidden from
 * assistive tech and inert while the card shows its front.
 */
export default function HowToCard({ info, pastel, open, onClose, closeRef }: Props) {
  return (
    <section
      aria-label="How to play"
      aria-hidden={!open || undefined}
      inert={!open}
      className={`sticker ${pastel} absolute inset-0 flex rotate-y-180 flex-col gap-4 overflow-y-auto p-4 backface-hidden`}
    >
      <header className="flex items-center justify-between px-1">
        <h2 className="text-lg font-extrabold tracking-tight">How to play</h2>
        <button ref={closeRef} type="button" aria-label="Close how to play" onClick={onClose} className="info-button">
          <X size={16} strokeWidth={2.75} aria-hidden />
        </button>
      </header>
      <p className="px-1 text-sm">{info.rules}</p>
      <ul className="flex flex-col gap-2 px-1">
        {info.legend.map(({ mark, label }) => (
          <li key={mark} className="flex items-center gap-3 text-[13px] font-semibold">
            <span data-mark={mark} className={`${SMALL_TILE} ${MARK_CLASS[mark]}`} aria-hidden />
            {label}
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2 px-1">
        <p className="text-[13px] font-extrabold">{info.example.title}</p>
        {info.example.rows.map(({ word, marks, caption }) => (
          <div key={word} className="flex items-center gap-3">
            <div className="flex gap-1" aria-label={word.toUpperCase()} role="img">
              {[...word].map((ch, i) => (
                <span key={i} data-mark={marks[i]} className={`${SMALL_TILE} ${MARK_CLASS[marks[i]]}`}>
                  {ch.toUpperCase()}
                </span>
              ))}
            </div>
            <p className="text-xs text-muted">{caption}</p>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="mt-auto self-center rounded-full bg-ink px-6 py-2 text-sm font-semibold text-page focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Got it
      </button>
    </section>
  );
}
