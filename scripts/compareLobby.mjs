import assert from "node:assert/strict";
import sharp from "sharp";

for (const width of [320, 390, 1280]) {
  const [reference, preview] = await Promise.all([".visual", ".visual/preview"].map(_folder =>
    sharp(_folder + "/lobby-" + width + ".png").removeAlpha().raw().toBuffer({ resolveWithObject: true })
  ));
  assert.equal(reference.info.width, preview.info.width);
  assert.equal(reference.info.height, preview.info.height);
  let different = 0;
  for (let offset = 0; offset < reference.data.length; offset += 3) {
    for (let channel = offset; channel < offset + 3; channel++) {
      if (Math.abs(reference.data[channel] - preview.data[channel]) > 20) {
        different++;
        break;
      }
    }
  }
  console.log(width, "px:", different, "changed pixels");
  assert.ok(different < reference.info.width * reference.info.height * 0.0005, "Lobby regression");
}
