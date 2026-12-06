const deck = document.querySelector('.slides');
const slides = [...deck.querySelectorAll(':scope > section')];
const overview = document.querySelector('#open-index');
const fullscreen = document.querySelector('#fullscreen');

const cssTokens = [
  /(?<comment>\/\*[\s\S]*?\*\/)/,
  /(?<string>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/,
  /(?<atrule>@[\w-]+)/,
  /(?<=^|[{};])\s*(?<selector>[^@\s{};/][^{};]*?)(?=\s*\{)/,
  /(?<property>[-\w]+)(?=\s*:)/,
  /(?<function>[-\w]+)(?=\()/,
  /(?<number>#[\da-fA-F]{3,8}\b|(?<![\w-])[+-]?(?:\d*\.\d+|\d+)(?:[a-zA-Z]+|%)?)/,
];
const cssSyntax = new RegExp(cssTokens.map(token => token.source).join('|'), 'g');
const htmlSyntax = /(?<comment><!--[\s\S]*?-->)|(?<tag><\/?[a-zA-Z][\w:-]*(?:"[^"]*"|'[^']*'|[^<>"'])*>)|(?<entity>&(?:#\d+|#x[\da-f]+|[a-z][\da-z]+);)/gi;
const htmlTagSyntax = /(?<string>"[^"]*"|'[^']*')|(?<attribute>[\w:-]+)(?=\s*=)/g;

function highlightSyntax(source, syntax, language) {
  const highlighted = document.createDocumentFragment();
  let offset = 0;
  for (const match of source.matchAll(syntax)) {
    const [type, token] = Object.entries(match.groups).find(([, value]) => value !== undefined);
    const start = match.index + match[0].length - token.length;
    const span = document.createElement('span');
    span.className = language + '-' + type;
    if (type === 'tag') span.append(highlightSyntax(token, htmlTagSyntax, language));
    else span.textContent = token;
    highlighted.append(source.slice(offset, start), span);
    offset = start + token.length;
  }
  highlighted.append(source.slice(offset));
  return highlighted;
}

for (const code of deck.querySelectorAll('.lesson-rule pre > code')) {
  const isHTML = code.classList.contains('language-html');
  const syntax = isHTML ? htmlSyntax : cssSyntax;
  const language = isHTML ? 'html' : 'css';
  for (const node of [...code.childNodes]) {
    if (node.nodeType === Node.TEXT_NODE) {
      node.replaceWith(highlightSyntax(node.data, syntax, language));
    }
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
    goTo(index, 'instant');
  });
  const item = document.createElement('li');
  item.append(link);
  list.append(item);
  return link;
});

let current = 0;
let destination = null;

function select(slide) {
  current = slides.indexOf(slide);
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
  const target = Math.max(0, Math.min(index, slides.length - 1));
  destination = target === current ? null : target;
  slides[target].scrollIntoView({ block: 'start', behavior });
}

function step(direction) {
  goTo((destination ?? current) + direction);
}

function handleSnapChange(event) {
  if (!event.snapTargetBlock) return;
  select(event.snapTargetBlock);
  if (current === destination) destination = null;
}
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
  if (index >= 0) goTo(index, 'instant');
});

history.scrollRestoration = 'manual';
const pageNumber = Number(new URLSearchParams(location.search).get('pageNumber'));
const initialIndex = Number.isInteger(pageNumber) && pageNumber >= 1 && pageNumber <= slides.length
  ? pageNumber - 1
  : Math.max(0, indexFromHash());
select(slides[initialIndex]);
goTo(initialIndex, 'instant');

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
