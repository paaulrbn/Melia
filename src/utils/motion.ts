/**
 * Timing of a motion token pair (`--x-dur`, `--x-ease`, variables.css), for Web Animations,
 * scaled like the CSS ones by --motion-scale. Null under reduced motion: no movement.
 */
export function motionTiming(name: string): KeyframeAnimationOptions | null {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const styles = getComputedStyle(document.documentElement);
  const read = (suffix: string) => styles.getPropertyValue(`--${name}-${suffix}`).trim();
  const scale = Number.parseFloat(styles.getPropertyValue('--motion-scale'));
  const raw = read('dur');
  const duration = Number.parseFloat(raw) * (raw.endsWith('ms') ? 1 : 1000) * (Number.isFinite(scale) ? scale : 1);
  return Number.isFinite(duration) ? { duration, easing: read('ease') || 'ease-out' } : null;
}
