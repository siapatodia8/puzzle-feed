import type { Metadata } from "next";
import { Gabarito } from "next/font/google";

import Sidebar from "@/components/Sidebar";

import "./globals.css";

const gabarito = Gabarito({
  variable: "--font-gabarito",
  subsets: ["latin"],
  weight: ["400", "500", "600", "800"],
});

export const metadata: Metadata = {
  title: { default: "Nybblets", template: "%s – Nybblets" },
  description: "A feed of bite-sized puzzles that learns how you play.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${gabarito.variable} antialiased`}>
      <body className="flex h-screen overflow-hidden bg-page font-sans text-ink">
        <Sidebar />
        <main className="h-screen min-w-0 flex-1">{children}</main>
      </body>
    </html>
  );
}
