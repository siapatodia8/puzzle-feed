import { Heart, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type RoundButtonProps = {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
  expanded?: boolean;
  controls?: string;
  /** Fill when pressed: `present` (pink, the default) or `ink` (black with a white icon). */
  tone?: "present" | "ink";
};

/** 42px sticker circle with a label underneath. `disabled` only looks disabled; the handler decides. */
export function RoundButton({ icon: Icon, label, onClick, pressed, disabled, expanded, controls, tone }: RoundButtonProps) {
  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        aria-label={label}
        aria-pressed={pressed}
        aria-disabled={disabled || undefined}
        aria-expanded={expanded}
        aria-controls={controls}
        data-tone={tone === "ink" ? "ink" : undefined}
        onClick={onClick}
        className="press flex size-[42px] items-center justify-center rounded-full aria-disabled:cursor-default aria-disabled:opacity-40"
      >
        <Icon size={19} strokeWidth={2.25} aria-hidden />
      </button>
      <span aria-hidden className="text-[11px] font-medium">
        {label}
      </span>
    </div>
  );
}

export function PillButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press rounded-full px-5 py-2 text-sm font-semibold">
      {children}
    </button>
  );
}

export function Chip({ icon: Icon, children, tone = "plain" }: { icon: LucideIcon; children: ReactNode; tone?: "plain" | "hit" }) {
  return (
    <span className={tone === "hit" ? "chip bg-hit text-on-hit" : "chip"}>
      <Icon size={14} strokeWidth={2.5} aria-hidden />
      {children}
    </span>
  );
}

/** A full sticker card holding a short message, for loading and error states. */
export function MessageCard({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="sticker flex w-[380px] flex-col items-center gap-4 bg-wg px-6 py-12 text-center">
      <p className="text-lg font-extrabold">{title}</p>
      {children}
    </div>
  );
}

/** The hint line under a game's grid: muted, or the server's error verbatim. */
export function StatusLine({ error, children }: { error: string | null; children: ReactNode }) {
  return (
    <p aria-live="polite" className={`text-[13px] ${error ? "font-semibold text-error" : "text-muted"}`}>
      {error ?? children}
    </p>
  );
}

/** A pill showing the undos a game gives (one in Word ladder). Inert when none are left or `disabled`. */
export function LifePill({ left, onUse, disabled }: { left: number; onUse: () => void; disabled?: boolean }) {
  const none = left <= 0;
  const inert = none || disabled;
  const text = none ? "No undos left" : `${left} ${left === 1 ? "undo" : "undos"} left`;
  return (
    <button
      type="button"
      // The name starts with the visible text (WCAG 2.5.3); none left: the text alone.
      aria-label={none ? undefined : `${text}, undo last word`}
      aria-disabled={inert || undefined}
      // Never take focus from the game on a mouse click (same as the keypad keys).
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        if (!inert) onUse();
      }}
      className={`press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold ${
        none ? "shadow-none opacity-40" : disabled ? "opacity-40" : ""
      } aria-disabled:cursor-default`}
    >
      <Heart size={15} strokeWidth={2.25} aria-hidden className={none ? "text-ink" : "fill-present text-present"} />
      {text}
    </button>
  );
}
