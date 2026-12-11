// Minimal PNG writer (8-bit RGB) and a page renderer for generated comics.
import { crc32, deflateSync } from "node:zlib";

type Rgb = readonly [number, number, number];

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

export function encodePng(
  width: number,
  height: number,
  rgb: Uint8Array,
): Uint8Array {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // color type: RGB
  // Each scanline starts with filter type 0 (none).
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++)
    Buffer.from(rgb.buffer, rgb.byteOffset + y * width * 3, width * 3).copy(
      raw,
      y * (width * 3 + 1) + 1,
    );
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(raw)),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}

// Seven-segment digits, so each page shows its number in large type.
const SEGMENTS: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "3": "abgcd",
  "4": "fgbc",
  "5": "afgcd",
  "6": "afgedc",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcfgd",
};

/** A page with a colored background and its number drawn in the middle. */
export function comicPage(
  number: number,
  width = 600,
  height = 900,
): Uint8Array {
  const rgb = new Uint8Array(width * height * 3);
  const hue = (number * 47) % 360;
  const bg = hslToRgb(hue, 0.45, 0.82);
  const ink: Rgb = [20, 20, 30];
  const fill = (x0: number, y0: number, w: number, h: number, c: Rgb) => {
    for (let y = Math.max(0, y0); y < Math.min(height, y0 + h); y++)
      for (let x = Math.max(0, x0); x < Math.min(width, x0 + w); x++)
        rgb.set(c, (y * width + x) * 3);
  };
  fill(0, 0, width, height, bg);
  fill(20, 20, width - 40, 8, ink); // A frame, like a comic panel border.
  fill(20, height - 28, width - 40, 8, ink);

  const digits = String(number);
  const dw = 120,
    dh = 220,
    t = 22,
    gap = 30;
  let x = (width - (digits.length * dw + (digits.length - 1) * gap)) / 2;
  const y = (height - dh) / 2;
  for (const d of digits) {
    const s = SEGMENTS[d];
    const half = dh / 2;
    if (s.includes("a")) fill(x, y, dw, t, ink);
    if (s.includes("g")) fill(x, y + half - t / 2, dw, t, ink);
    if (s.includes("d")) fill(x, y + dh - t, dw, t, ink);
    if (s.includes("f")) fill(x, y, t, half, ink);
    if (s.includes("b")) fill(x + dw - t, y, t, half, ink);
    if (s.includes("e")) fill(x, y + half, t, half, ink);
    if (s.includes("c")) fill(x + dw - t, y + half, t, half, ink);
    x += dw + gap;
  }
  return encodePng(width, height, rgb);
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return [f(0), f(8), f(4)];
}
