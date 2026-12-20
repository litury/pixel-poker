import type { Metadata, Viewport } from "next";
import "@fontsource/exo-2/500.css";
import "@fontsource/press-start-2p/latin-400.css";
import "@fontsource/press-start-2p/cyrillic-400.css";
import "@fontsource/russo-one/latin-400.css";
import "@fontsource/russo-one/cyrillic-400.css";
import { Arcade } from "@/components/arcade";
import { Platform } from "@/components/platform";
import "./globals.css";

const title="Pixel Poker · Техасский холдем";
const description="Играйте с друзьями, тренируйтесь с AI и разбирайте свои раздачи. Быстрые столы на шесть мест и дуэли один на один.";
const cover="/pixel/preview-v1.jpg";

export const metadata: Metadata = {
  metadataBase:new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title,
  icons: { icon: "/pixel/chip.webp" },
  description,
  openGraph:{type:"website",siteName:"Pixel Poker",locale:"ru_RU",title,description,
    images:[{url:cover,width:1200,height:630,type:"image/jpeg",alt:"Pixel Poker на фоне горного озера"}]},
  twitter:{card:"summary_large_image",title,description,images:[cover]},
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#151632" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className="h-full antialiased">
      <body><Arcade>{children}<Platform/></Arcade></body>
    </html>
  );
}
