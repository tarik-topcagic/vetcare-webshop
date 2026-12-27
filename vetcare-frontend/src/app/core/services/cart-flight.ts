export interface FlightRequest {
  source: Element | null;
  imageUrl: string | null;
  onArrive: () => void;
}

interface Point {
  x: number;
  y: number;
}

const DURATION_MS = 550;
const BUMP_MS = 300;
const MAX_FLIGHTS = 3;
const END_WIDTH = 40;
const STEPS = 24;
const FADE_FROM = 2 / 3;
const ARC_RATIO = 0.18;
const ARC_MAX = 140;
const TARGET_SELECTOR = '[data-cart-target]';

const flights = new Set<Animation>();
let bumpAnimation: Animation | null = null;

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) for (const flight of [...flights]) flight.cancel();
  });
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const easeInOutCubic =(t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function isVisible(rect: DOMRect): boolean {
  return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth;
}

function findTarget(): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(TARGET_SELECTOR)) {
    if (isVisible(el.getBoundingClientRect()) && getComputedStyle(el).visibility !== 'hidden') return el;
  }
  return null;
}

function sourceImage(source: Element | null): HTMLImageElement | null {
  if (!source) return null;
  return source instanceof HTMLImageElement ? source : source.querySelector('img');
}

function flightSrc(image: HTMLImageElement, imageUrl: string): string {
  const shown = image.currentSrc || image.src;
  const wanted = new URL(imageUrl, document.baseURI).href;
  if (wanted === shown) return shown;
  const probe = new Image();
  probe.src = wanted;
  return probe.complete && probe.naturalWidth > 0 ? wanted : shown;
}

function bump(target: HTMLElement): void {
  if (!isVisible(target.getBoundingClientRect())) return;
  const current = bumpAnimation ? getComputedStyle(target).transform : 'none';
  bumpAnimation?.cancel();
  const animation = target.animate(
    [
      { transform: current === 'none' ? 'scale(1)' : current },
      { transform: 'scale(1.14)', offset: 0.35 },
      { transform: 'scale(1)' },
    ],
    { duration: BUMP_MS, easing: 'ease-out' },
  );
  bumpAnimation = animation;
  animation.onfinish = () => {
    if (bumpAnimation === animation) bumpAnimation = null;
  };
}

function keyframes(from: DOMRect, to: DOMRect, endScale: number): Keyframe[] {
  const start: Point = { x: from.left, y: from.top };
  const end: Point = {
    x: to.left + to.width / 2 - (from.width * endScale) / 2,
    y: to.top + to.height / 2 - (from.height * endScale) / 2,
  };
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy) || 1;
  const sign = dx >= 0 ? 1 : -1;
  const lift = Math.min(length * ARC_RATIO, ARC_MAX);
  const control: Point = {
    x: clamp((start.x + end.x) / 2 + (dy / length) * lift * sign, Math.min(start.x, end.x, 0), Math.max(start.x, end.x, window.innerWidth - from.width)),
    y: Math.max((start.y + end.y) / 2 - (dx / length) * lift * sign, Math.min(start.y, end.y, 0)),
  };
  const frames: Keyframe[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const e = easeInOutCubic(t);
    const u = 1 - e;
    const x = u * u * start.x + 2 * u * e * control.x + e * e * end.x;
    const y = u * u * start.y + 2 * u * e * control.y + e * e * end.y;
    const scale = 1 + (endScale - 1) * e;
    frames.push({
      offset: t,
      transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(4)})`,
      opacity: t <= FADE_FROM ? 1 : Math.max(0, 1 - (t - FADE_FROM) / (1 - FADE_FROM)),
    });
  }
  return frames;
}

export function flyToCart(request: FlightRequest): void {
  const target = findTarget();
  if (!target) {
    request.onArrive();
    return;
  }
  const image = sourceImage(request.source);
  const from = image?.getBoundingClientRect();
  if (!image || !request.imageUrl || !(image.currentSrc || image.src) || !from || !isVisible(from) || flights.size >= MAX_FLIGHTS) {
    request.onArrive();
    bump(target);
    return;
  }

  const clone = document.createElement('img');
  clone.src = flightSrc(image, request.imageUrl);
  clone.alt = '';
  clone.setAttribute('aria-hidden', 'true');
  clone.draggable = false;
  Object.assign(clone.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    width: `${from.width}px`,
    height: `${from.height}px`,
    margin: '0',
    objectFit: getComputedStyle(image).objectFit,
    transformOrigin: '0 0',
    transform: `translate(${from.left}px, ${from.top}px)`,
    pointerEvents: 'none',
    zIndex: '98',
    willChange: 'transform, opacity',
  });
  document.body.appendChild(clone);

  const animation = clone.animate(keyframes(from, target.getBoundingClientRect(), END_WIDTH / from.width), {
    duration: DURATION_MS,
    easing: 'linear',
    fill: 'forwards',
  });
  flights.add(animation);
  let done = false;
  const finish = (arrived: boolean) => {
    if (done) return;
    done = true;
    flights.delete(animation);
    clone.remove();
    request.onArrive();
    if (arrived) bump(target);
  };
  animation.onfinish = () => finish(true);
  animation.oncancel = () => finish(false);
}
