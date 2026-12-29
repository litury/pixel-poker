import { defineConfig, loadEnv } from "vite";
import solid from "@solidjs/vite-plugin";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";

function mediaVersion(paths:string[]) {
  const hash=createHash("sha256");
  for(const path of paths.sort()) hash.update(path).update(readFileSync(resolve("public",path)));
  return hash.digest("hex").slice(0,16);
}

const publicKeys = ["GAME_PLATFORM", "TELEGRAM_BOT", "YANDEX_GAME_ID", "YANDEX_HOSTED", "VK_APP_ID", "PAIRING_ORIGIN"];
export default defineConfig(() => {
  let cover = "";
  let platform = "web";
  const commit = process.env.SOURCE_COMMIT || "";
  const audioVersion=mediaVersion(readdirSync("public",{recursive:true,encoding:"utf8"})
    .filter(path=>path.endsWith(".mp3")));
  const versioned=(path:string)=>"/"+path+"?v="+mediaVersion([path]);
  if (commit && !/^[a-f0-9]{40}$/.test(commit)) throw new Error("Invalid SOURCE_COMMIT");
  return {
  envPrefix: [],
  experimental: {
    renderBuiltUrl(filename,context) {
      if(context.type==="public" && filename.startsWith("pixel/")) return versioned(filename.split("?")[0]);
      return undefined;
    }
  },
  server: {
    host: "127.0.0.1",
    port: Number(process.env.DEV_PORT ?? 5191),
    strictPort: true,
    proxy: {
      "^/(api/|health$|ws/)": { target: "http://127.0.0.1:8790", ws: true }
    }
  },
  plugins: [
    solid(),
    {
      name: "public-settings",
      config(_config, { mode }) {
        const env = loadEnv(mode, _config.envDir || process.cwd(), "VITE_");
        if(mode==="mobile"){
          env.VITE_GAME_PLATFORM="mobile";
          env.VITE_SITE_URL=env.VITE_PAIRING_ORIGIN="https://pixelpoker.online";
        }
        const setting = (_key: string) => env["VITE_" + _key] ?? "";
        platform = setting("GAME_PLATFORM") || "web";
        if (!["web", "telegram", "vk", "yandex","mobile"].includes(platform)) throw new Error("Invalid platform");
        const pairing=setting("PAIRING_ORIGIN");
        if(pairing && (!pairing.startsWith("https://") || new URL(pairing).origin!==pairing)) throw new Error("Invalid pairing origin");
        const site = new URL(setting("SITE_URL") || "http://127.0.0.1:5191");
        if (!["http:", "https:"].includes(site.protocol)) throw new Error("Invalid site URL");
        cover = site.origin + versioned("pixel/preview-v1.jpg");
        return {
          define: { "import.meta.env.AUDIO_VERSION": JSON.stringify(audioVersion), ...Object.fromEntries(publicKeys.map(_key => [
            "import.meta.env.VITE_" + _key, JSON.stringify(setting(_key))
          ])) }
        };
      },
      transformIndexHtml(_html) {
        const revision = existsSync("revision.txt") ? readFileSync("revision.txt", "utf8").trim() : "local";
        return _html.replaceAll("__SHARE_COVER__", cover).replace("__REVISION__", revision)
          .replace("__PLATFORM__", platform).replace("__COMMIT__", commit);
      }
    },
    {
      name: "compress-assets",
      async writeBundle(_options, _bundle) {
        if (platform === "mobile") return;
        const directory = _options.dir ?? "dist";
        const html = await readFile(resolve(directory,"index.html"),"utf8");
        const previews = {
          daily:["Раздача дня","Колл или сброс? Выберите ход и сравните свой ответ с другими игроками."],
          league:["Дуэли","Сыграйте один на один с другом или поборитесь за место в рейтинге."],
          room:["Приглашение за стол","Займите свободное место и сыграйте вместе в техасский холдем."],
          solo:["Тренировка","Сыграйте десять раздач с тренером и разберите свои решения."]
        };
        for (const [route,[title,description]] of Object.entries(previews)) {
          const page = html.replaceAll("Pixel Poker · Техасский холдем","Pixel Poker · "+title)
            .replace(/((?:og|twitter):description" content=")[^"]*/g,"$1"+description);
          await writeFile(resolve(directory,route+".html"),page);
        }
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
