import type { Metadata } from "next";

import GamesTab from "@/components/GamesTab";

export const metadata: Metadata = { title: "Games" };

export default function Games() {
  return <GamesTab />;
}
