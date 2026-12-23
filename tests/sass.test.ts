import assert from "node:assert/strict";
import { test } from "node:test";
import { area, SIDE } from "../lib/classifier";
import { quipFor, quipLines, sceneKind, sceneQuip, sceneStats } from "../lib/sass";

// Synthetic frames only.
function frame(paint: (x: number, y: number) => [number, number, number]) {
  const pixels = new Uint8Array(area * 3);
  for (let i = 0; i < area; i++) pixels.set(paint(i % SIDE, Math.floor(i / SIDE)), i * 3);
  return pixels;
}
const solid = (rgb: [number, number, number]) => frame(() => rgb);
const kind = (pixels: Uint8Array, hints = {}) => sceneKind(sceneStats(pixels), hints);

test("Konteks foto bukan langit ditebak dari warna, sudut kamera, dan jam", () => {
  assert.equal(kind(solid([12, 12, 14])), "gelap");
  assert.equal(kind(solid([12, 12, 14]), { hour: 22 }), "malam");
  assert.equal(kind(solid([255, 255, 255])), "silau");
  assert.equal(kind(solid([60, 150, 50])), "hijau");
  assert.equal(kind(solid([200, 120, 60])), "hangat");
  assert.equal(kind(solid([200, 198, 192])), "ruangan");
  const face = frame((x, y) => x > 60 && x < 164 && y > 50 && y < 180 ? [214, 160, 130] : [90, 110, 160]);
  assert.equal(kind(face), "orang");
  assert.equal(kind(solid([200, 198, 192]), { elevation: -40 }), "bawah");
  assert.equal(kind(solid([120, 90, 160]), { elevation: 8 }), "mendatar");
  assert.equal(kind(solid([120, 90, 160])), "umum");
});

test("Respons acak, berganti, dan mengisi jam atau sudut kamera", () => {
  for (const [name, pool] of Object.entries(quipLines)) assert.ok(pool.length >= 3, name);
  const seen = new Set<string>();
  let previous = "";
  for (let i = 0; i < 40; i++) {
    const text = quipFor("hangat");
    assert.notEqual(text, previous);
    previous = text;
    seen.add(text);
  }
  assert.ok(seen.size >= 3);
  // A fixed random value still never repeats the previous line.
  assert.notEqual(quipFor("ruangan", {}, () => 0), quipFor("ruangan", {}, () => 0));
  const down = quipFor("bawah", { elevation: -37 }, () => 0);
  assert.match(down, /37°/);
  assert.doesNotMatch(quipFor("malam", { hour: 23 }, () => 0) + quipFor("malam", {}, () => 0.99), /\{jam\}|\{sudut\}/);
  assert.equal(sceneQuip(solid([60, 150, 50])).kind, "hijau");
});
