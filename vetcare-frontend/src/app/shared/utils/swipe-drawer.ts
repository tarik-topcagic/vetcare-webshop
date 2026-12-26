import { ScrollLockService } from './scroll-lock';

export interface SwipeDrawerOptions {
  side: 'left' | 'right';
  enabled: () => boolean;
  isOpen: () => boolean;
  canOpen: () => boolean;
  root: () => HTMLElement | null;
  open: () => void;
  close: () => void;
  onEdgeTouch?: () => void;
  ignore?: string;
}

interface Parts {
  root: HTMLElement;
  panel: HTMLElement;
  scrim: HTMLElement;
  width: number;
}

interface Gesture {
  id: number;
  startX: number;
  startY: number;
  wasOpen: boolean;
  parts: Parts | null;
  offset: number;
  samples: Array<[number, number]>;
}

export const SWIPE_EDGE = 24;
const LOCK_DISTANCE = 10;
const COMMIT_RATIO = 0.35;
const FLICK_VELOCITY = 0.4;
const VELOCITY_WINDOW = 100;
const SETTLE_MAX_FRAMES = 12;
const IGNORE = 'input, textarea, select, [contenteditable="true"]';

export function createSwipeDrawer(options: SwipeDrawerOptions, scrollLock: ScrollLockService): () => void {
  const sign = options.side === 'left' ? -1 : 1;
  const ignore = options.ignore ? `${IGNORE}, ${options.ignore}` : IGNORE;
  let gesture: Gesture | null = null;
  let frame = 0;

  const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;
  const findTouch = (list: TouchList, id: number) => Array.from(list).find((t) => t.identifier === id) ?? null;

  const measure = (): Parts | null => {
    const root = options.root();
    const panel = root?.querySelector<HTMLElement>('.panel');
    const scrim = root?.querySelector<HTMLElement>('.scrim');
    if (!root || !panel || !scrim) return null;
    const width = panel.getBoundingClientRect().width;
    return width > 0 ? { root, panel, scrim, width } : null;
  };

  const setInline = (parts: Parts, dragging: boolean) => {
    const value = dragging ? 'none' : '';
    parts.root.style.transition = value;
    parts.panel.style.transition = value;
    parts.scrim.style.transition = value;
    parts.root.style.visibility = dragging ? 'visible' : '';
    if (!dragging) {
      parts.panel.style.transform = '';
      parts.scrim.style.opacity = '';
    }
  };

  const apply = (current: Gesture) => {
    if (!current.parts) return;
    const { panel, scrim, width } = current.parts;
    panel.style.transform = `translate3d(${current.offset}px, 0, 0)`;
    scrim.style.opacity = String(1 - Math.abs(current.offset) / width);
  };

  const paint = () => {
    frame = 0;
    if (gesture) apply(gesture);
  };

  const detach = () => {
    document.removeEventListener('touchmove', onMove);
    document.removeEventListener('touchend', onEnd);
    document.removeEventListener('touchcancel', onCancel);
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const settle = (current: Gesture, target: boolean) => {
    const parts = current.parts!;
    let frames = 0;
    const release = () => {
      if (parts.root.classList.contains('open') !== target && ++frames < SETTLE_MAX_FRAMES) {
        requestAnimationFrame(release);
        return;
      }
      setInline(parts, false);
      scrollLock.unlock(current);
    };
    requestAnimationFrame(release);
  };

  const finish = (commit: boolean) => {
    const current = gesture;
    gesture = null;
    detach();
    if (!current?.parts) return;
    apply(current);
    let target = current.wasOpen;
    if (commit) {
      const progress = 1 - Math.abs(current.offset) / current.parts.width;
      const [first, last] = [current.samples[0], current.samples[current.samples.length - 1]];
      const elapsed = last && first ? last[0] - first[0] : 0;
      const velocity = elapsed > 0 ? (-sign * (last[1] - first[1])) / elapsed : 0;
      target = Math.abs(velocity) > FLICK_VELOCITY
        ? velocity > 0
        : progress > (current.wasOpen ? 1 - COMMIT_RATIO : COMMIT_RATIO);
      if (target !== current.wasOpen) {
        if (target) options.open();
        else options.close();
      }
    }
    settle(current, target);
  };

  const onMove = (event: TouchEvent) => {
    const current = gesture;
    if (!current) return;
    if (event.touches.length > 1) {
      finish(false);
      return;
    }
    const touch = findTouch(event.changedTouches, current.id);
    if (!touch) return;
    const dx = touch.clientX - current.startX;
    const dy = touch.clientY - current.startY;

    if (!current.parts) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < LOCK_DISTANCE) return;
      const towardOpen = -sign * dx > 0;
      if (Math.abs(dy) >= Math.abs(dx) || (!current.wasOpen && !towardOpen)) {
        gesture = null;
        detach();
        return;
      }
      const parts = measure();
      if (!parts) return;
      current.parts = parts;
      scrollLock.lock(current);
      setInline(parts, true);
    }

    if (event.cancelable) event.preventDefault();
    const { width } = current.parts;
    const base = current.wasOpen ? 0 : sign * width;
    current.offset = Math.min(Math.max(base + dx, Math.min(0, sign * width)), Math.max(0, sign * width));
    current.samples.push([event.timeStamp, touch.clientX]);
    while (current.samples.length > 2 && event.timeStamp - current.samples[0][0] > VELOCITY_WINDOW) {
      current.samples.shift();
    }
    if (!frame) frame = requestAnimationFrame(paint);
  };

  const onEnd = (event: TouchEvent) => {
    if (gesture && findTouch(event.changedTouches, gesture.id)) finish(true);
  };

  const onCancel = () => finish(false);

  const onStart = (event: TouchEvent) => {
    if (gesture || event.touches.length !== 1 || !options.enabled() || zoomed()) return;
    const touch = event.touches[0];
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest(ignore)) return;
    const wasOpen = options.isOpen();
    if (wasOpen) {
      if (!options.root()?.contains(target)) return;
    } else {
      const inEdge = sign < 0 ? touch.clientX <= SWIPE_EDGE : touch.clientX >= window.innerWidth - SWIPE_EDGE;
      if (!inEdge || !options.canOpen()) return;
      options.onEdgeTouch?.();
    }
    gesture = {
      id: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      wasOpen,
      parts: null,
      offset: 0,
      samples: [[event.timeStamp, touch.clientX]],
    };
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd);
    document.addEventListener('touchcancel', onCancel);
  };

  document.addEventListener('touchstart', onStart, { passive: true });

  return () => {
    document.removeEventListener('touchstart', onStart);
    if (gesture) finish(false);
  };
}
