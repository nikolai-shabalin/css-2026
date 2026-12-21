const deck = document.querySelector('.slides');
const stops = [...deck.querySelectorAll(':scope > section')].flatMap(slide => {
  const phases = [...slide.querySelectorAll(':scope > [data-slide-stop]')];
  return phases.length ? phases : [slide];
});
const stopIndices = new Map(stops.map((stop, index) => [stop, index]));

let current = 0;
let navigating = false;
const queuedSteps = [];

function goToNextStop() {
  while (!navigating && queuedSteps.length) {
    const next = stops[current + queuedSteps.shift()];
    if (!next) continue;

    navigating = true;
    next.scrollIntoView({ block: 'start', inline: 'nearest', container: 'nearest' });
  }
}

function step(direction) {
  queuedSteps.push(direction);
  goToNextStop();
}

deck.addEventListener('scrollsnapchange', event => {
  const stop = event.snapTargetBlock;
  const index = stopIndices.get(stop);
  if (index === undefined) return;

  current = index;
  if (stop.hasAttribute('data-slide-stop')) {
    stop.parentElement.dataset.phase = stop.dataset.slideStop;
  }
});

deck.addEventListener('scrollend', () => {
  navigating = false;
  goToNextStop();
});

let swipeStart;

deck.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch') return;
  if (!event.isPrimary) {
    swipeStart = undefined;
    return;
  }

  queuedSteps.length = 0;
  swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
});

deck.addEventListener('pointerup', event => {
  if (event.pointerId !== swipeStart?.id) return;

  const horizontal = swipeStart.x - event.clientX;
  const vertical = swipeStart.y - event.clientY;
  swipeStart = undefined;

  // Длина жеста не влияет на количество пройденных точек привязки.
  if (Math.abs(vertical) >= 36 && Math.abs(vertical) > Math.abs(horizontal)) {
    step(Math.sign(vertical));
  }
});

deck.addEventListener('pointercancel', event => {
  if (event.pointerId === swipeStart?.id) swipeStart = undefined;
});

const directions = new Map([
  ['ArrowDown', 1], ['PageDown', 1],
  ['ArrowUp', -1], ['PageUp', -1],
]);

document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  const target = event.target;
  if (target.isContentEditable || target.closest('input, textarea, select, video, audio')) return;

  let direction = directions.get(event.key);
  if (event.key === ' ' && !target.closest('button, a[href], summary')) {
    direction = event.shiftKey ? -1 : 1;
  }
  if (!direction) return;

  event.preventDefault();
  if (!event.repeat) step(direction);
});

let lastWheelTime = -Infinity;
let wheelDistance = 0;
let wheelAdvanced = false;

deck.addEventListener('wheel', event => {
  const { deltaMode, deltaX, deltaY } = event;
  if (event.ctrlKey || event.shiftKey || !deltaY || Math.abs(deltaX) > Math.abs(deltaY)) return;
  event.preventDefault();

  // Инерционные импульсы трекпада входят в тот же жест.
  if (event.timeStamp - lastWheelTime > 150) {
    wheelDistance = 0;
    wheelAdvanced = false;
  }
  lastWheelTime = event.timeStamp;
  if (wheelAdvanced) return;

  wheelDistance += deltaY * (deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : 16);
  if (Math.abs(wheelDistance) >= 12) {
    wheelAdvanced = true;
    step(Math.sign(wheelDistance));
  }
}, { passive: false });
