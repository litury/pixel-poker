import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const model = "google/gemini-nano-banana-3";
const motifs = {
  coach: "A friendly tiny radio receiver with an expressive cyan waveform face, one antenna, front view",
  back: "One vertical playing card back, geometric radio tower and concentric signal rings, rotational symmetry",
  chip: "Top-down poker chip with six ivory edge inlays and a lightning bolt embossed in the center",
};

async function request(endpoint, payload) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("Missing OPENROUTER_API_KEY");
  const response = await fetch("https://openrouter.ai/api/v1/" + endpoint, {
    method: payload ? "POST" : "GET",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: payload ? JSON.stringify(payload) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(payload ? 120000 : 15000),
  });
  if (!response.ok) throw new Error("OpenRouter HTTP " + response.status);
  return response.json();
}

async function main() {
  const [command = "check", asset] = process.argv.slice(2);
  const { data: key } = await request("key");
  const allowed = Number.isFinite(key.limit) && key.limit <= 5 && !key.limit_reset &&
    Number.isFinite(key.limit_remaining) && key.limit_remaining >= 0.15;
  console.log(model, allowed ? "Budget check passed" : "Paid generation locked");
  if (command === "check") return;
  if (command !== "generate" || !Object.hasOwn(motifs, asset)) {
    throw new Error("Use: npm run art -- generate coach|back|chip");
  }
  if (!allowed) throw new Error("Use a non-resetting key capped at $5 with at least $0.15 left.");
  const result = await request("images", {
    model,
    prompt: motifs[asset] + ". Original arcade pixel art, 48px grid, bold stepped ink outline, midnight teal, ivory, tangerine and cyan, crisp hard edges. Single isolated object centered with padding. No letters, numbers, shadows or scenery.",
    resolution: "1K",
    aspect_ratio: asset === "back" ? "2:3" : "1:1",
    background: "transparent",
    response_format: "b64_json",
    n: 1,
  });
  const encoded = result.data?.[0]?.b64_json;
  if (!encoded) throw new Error("No image returned. Check provider usage before retrying.");
  const original = Buffer.from(encoded, "base64");
  const prefix = ".art-drafts/" + asset + "-" + Date.now();
  await mkdir(".art-drafts", { recursive: true });
  await writeFile(prefix + ".original", original);
  const size = asset === "chip" ? 64 : 192;
  const preview = await sharp(original).resize({ width: size, height: size, fit: "inside" })
    .webp({ lossless: true }).toFile(prefix + ".webp");
  console.log(prefix + ".webp", preview.size, "bytes", "USD:", result.usage?.cost ?? "see OpenRouter");
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
