const deck = document.querySelector('.slides');
const slides = [...deck.querySelectorAll(':scope > section')];
const overview = document.querySelector('#open-index');
const fullscreen = document.querySelector('#fullscreen');
const baseline = document.querySelector('#baseline');

const firstStops = [];
const stops = [];
for (const [slideIndex, slide] of slides.entries()) {
  firstStops.push(stops.length);
  const phaseStops = [...slide.querySelectorAll(':scope > [data-slide-stop]')];
  for (const element of phaseStops.length ? phaseStops : [slide]) {
    stops.push({ element, slideIndex });
  }
}

const dialog = document.querySelector('.slide-index');
const list = dialog.querySelector('ol');
const links = slides.map((slide, index) => {
  const heading = slide.querySelector('h1, h2');
  const link = document.createElement('a');
  link.href = '#' + slide.id;
  link.textContent = slide.dataset.title || heading.textContent;
  link.addEventListener('click', event => {
    event.preventDefault();
    dialog.close();
    goTo(firstStops[index], 'instant');
  });
  const item = document.createElement('li');
  item.append(link);
  list.append(item);
  return link;
});

let current = -1;
let currentStop = 0;
let destination = null;

function select(slideIndex) {
  if (slideIndex === current) return;
  current = slideIndex;
  for (const [index, item] of slides.entries()) {
    const active = index === current;
    item.classList.toggle('is-current', active);
    item.inert = !active;
    if (active) links[index].setAttribute('aria-current', 'page');
    else links[index].removeAttribute('aria-current');
  }

  const url = new URL(location.href);
  const pageNumber = String(current + 1);
  if (url.hash && indexFromHash() !== current) url.hash = '';
  if (url.searchParams.get('pageNumber') !== pageNumber) url.searchParams.set('pageNumber', pageNumber);
  if (url.href !== location.href) {
    history.replaceState(history.state, '', url);
  }
}

function goTo(index, behavior = 'auto') {
  const target = Math.max(0, Math.min(index, stops.length - 1));
  destination = target === currentStop ? null : target;
  const stop = stops[target];
  if (stop.slideIndex === current) showPhase(stop.element);
  stop.element.scrollIntoView({ block: 'start', behavior });
}

function step(direction) {
  goTo((destination ?? currentStop) + direction);
}

function showPhase(element) {
  const phase = element?.dataset.slideStop;
  if (phase !== undefined && phase !== baseline.dataset.phase) baseline.dataset.phase = phase;
}

function handleSnapChange(event) {
  const index = stops.findIndex(({ element }) => element === event.snapTargetBlock);
  if (index < 0) return;
  currentStop = index;
  showPhase(stops[index].element);
  select(stops[index].slideIndex);
  if (currentStop === destination) destination = null;
}
deck.addEventListener('scrollsnapchanging', event => {
  if (destination === null && baseline.classList.contains('is-current')) showPhase(event.snapTargetBlock);
});
deck.addEventListener('touchstart', () => { destination = null; }, { passive: true });

overview.addEventListener('click', () => {
  dialog.showModal();
  links[current].focus();
});
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});

const keys = new Map([['ArrowDown', 1], ['PageDown', 1], ['ArrowUp', -1], ['PageUp', -1]]);
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target.isContentEditable || event.target.closest('input, textarea, select')) return;
  if (event.code === 'KeyF' && document.fullscreenEnabled) {
    event.preventDefault();
    if (!event.repeat) toggleFullscreen();
    return;
  }
  if (dialog.open) return;
  let direction = keys.get(event.key);
  if (event.key === ' ' && !event.target.closest('button, a')) direction = event.shiftKey ? -1 : 1;
  if (!direction) return;
  event.preventDefault();
  if (!event.repeat) step(direction);
});

// Хвост инерции трекпада относится к тому же жесту, что и первый импульс.
let lastWheel = -Infinity;
let wheelDistance = 0;
let wheelTaken = false;
deck.addEventListener('wheel', event => {
  if (event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
  event.preventDefault();
  if (event.timeStamp - lastWheel > 150 || Math.sign(event.deltaY) !== Math.sign(wheelDistance)) {
    wheelDistance = 0;
    wheelTaken = false;
  }
  lastWheel = event.timeStamp;
  const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 :
    event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? window.innerHeight : 1;
  wheelDistance += event.deltaY * unit;
  if (!wheelTaken && Math.abs(wheelDistance) >= 12) {
    wheelTaken = true;
    step(Math.sign(wheelDistance));
  }
}, { passive: false });

fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.addEventListener('click', toggleFullscreen);

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    // Среда показа может запретить полноэкранный режим (например, во фрейме).
    fullscreen.hidden = true;
  }
}

function indexFromHash() {
  const anchor = document.getElementById(location.hash.slice(1));
  return slides.findIndex(slide => slide.contains(anchor));
}

window.addEventListener('hashchange', () => {
  const index = indexFromHash();
  if (index >= 0) goTo(firstStops[index], 'instant');
});

history.scrollRestoration = 'manual';
const pageNumber = Number(new URLSearchParams(location.search).get('pageNumber'));
const initialIndex = Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= slides.length
  ? pageNumber - 1
  : Math.max(0, indexFromHash());
currentStop = firstStops[initialIndex];
select(initialIndex);
goTo(currentStop, 'instant');

// Первое событие привязки может относиться к позиции до восстановления слайда.
requestAnimationFrame(() => deck.addEventListener('scrollsnapchange', handleSnapChange));

// Демонстрация пользовательского состояния на слайде :state().
customElements.define('status-lamp', class extends HTMLElement {
  #internals = this.attachInternals();

  connectedCallback() {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', 'Готовность компонента');
    this.replaceChildren(button);

    const setReady = ready => {
      if (ready) this.#internals.states.add('ready');
      else this.#internals.states.delete('ready');
      button.textContent = ready ? 'Готово' : 'Ожидание';
      button.setAttribute('aria-pressed', String(ready));
    };

    setReady(this.hasAttribute('data-ready'));
    button.addEventListener('click', () => setReady(!this.#internals.states.has('ready')));
  }
});
