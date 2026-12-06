import { readFileSync } from 'node:fs';
import { parse } from 'parse5';
import Prism from 'prismjs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

function highlightCode(html) {
  const document = parse(html, { sourceCodeLocationInfo: true });
  const replacements = [];

  function visit(node) {
    if (node.tagName === 'code' && node.parentNode.tagName === 'pre') {
      const classes = node.attrs.find(attribute => attribute.name === 'class')?.value.split(/\s+/);
      const language = classes?.includes('language-html') ? 'markup' : 'css';

      for (const child of node.childNodes) {
        if (child.nodeName !== '#text') continue;
        const { startOffset, endOffset } = child.sourceCodeLocation;
        const highlighted = Prism.highlight(child.value, Prism.languages[language], language);
        replacements.push({ startOffset, endOffset, highlighted });
      }
      return;
    }
    node.childNodes?.forEach(visit);
  }

  visit(document);
  // Replace text nodes only, preserving intentional markup such as .code-context.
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
          const highlighted = highlightCode(html);
          if (command !== 'build') return highlighted;
          const fontLicense = readFileSync(new URL('./assets/Inter-LICENSE.txt', import.meta.url), 'utf8');
          return highlighted.replace('</head>', () => `<!--\n${fontLicense}\n-->\n</head>`);
        },
      },
    },
    viteSingleFile({ removeViteModuleLoader: true }),
  ],
  build: {
    modulePreload: { polyfill: false },
  },
}));
