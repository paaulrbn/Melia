import { useEffect, useState } from 'react';
import type { BackdropChoice } from '../../hooks/useBackdrop';
import { useFadedColors, usePosterColors } from '../../hooks/usePosterColors';
import type { Rgb } from '../../utils/posterColor';
import Lightfall from './Lightfall';
import MetaBalls from './MetaBalls';
import PatternWaves from './PatternWaves';
import Prism from './Prism';

const LAYER =
  'pointer-events-none [grid-area:1/1] -z-10 min-h-0 min-w-0 overflow-hidden ' +
  'transition-opacity duration-500 ease-out motion-reduce:transition-none';

/** Streak colours, then the glow at the top. */
const LIGHTFALL_REST: readonly Rgb[] = [
  [166, 200, 255],
  [82, 39, 255],
  [255, 159, 252],
  [10, 41, 255],
];

const PRISM_STOPS = 8;

/** The prism's own rainbow written as a palette, so that it can fade to a poster's colours. */
const PRISM_REST: readonly Rgb[] = Array.from({ length: PRISM_STOPS }, (_, i) => {
  const channel = (shift: number) =>
    Math.round(127.5 * (1 + Math.cos((i / PRISM_STOPS) * Math.PI * 2 + shift)));
  return [channel(0), channel(1), channel(2)];
});

const REST: Record<Exclude<BackdropChoice, 'none'>, readonly Rgb[]> = {
  lightfall: LIGHTFALL_REST,
  prism: PRISM_REST,
  waves: [[166, 200, 255]],
  metaballs: [
    [196, 202, 216],
    [136, 146, 170],
  ],
};

function toCss([r, g, b]: Rgb): string {
  return `rgb(${r} ${g} ${b})`;
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}

function useWindowFocus(): boolean {
  const [isFocused, setIsFocused] = useState(() => document.hasFocus());
  useEffect(() => {
    const update = () => setIsFocused(document.hasFocus());
    window.addEventListener('focus', update);
    window.addEventListener('blur', update);
    return () => {
      window.removeEventListener('focus', update);
      window.removeEventListener('blur', update);
    };
  }, []);
  return isFocused;
}

type BackdropProps = Readonly<{
  choice: Exclude<BackdropChoice, 'none'>;
  isHidden: boolean;
}>;

function Backdrop({ choice, isHidden }: BackdropProps) {
  const isFocused = useWindowFocus();
  const isPaused = !isFocused || isHidden;
  const poster = usePosterColors();

  let target = REST[choice];
  if (poster) {
    target = target.map((_, i) =>
      choice === 'prism' ? poster[Math.floor((i * 3) / PRISM_STOPS)] : poster[i % 3]
    );
  }
  const faded = useFadedColors(target);
  const colors = faded.map(toCss);

  // Blurred backgrounds are fainter than the other two: they get a stronger layer
  let opacity = poster ? 'opacity-60' : 'opacity-35';
  if (choice === 'waves') opacity = poster ? 'opacity-100' : 'opacity-70';
  // Same layer with or without a poster: a jump in opacity on top of the colour change flashes
  if (choice === 'metaballs') opacity = 'opacity-40';
  if (isHidden) opacity = 'opacity-0';

  return (
    <div className={`${LAYER} ${opacity}`} aria-hidden="true">
      {choice === 'metaballs' && (
        <MetaBalls
          className="scale-125 blur-[72px] saturate-150"
          color={toHex(faded[0])}
          cursorBallColor={toHex(faded[1])}
          variant="solid"
          motion="lava"
          speed={0.05}
          ballCount={12}
          animationSize={18}
          enableTransparency
          enableMouseInteraction={false}
          clickBurst={false}
          intro={false}
          dpr={1}
          paused={isPaused}
        />
      )}
      {choice === 'waves' && (
        <PatternWaves
          className="scale-110 blur-[14px] saturate-150"
          color={colors[0]}
          // Not quite transparent: over a fully clear one, a dark colour switches to ink rendering
          backgroundColor="rgba(0, 0, 0, 0.03)"
          speed={0.12}
          intro={false}
          interactive={false}
          paused={isPaused}
        />
      )}
      {choice === 'lightfall' && (
        <Lightfall
          colors={colors.slice(0, 3)}
          backgroundColor={colors[3]}
          dpr={1}
          speed={0.12}
          intro={false}
          mouseInteraction={false}
          holdToWarp={false}
          paused={isPaused}
        />
      )}
      {choice === 'prism' && (
        <Prism colors={colors} dpr={1} scale={2.2} timeScale={0.2} interactive={false} paused={isPaused} />
      )}
    </div>
  );
}

type AnimatedBackdropProps = Readonly<{ choice: BackdropChoice; isHidden: boolean }>;

export function AnimatedBackdrop({ choice, isHidden }: AnimatedBackdropProps) {
  // A new one per background: each has its own number of colours
  return choice === 'none' ? null : <Backdrop key={choice} choice={choice} isHidden={isHidden} />;
}
