import type { Metadata } from "next";

import StatsTab from "@/components/StatsTab";

export const metadata: Metadata = { title: "Stats" };

export default function Stats() {
  return <StatsTab />;
}
