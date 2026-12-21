import { readFileSync } from 'node:fs';
import { parse } from 'parse5';
import Prism from 'prismjs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const languages = new Map([
  ['language-css', 'css'],
  ['language-html', 'markup'],
  ['language-markup', 'markup'],
]);

function highlightExamples(html) {
  const document = parse(html, { sourceCodeLocationInfo: true });
  const replacements = [];

  function visit(node) {
    if (node.tagName === 'code' && node.parentNode.tagName === 'pre') {
      const classes = node.attrs.find(attribute => attribute.name === 'class')?.value.split(/\s+/) ?? [];
      const language = classes.map(name => languages.get(name)).find(Boolean);
      if (!language) return;

      // Заменяем только текст примеров, сохраняя исходную HTML-разметку.
      for (const child of node.childNodes) {
        if (child.nodeName !== '#text' || !child.sourceCodeLocation) continue;

        const { startOffset, endOffset } = child.sourceCodeLocation;
        const highlighted = Prism.highlight(child.value, Prism.languages[language], language);
        replacements.push({ startOffset, endOffset, highlighted });
      }
      return;
    }

    node.childNodes?.forEach(visit);
  }

  visit(document);
  for (const { startOffset, endOffset, highlighted } of replacements.reverse()) {
    html = html.slice(0, startOffset) + highlighted + html.slice(endOffset);
  }
  return html;
}

export default defineConfig(({ command }) => ({
  plugins: [
    {
      name: 'presentation-html',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          const highlighted = highlightExamples(html);
          if (command !== 'build') return highlighted;

          const license = readFileSync(new URL('./assets/Inter-LICENSE.txt', import.meta.url), 'utf8');
          return highlighted.replace('</head>', () => `<!--\n${license}\n-->\n</head>`);
        },
      },
    },
    viteSingleFile({ removeViteModuleLoader: true }),
  ],
  build: {
    modulePreload: { polyfill: false },
  },
}));
