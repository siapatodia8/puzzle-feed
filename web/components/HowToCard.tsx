import { X } from "lucide-react";
import type { Ref } from "react";

import ScrollBox from "@/components/ScrollBox";
import type { GameInfo } from "@/lib/gameInfo";

type Props = {
  info: GameInfo;
  pastel: string;
  open: boolean;
  onClose: () => void;
  closeRef: Ref<HTMLButtonElement>;
};

/**
 * The back of a card: the same frame for every game (header, close button, rules, "Got it") around the
 * game's own `Body` from GAME_INFO. Always rendered so the flip can show it; hidden from assistive tech
 * and inert while the card shows its front.
 */
export default function HowToCard({ info, pastel, open, onClose, closeRef }: Props) {
  const { rules, Body } = info;
  return (
    <section
      aria-label="How to play"
      aria-hidden={!open || undefined}
      inert={!open}
      className={`sticker ${pastel} absolute inset-0 flex rotate-y-180 flex-col gap-4 p-4 backface-hidden`}
    >
      <header className="flex shrink-0 items-center justify-between px-1">
        <h2 className="text-lg font-extrabold tracking-tight">How to play</h2>
        <button ref={closeRef} type="button" aria-label="Close how to play" onClick={onClose} className="info-button">
          <X size={16} strokeWidth={2.75} aria-hidden />
        </button>
      </header>
      <ScrollBox testId="how-to-scroll" className="flex min-h-0 flex-1 flex-col gap-4">
        <p className="px-1 text-sm">{rules}</p>
        <Body />
      </ScrollBox>
      <button
        type="button"
        onClick={onClose}
        className="shrink-0 self-center rounded-full bg-ink px-6 py-2 text-sm font-semibold text-page focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Got it
      </button>
    </section>
  );
}
