import type { Metadata, Viewport } from "next";
import "@fontsource/press-start-2p/latin-400.css";
import "@fontsource/press-start-2p/cyrillic-400.css";
import "@fontsource/russo-one/latin-400.css";
import "@fontsource/russo-one/cyrillic-400.css";
import { Arcade } from "@/components/arcade";
import { Platform } from "@/components/platform";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pixel Poker · Техасский холдем",
  icons: { icon: "/pixel/chip.webp" },
  description: "Учебный холдем с ботами и друзьями.",
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#151632" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className="h-full antialiased">
      <body><Arcade>{children}<Platform/></Arcade></body>
    </html>
  );
}
