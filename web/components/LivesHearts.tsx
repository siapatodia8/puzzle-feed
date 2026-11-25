import { Heart, HeartCrack } from "lucide-react";

type Props = { left: number; max: number };

/** Sidebar: today's lives as hearts. Used ones are broken (muted); the rest are filled pink. Display only. */
export default function LivesHearts({ left, max }: Props) {
  const label = `${left} of ${max} lives left · resets at midnight`;
  return (
    <section aria-label="Lives" className="flex flex-col gap-2">
      <h2 className="text-[13px] font-semibold text-muted">Lives</h2>
      <div role="img" aria-label={label} title={label} className="flex items-center gap-1.5">
        {Array.from({ length: max }, (_, i) => {
          // The broken ones are on the right: the first hearts are the ones still to spend.
          const used = i >= left;
          return used ? (
            <HeartCrack key={i} data-heart="used" size={22} strokeWidth={2.25} className="text-muted" aria-hidden />
          ) : (
            <Heart key={i} data-heart="unused" size={22} strokeWidth={2.25} className="fill-present text-present" aria-hidden />
          );
        })}
      </div>
    </section>
  );
}
