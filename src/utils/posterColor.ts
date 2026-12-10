export type Rgb = readonly [number, number, number];

const toLinear = (channel: number): number => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const fromLinear = (value: number): number => {
  const c = Math.min(1, Math.max(0, value));
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
};

function toOklab([r, g, b]: Rgb): [number, number, number] {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([L, a, b]: readonly [number, number, number]): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/**
 * Colour `t` of the way from one colour to another, in OKLab: a straight line there goes
 * from one to the other without detouring through muddy or foreign hues, as RGB does.
 */
export function mixColors(from: Rgb, to: Rgb, t: number): Rgb {
  const a = toOklab(from);
  const b = toOklab(to);
  return fromOklab([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
}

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
