"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * An inner scroll area that wheel-scrolls inside the feed. The feed cancels every vertical wheel event
 * (one gesture = one card), so while this box can still scroll in the wheel's direction it stops the event
 * before the feed sees it; at an edge the event passes on and the feed moves cards as before.
 * `bottomKey`: when it changes (and on mount) the box scrolls to its end; omit it to stay at the top.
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

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const canUp = el.scrollTop > 0;
      const canDown = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
      if ((e.deltaY < 0 && canUp) || (e.deltaY > 0 && canDown)) e.stopPropagation();
    };
    // Native and non-passive, so it runs before the feed's root listener (React's onWheel would not).
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  useLayoutEffect(() => {
    const el = box.current;
    if (el && bottomKey !== undefined) el.scrollTop = el.scrollHeight;
  }, [bottomKey]);

  return (
    <div ref={box} data-testid={testId} className={`overflow-y-auto ${className}`}>
      {children}
    </div>
  );
}
