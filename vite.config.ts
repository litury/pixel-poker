import { defineConfig, loadEnv } from "vite";
import solid from "vite-plugin-solid";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { readFile, writeFile } from "node:fs/promises";

const publicKeys = ["GAME_PLATFORM", "TELEGRAM_BOT", "YANDEX_GAME_ID", "YANDEX_HOSTED", "VK_APP_ID"];
export default defineConfig(() => {
  let cover = "";
  return {
  envPrefix: [],
  plugins: [
    solid(),
    {
      name: "public-settings",
      config(_config, { mode }) {
        const env = loadEnv(mode, _config.envDir || process.cwd(), ["NEXT_PUBLIC_", "VITE_"]);
        const setting = (_key: string) => env["VITE_" + _key] ?? env["NEXT_PUBLIC_" + _key] ?? "";
        const site = new URL(setting("SITE_URL") || "http://localhost:3000");
        if (!["http:", "https:"].includes(site.protocol)) throw new Error("Invalid site URL");
        cover = site.origin + "/pixel/preview-v1.jpg";
        return {
          define: Object.fromEntries(publicKeys.map(_key => [
            "process.env.NEXT_PUBLIC_" + _key, JSON.stringify(setting(_key))
          ]))
        };
      },
      transformIndexHtml(_html) {
        return _html.replaceAll("__SHARE_COVER__", cover);
      }
    },
    {
      name: "compress-assets",
      async writeBundle(_options, _bundle) {
        for (const asset of Object.values(_bundle)) {
          if (!/\.(js|css)$/.test(asset.fileName)) continue;
          const path = resolve(_options.dir ?? "dist", asset.fileName);
          await writeFile(path + ".gz", gzipSync(await readFile(path)));
        }
      }
    }
  ],
  resolve: {
    alias: {
      "@": resolve(".")
    }
  },
  build: {
    target: "es2022"
  }
  };
});
