import { type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type RoundButtonProps = {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
  expanded?: boolean;
  controls?: string;
  /** Why it is disabled: shown as the tooltip (the title also describes the button to assistive tech). */
  hint?: string;
  /** Never take focus on a mouse click (so Enter or Space can't press it again while a game is being played). */
  noFocus?: boolean;
  /** Fill when pressed: `present` (pink, the default) or `ink` (black with a white icon). */
  tone?: "present" | "ink";
};

/** 42px sticker circle with a label underneath. `disabled` only looks disabled; the handler decides. */
export function RoundButton({ icon: Icon, label, onClick, pressed, disabled, expanded, controls, tone, hint, noFocus }: RoundButtonProps) {
  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        aria-label={label}
        title={hint}
        aria-pressed={pressed}
        aria-disabled={disabled || undefined}
        aria-expanded={expanded}
        aria-controls={controls}
        data-tone={tone === "ink" ? "ink" : undefined}
        onMouseDown={noFocus ? (e) => e.preventDefault() : undefined}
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
