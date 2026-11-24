"use client";

import { ChartColumn, House, LayoutGrid, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type MouseEvent, useEffect } from "react";

import TodayProgress from "@/components/TodayProgress";
import { flushLeave } from "@/lib/activeCard";

const TABS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "For you", icon: House },
  { href: "/games", label: "Games", icon: LayoutGrid },
  { href: "/stats", label: "Stats", icon: ChartColumn },
];

/** A click that opens a new tab or window, or that something else already handled, doesn't leave the feed. */
function leavesPage(e: MouseEvent): boolean {
  return !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

export default function Sidebar() {
  const pathname = usePathname();

  // Any route other than the feed means the feed was left (back/forward included): end its pending cards.
  // Next swaps the page before this runs; the cards stay registered for exactly this (lib/activeCard.ts).
  useEffect(() => {
    if (pathname !== "/") flushLeave();
  }, [pathname]);

  return (
    <aside className="flex h-screen w-60 shrink-0 flex-col justify-between px-5 py-7">
      <div className="flex flex-col gap-8">
        <p className="px-3 text-xl font-extrabold tracking-tighter">Nybblets</p>
        <nav aria-label="Main" className="flex flex-col gap-1">
          {TABS.map(({ href, label, icon: Icon }) => {
            const current = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={current ? "page" : undefined}
                onClick={(e) => {
                  // Leaving the feed ends the card on screen and any pending ones.
                  if (pathname === "/" && href !== "/" && leavesPage(e)) flushLeave();
                }}
                className={`flex items-center gap-2.5 rounded-full px-3 py-2 text-[15px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  current ? "bg-ink font-semibold text-page" : "font-medium text-muted hover:text-ink"
                }`}
              >
                <Icon size={17} strokeWidth={2.25} aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
      {/* Task 11 wires real numbers. */}
      <TodayProgress counted={0} keptToday={0} solvedToday={0} longestStreak={0} />
    </aside>
  );
}
