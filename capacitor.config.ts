import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "online.pixelpoker.game",
  appName: "Pixel Poker",
  webDir: "build/mobile",
  server: { hostname: "app.pixelpoker.localhost" }
};

export default config;
