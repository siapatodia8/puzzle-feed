"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * An inner scroll area that wheel-scrolls inside the feed. The feed cancels every vertical wheel event
 * (one gesture = one card), so while this box can still scroll in the wheel's direction it stops the event
 * before the feed sees it; at an edge the event passes on and the feed moves cards as before.
 * `bottomKey`: with it the box pins to its end on mount and whenever the key changes, and stays pinned through
 * resizes while it is at the bottom; omit it to stay at the top.
 */
export default function ScrollBox({
  className = "",
  bottomKey,
  testId,
  children,
}: {
  className?: string;
  bottomKey?: unknown;
  testId?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const pinned = bottomKey !== undefined;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const canUp = el.scrollTop > 1;
      const canDown = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
      if ((e.deltaY < 0 && canUp) || (e.deltaY > 0 && canDown)) e.stopPropagation();
    };
    // Native and non-passive, so it runs before the feed's root listener (React's onWheel would not).
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  useLayoutEffect(() => {
    const el = box.current;
    if (el && bottomKey !== undefined) {
      el.scrollTop = el.scrollHeight;
      atBottom.current = true;
    }
  }, [bottomKey]);

  // The box can shrink without its content changing (the card ends and a result panel takes room):
  // if it was at the bottom, keep it there so the newest steps aren't clipped.
  useEffect(() => {
    const el = box.current;
    if (!el || !pinned || typeof ResizeObserver === "undefined") return;
    const onScroll = () => {
      atBottom.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
    };
    el.addEventListener("scroll", onScroll);
    const ro = new ResizeObserver(() => {
      if (atBottom.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", onScroll);
      ro.disconnect();
    };
  }, [pinned]);

  return (
    <div ref={box} data-testid={testId} className={`overflow-y-auto ${className}`}>
      {children}
    </div>
  );
}
