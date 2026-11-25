import { Heart, HeartCrack } from "lucide-react";

type Props = { left: number; max: number };

const words = (left: number) => (left === 0 ? "Back tomorrow" : left === 1 ? "1 life left" : `${left} lives left`);

/** Sidebar: today's lives as hearts and the count in words, on one line. Display only. */
export default function LivesHearts({ left, max }: Props) {
  const label = `${left} of ${max} lives left · resets at midnight`;
  return (
    <div role="img" aria-label={label} title={label} className="flex items-center gap-3">
      <div className="flex items-center gap-1">
        {Array.from({ length: max }, (_, i) =>
          // The spent ones are on the right: the first hearts are the ones still to use.
          i >= left ? (
            <HeartCrack key={i} data-heart="used" size={22} strokeWidth={2} className="text-empty-line" aria-hidden />
          ) : (
            <Heart key={i} data-heart="unused" size={22} strokeWidth={2.5} className="fill-present text-ink" aria-hidden />
          ),
        )}
      </div>
      <p className="text-sm font-semibold">{words(left)}</p>
    </div>
  );
}
