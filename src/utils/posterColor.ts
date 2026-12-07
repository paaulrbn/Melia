export type Rgb = readonly [number, number, number];

const HUE_BINS = 12;
const MIN_COLORFUL_SHARE = 0.02;
const NEUTRAL: Rgb = [200, 204, 212];

interface Bin {
  weight: number;
  r: number;
  g: number;
  b: number;
}

function hueOf(r: number, g: number, b: number, max: number, delta: number): number {
  let sector: number;
  if (max === r) sector = (g - b) / delta;
  else if (max === g) sector = (b - r) / delta + 2;
  else sector = (r - g) / delta + 4;
  return (sector / 6 + 1) % 1;
}

function brighten([r, g, b]: Rgb): Rgb {
  const scale = 230 / Math.max(r, g, b, 1);
  return [Math.round(r * scale), Math.round(g * scale), Math.round(b * scale)];
}

/**
 * Three display colours from RGBA pixels, the most present vivid hue first. Dark and grey
 * pixels do not count; a poster with almost none left gives a neutral light grey.
 */
export function posterPalette(pixels: ArrayLike<number>): [Rgb, Rgb, Rgb] {
  const bins: Bin[] = Array.from({ length: HUE_BINS }, () => ({ weight: 0, r: 0, g: 0, b: 0 }));
  let total = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const max = Math.max(r, g, b);
    const delta = max - Math.min(r, g, b);
    if (max < 40 || delta / max < 0.25) continue;
    const weight = (delta / max) * (max / 255);
    const bin = bins[Math.floor(hueOf(r, g, b, max, delta) * HUE_BINS) % HUE_BINS];
    bin.weight += weight;
    bin.r += r * weight;
    bin.g += g * weight;
    bin.b += b * weight;
    total += weight;
  }

  if (total < (pixels.length / 4) * MIN_COLORFUL_SHARE) return [NEUTRAL, NEUTRAL, NEUTRAL];

  const colors = bins
    .filter(bin => bin.weight > total * 0.05)
    .sort((a, b) => b.weight - a.weight)
    .map(bin => brighten([bin.r / bin.weight, bin.g / bin.weight, bin.b / bin.weight]));
  const first = colors[0] ?? NEUTRAL;
  return [first, colors[1] ?? first, colors[2] ?? first];
}
