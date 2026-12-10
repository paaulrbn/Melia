import { fetchPosterThumbnail } from '../services/tmdb';

const WIDTH = 24;
const HEIGHT = 36;

/**
 * Posters are grouped when they share the same base picture, even with another crop, text or
 * layout: their drawings match (correlation of the edges, 1 = identical) and their colours
 * overlap. Two rules, calibrated on the 147 posters of a real film: a clear drawing match needs
 * only the same general colours, a weaker one (strong crop or zoom) needs close palettes. The
 * thresholds are wide on purpose: losing a poster is preferred to showing a near-duplicate.
 */
const MATCH_EDGES = 0.5;
const MATCH_COLORS = 0.55;
const CROPPED_EDGES = 0.4;
const CROPPED_COLORS = 0.75;

const SCALES = [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
const STEPS = 9;
const REFERENCE_SCALE = 0.6;
const COLOR_BINS = 64;

export interface Thumbnail {
  /** Edge strength of a small blurred grayscale copy, WIDTH x HEIGHT: only the drawing, not the colours or the light */
  edges: Float32Array;
  /** Share of the pixels in each of 4 x 4 x 4 colour bins */
  colors: Float32Array;
}

/** Thumbnail from RGBA pixels of any size: grayscale, box-averaged, lightly blurred, then gradient magnitude; plus a colour histogram. */
export function thumbnailFromPixels(rgba: ArrayLike<number>, width: number, height: number): Thumbnail {
  const gray = new Float32Array(WIDTH * HEIGHT);
  const colors = new Float32Array(COLOR_BINS);
  const counts = new Float32Array(WIDTH * HEIGHT);
  for (let y = 0; y < height; y++) {
    const ty = Math.min(HEIGHT - 1, Math.floor((y * HEIGHT) / height));
    for (let x = 0; x < width; x++) {
      const tx = Math.min(WIDTH - 1, Math.floor((x * WIDTH) / width));
      const i = (y * width + x) * 4;
      colors[((rgba[i] >> 6) << 4) | ((rgba[i + 1] >> 6) << 2) | (rgba[i + 2] >> 6)] += 1 / (width * height);
      gray[ty * WIDTH + tx] += 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
      counts[ty * WIDTH + tx] += 1;
    }
  }
  for (let i = 0; i < gray.length; i++) gray[i] /= counts[i] || 1;

  const blurred = blur(gray);
  const edges = new Float32Array(WIDTH * HEIGHT);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const left = blurred[y * WIDTH + Math.max(x - 1, 0)];
      const right = blurred[y * WIDTH + Math.min(x + 1, WIDTH - 1)];
      const up = blurred[Math.max(y - 1, 0) * WIDTH + x];
      const down = blurred[Math.min(y + 1, HEIGHT - 1) * WIDTH + x];
      const dx = (right - left) / (x === 0 || x === WIDTH - 1 ? 1 : 2);
      const dy = (down - up) / (y === 0 || y === HEIGHT - 1 ? 1 : 2);
      edges[y * WIDTH + x] = Math.hypot(dx, dy);
    }
  }
  return { edges, colors };
}

/** [1 2 1] / 4 in both directions, edges replicated. */
function blur(source: Float32Array): Float32Array {
  const horizontal = new Float32Array(source.length);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const left = source[y * WIDTH + Math.max(x - 1, 0)];
      const right = source[y * WIDTH + Math.min(x + 1, WIDTH - 1)];
      horizontal[y * WIDTH + x] = (left + 2 * source[y * WIDTH + x] + right) / 4;
    }
  }
  const out = new Float32Array(source.length);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const up = horizontal[Math.max(y - 1, 0) * WIDTH + x];
      const down = horizontal[Math.min(y + 1, HEIGHT - 1) * WIDTH + x];
      out[y * WIDTH + x] = (up + 2 * horizontal[y * WIDTH + x] + down) / 4;
    }
  }
  return out;
}

function sample(source: Float32Array, scale: number, left: number, top: number, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  const spanX = WIDTH * scale - 1;
  const spanY = HEIGHT * scale - 1;
  for (let y = 0; y < height; y++) {
    const sy = top + (height > 1 ? (y * spanY) / (height - 1) : 0);
    const y0 = Math.max(0, Math.min(Math.floor(sy), HEIGHT - 2));
    const fy = sy - y0;
    for (let x = 0; x < width; x++) {
      const sx = left + (width > 1 ? (x * spanX) / (width - 1) : 0);
      const x0 = Math.max(0, Math.min(Math.floor(sx), WIDTH - 2));
      const fx = sx - x0;
      out[y * width + x] =
        source[y0 * WIDTH + x0] * (1 - fy) * (1 - fx) +
        source[(y0 + 1) * WIDTH + x0] * fy * (1 - fx) +
        source[y0 * WIDTH + x0 + 1] * (1 - fy) * fx +
        source[(y0 + 1) * WIDTH + x0 + 1] * fy * fx;
    }
  }
  return out;
}

/** Normalised correlation of two equal-size pixel sets. */
function correlation(a: Float32Array, b: Float32Array): number {
  let meanA = 0;
  let meanB = 0;
  for (let i = 0; i < a.length; i++) {
    meanA += a[i];
    meanB += b[i];
  }
  meanA /= a.length;
  meanB /= b.length;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    dot += da * db;
    normA += da * da;
    normB += db * db;
  }
  const norm = Math.sqrt(normA * normB);
  return norm === 0 ? 0 : dot / norm;
}

/** Best correlation of the centre of `a` with a window of `b` moved and zoomed over it. */
function bestMatch(a: Float32Array, b: Float32Array): number {
  const width = Math.round(WIDTH * REFERENCE_SCALE);
  const height = Math.round(HEIGHT * REFERENCE_SCALE);
  const reference = sample(a, REFERENCE_SCALE, WIDTH * 0.2, HEIGHT * 0.2, width, height);
  let best = -1;
  for (const scale of SCALES) {
    const maxX = Math.max(0, WIDTH * (1 - scale) - 1e-9);
    const maxY = Math.max(0, HEIGHT * (1 - scale) - 1e-9);
    for (let iy = 0; iy < STEPS; iy++) {
      for (let ix = 0; ix < STEPS; ix++) {
        const window = sample(b, scale, (maxX * ix) / (STEPS - 1), (maxY * iy) / (STEPS - 1), width, height);
        best = Math.max(best, correlation(reference, window));
      }
    }
  }
  return best;
}

/** 1 for identical drawings, near 0 for unrelated ones; tolerant to crop and zoom. */
export function similarity(a: Thumbnail, b: Thumbnail): number {
  return Math.max(bestMatch(a.edges, b.edges), bestMatch(b.edges, a.edges));
}

/** Share of the colours the two posters have in common (1 = same palette). */
export function colorOverlap(a: Thumbnail, b: Thumbnail): number {
  let overlap = 0;
  for (let i = 0; i < COLOR_BINS; i++) overlap += Math.min(a.colors[i], b.colors[i]);
  return overlap;
}

export function areSimilar(a: Thumbnail, b: Thumbnail): boolean {
  const colors = colorOverlap(a, b);
  if (colors < MATCH_COLORS) return false;
  const edges = similarity(a, b);
  return edges >= MATCH_EDGES || (colors >= CROPPED_COLORS && edges >= CROPPED_EDGES);
}

/**
 * Groups similar items. The list comes best first and each group starts with its best item. An
 * item without a thumbnail (image that failed to load) stands alone.
 */
export function groupSimilar<T>(items: readonly T[], thumbnailOf: (item: T) => Thumbnail | null): T[][] {
  const groups: { thumbnail: Thumbnail | null; items: T[] }[] = [];
  for (const item of items) {
    const thumbnail = thumbnailOf(item);
    const group =
      thumbnail && groups.find(g => g.thumbnail !== null && areSimilar(g.thumbnail, thumbnail));
    if (group) group.items.push(item);
    else groups.push({ thumbnail, items: [item] });
  }
  return groups.map(g => g.items);
}

const cache = new Map<string, Promise<Thumbnail | null>>();

async function computeThumbnail(path: string): Promise<Thumbnail | null> {
  const bitmap = await fetchPosterThumbnail(path);
  if (!bitmap) return null;
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(bitmap, 0, 0);
  const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
  bitmap.close();
  return thumbnailFromPixels(data, width, height);
}

/** Thumbnail of a TMDB poster, computed once per path. */
export function posterThumbnail(path: string): Promise<Thumbnail | null> {
  let thumbnail = cache.get(path);
  if (!thumbnail) {
    thumbnail = computeThumbnail(path);
    cache.set(path, thumbnail);
  }
  return thumbnail;
}
