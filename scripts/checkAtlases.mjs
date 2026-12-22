import assert from "node:assert/strict";
import { glob, readFile, stat } from "node:fs/promises";
import sharp from "sharp";
import postcss from "postcss";

const sheets = new Map();
for await (const path of glob("app/styles/**/*.css")) {
  const root = postcss.parse(await readFile(path, "utf8"));
  root.walkRules(rule => {
    const css = rule.toString();
    const name = css.match(/\/pixel\/((?:kit|table)-[\w-]+\.webp)/)?.[1];
    if (!name) return;
    const frames = css.match(/--frames:\s*(\d+)|\/(\d+)00%|steps\((\d+)/);
    const count = Number(frames?.slice(1).find(Boolean) ?? (["table-people.webp", "table-bot.webp"].includes(name) ? 4 : 12));
    for (const match of css.matchAll(/steps\((\d+)|\/(\d+)00%/g)) {
      assert.equal(Number(match[1] ?? match[2]), count, name);
    }
    sheets.set(name, count);
  });
}
assert.ok(sheets.size > 0);
let total = 0;
for await (const path of glob("public/pixel/{kit,table}-*.webp")) {
  const name = path.split("/").pop();
  const count = sheets.get(name);
  assert.ok(count, "Unused atlas: " + name);
  sheets.delete(name);
  assert.ok((await stat(path)).size <= 40 * 1024, name + " exceeds 40 KiB");
  const {data, info} = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const size = info.height;
  assert.equal(info.width, size * count, name + " frame count");
  const seen = new Set();
  for (let frame = 0; frame < count; frame++) {
    const pixels = Buffer.alloc(size * size * 4);
    for (let row = 0; row < size; row++) {
      const start = (row * info.width + frame * size) * 4;
      data.copy(pixels, row * size * 4, start, start + size * 4);
    }
    let visible = false;
    for (let index = 0; index < size * size; index++) {
      if (pixels[index * 4 + 3] <= 16) continue;
      visible = true;
      assert.ok(index >= size && index < size * (size - 1) && index % size > 0 && index % size < size - 1,
        name + " clipped frame " + frame);
    }
    assert.ok(visible, name + " empty frame " + frame);
    seen.add(pixels.toString("base64"));
  }
  assert.equal(seen.size, count, name + " duplicate frame");
  total += count;
}
assert.deepEqual([...sheets.keys()], [], "Missing atlases");
for await (const path of glob("public/pixel/{lake,portrait}.{avif,webp}")) {
  assert.ok((await stat(path)).size <= 100 * 1024, path + " exceeds 100 KiB");
}
console.log(total, "sprite frames verified");
