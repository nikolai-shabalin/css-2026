const wallpaper = document.querySelector('.wallpaper');
const deck = document.querySelector('.slides');
const slides = [...deck.querySelectorAll(':scope > section')];
const slideStops = slides.map(slide => {
  const phases = [...slide.querySelectorAll(':scope > [data-slide-stop]')];
  return phases.length ? phases : [slide];
});
const stops = slideStops.flat();
const stopIndices = new Map(stops.map((stop, index) => [stop, index]));

const contents = document.querySelector('#slide-contents');
const contentsList = contents.querySelector('ol');
const contentsButtons = slides.map((slide, index) => {
  const item = document.createElement('li');
  const button = document.createElement('button');
  const heading = document.getElementById(slide.getAttribute('aria-labelledby')) ?? slide.querySelector('h1, h2');

  button.type = 'button';
  button.textContent = slide.getAttribute('aria-label') || heading?.textContent.trim() || `Слайд ${index + 1}`;
  button.addEventListener('click', () => {
    contents.close();
    goToSlide(index);
  });
  item.append(button);
  contentsList.append(item);
  return button;
});

const useFragment = location.protocol === 'file:';

let current = 0;
let currentSlideIndex = -1;
let navigating = false;
let wallpaperHue = Math.random() * 360;
const queuedSteps = [];

function updateWallpaper() {
  // Соседние палитры заметно отличаются по основному оттенку.
  wallpaperHue = (wallpaperHue + 65 + Math.random() * 230) % 360;
  const direction = Math.random() * 2 * Math.PI;
  const gradients = Array.from({ length: 3 }, (_, index) => {
    const angle = direction + index * 2 * Math.PI / 3;
    const radius = 23 + Math.random() * 12;
    const x = 50 + Math.cos(angle) * radius;
    const y = 50 + Math.sin(angle) * radius;
    const hue = (wallpaperHue + index * 75 + Math.random() * 40) % 360;
    const lightness = 82 + Math.random() * 6;
    return `radial-gradient(ellipse at ${x}% ${y}%, oklch(${lightness}% .11 ${hue}), transparent 56%)`;
  });

  const layer = document.createElement('span');
  layer.className = 'wallpaper__layer';
  layer.style.setProperty('--wallpaper-hue', wallpaperHue);
  layer.style.setProperty('--wallpaper-gradients', gradients.join(', '));
  layer.style.setProperty('--wallpaper-drift', `${Math.cos(direction) * 11}%, ${Math.sin(direction) * 11}%`);
  layer.style.setProperty('--wallpaper-drift-duration', `${8 + Math.random() * 6}s`);
  layer.addEventListener('animationend', () => {
    // При быстрых переходах новый слой проявляется поверх видимой смеси цветов.
    while (layer.previousElementSibling) layer.previousElementSibling.remove();
  }, { once: true });
  wallpaper.append(layer);
}

function slideParams(url) {
  // У локального файла History API разрешает менять только фрагмент URL.
  return useFragment ? new URLSearchParams(url.hash.slice(1)) : url.searchParams;
}

function updateSlideAddress(index) {
  const url = new URL(location.href);
  const params = slideParams(url);
  const number = String(index + 1);
  if (params.get('currentSlide') === number) return;

  params.set('currentSlide', number);
  if (useFragment) url.hash = params.toString();
  history.replaceState(history.state, '', url);
}

function goToSlide(index) {
  const firstStop = slideStops[index][0];
  queuedSteps.length = 0;
  navigating = false;
  firstStop.scrollIntoView({ block: 'start', inline: 'nearest', container: 'nearest', behavior: 'instant' });
  activateStop(firstStop);
}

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

function activateStop(stop) {
  const index = stopIndices.get(stop);
  if (index === undefined) return;

  current = index;
  const slideIndex = slides.indexOf(stop.closest('section'));
  if (slideIndex !== currentSlideIndex) {
    contentsButtons[currentSlideIndex]?.removeAttribute('aria-current');
    currentSlideIndex = slideIndex;
    contentsButtons[slideIndex].setAttribute('aria-current', 'location');
    updateSlideAddress(slideIndex);
    updateWallpaper();
  }

  if (stop.hasAttribute('data-slide-stop')) {
    stop.parentElement.dataset.phase = stop.dataset.slideStop;
    const visibilityDemo = stop.parentElement.querySelector('[data-visibility-demo]');
    if (visibilityDemo) {
      const notice = visibilityDemo.querySelector('[data-visibility-target]');
      const result = visibilityDemo.querySelector('output');
      const options = visibilityDemo.hasAttribute('data-check-opacity') ? { opacityProperty: true } : undefined;
      const visible = notice.checkVisibility(options);

      result.value = String(visible);
      result.classList.toggle('visibility-demo__result--false', !visible);
    }

    if (stop.dataset.exampleCurrent) {
      const item = document.getElementById(stop.dataset.exampleCurrent);
      const demo = item.closest('[data-demo-current]');
      const previous = demo.querySelector('[aria-current]');
      if (previous !== item) {
        previous?.removeAttribute('aria-current');
        item.setAttribute('aria-current', demo.dataset.demoCurrent);
      }
    }
  }
}

deck.addEventListener('scrollsnapchange', event => {
  if (currentSlideIndex !== -1) activateStop(event.snapTargetBlock);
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
  ['ArrowDown', 1], ['ArrowRight', 1], ['PageDown', 1],
  ['ArrowUp', -1], ['ArrowLeft', -1], ['PageUp', -1],
]);

document.addEventListener('keydown', event => {
  if (contents.open || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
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

document.querySelector('#open-slide-contents').addEventListener('click', () => {
  queuedSteps.length = 0;
  contents.showModal();
  contentsButtons[currentSlideIndex]?.focus();
});

const fullscreenButton = document.querySelector('#toggle-fullscreen');
fullscreenButton.hidden = !document.fullscreenEnabled;

fullscreenButton.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await document.documentElement.requestFullscreen();
    }
  } catch (error) {
    console.warn('Не удалось переключить полноэкранный режим', error);
  }
});

document.addEventListener('fullscreenchange', () => {
  fullscreenButton.setAttribute('aria-pressed', String(Boolean(document.fullscreenElement)));
});

history.scrollRestoration = 'manual';
const initialUrl = new URL(location.href);
const initialNumber = Number(slideParams(initialUrl).get('currentSlide') ?? initialUrl.searchParams.get('currentSlide'));
const initialIndex = Number.isInteger(initialNumber) && initialNumber >= 1 && initialNumber <= slides.length
  ? initialNumber - 1
  : 0;

// Восстанавливаем слайд после начальной привязки и перехода браузера к якорю.
const restoreSlide = () => requestAnimationFrame(() => goToSlide(initialIndex));
if (document.readyState === 'complete') {
  restoreSlide();
} else {
  window.addEventListener('pageshow', restoreSlide, { once: true });
}
