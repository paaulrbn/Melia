import { useEffect, useRef, useState } from 'react';
import { posterPalette, type Rgb } from '../utils/posterColor';

const RESET_DELAY_MS = 180;
const FADE_MS = 450;
const SAMPLE_WIDTH = 24;
const SAMPLE_HEIGHT = 36;

const cache = new Map<string, Promise<Rgb[] | null>>();

function readPalette(url: string): Promise<Rgb[] | null> {
  let palette = cache.get(url);
  if (!palette) {
    palette = new Promise(resolve => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = SAMPLE_WIDTH;
        canvas.height = SAMPLE_HEIGHT;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return resolve(null);
        context.drawImage(image, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
        resolve(posterPalette(context.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT).data));
      };
      image.onerror = () => {
        cache.delete(url);
        resolve(null);
      };
      // Its own small file: the card's copy was fetched without CORS and cannot be read
      image.src = url.replace('/t/p/w500/', '/t/p/w92/');
    });
    cache.set(url, palette);
  }
  return palette;
}

/** Colours of the poster under the pointer or the keyboard focus (`data-poster`), else null. */
export function usePosterColors(): Rgb[] | null {
  const [colors, setColors] = useState<Rgb[] | null>(null);

  useEffect(() => {
    let current: string | null = null;
    let timer = 0;

    const aim = (url: string | null) => {
      window.clearTimeout(timer);
      if (url === current) return;
      if (url === null) {
        // Crossing the gap between two cards must not flash the resting colours
        timer = window.setTimeout(() => {
          current = null;
          setColors(null);
        }, RESET_DELAY_MS);
        return;
      }
      current = url;
      void readPalette(url).then(palette => {
        if (current === url) setColors(palette);
      });
    };

    const onTarget = (event: Event) => {
      const card = event.target instanceof Element ? event.target.closest('[data-poster]') : null;
      aim(card?.getAttribute('data-poster') ?? null);
    };
    const onLeave = () => aim(null);

    document.addEventListener('pointerover', onTarget);
    document.addEventListener('focusin', onTarget);
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      window.clearTimeout(timer);
      current = null;
      document.removeEventListener('pointerover', onTarget);
      document.removeEventListener('focusin', onTarget);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return colors;
}

/** Fades from the colours on screen to `target` (same length); at once with reduced motion. */
export function useFadedColors(target: readonly Rgb[]): readonly Rgb[] {
  const [colors, setColors] = useState(target);
  const shownRef = useRef(target);
  const key = target.join(';');
  const targetRef = useRef(target);
  targetRef.current = target;

  useEffect(() => {
    const from = shownRef.current;
    const to = targetRef.current;
    const isInstant =
      from.length !== to.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = isInstant ? 1 : Math.min(1, Math.max(0, (now - start) / FADE_MS));
      const next: Rgb[] = to.map((color, i) => {
        const origin = from[i] ?? color;
        return [
          Math.round(origin[0] + (color[0] - origin[0]) * t),
          Math.round(origin[1] + (color[1] - origin[1]) * t),
          Math.round(origin[2] + (color[2] - origin[2]) * t),
        ];
      });
      shownRef.current = next;
      setColors(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key]);

  return colors;
}
