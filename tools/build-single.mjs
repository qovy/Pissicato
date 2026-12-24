// Packs the whole app into one HTML file you can open by double-clicking.
// Usage: node tools/build-single.mjs [output.html]
import { readFileSync as r, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url), t = (f) => r(new URL(f, root), 'utf8'), b = (f) => r(new URL(f, root)).toString('base64');
const css = t('css/style.css').replace('url(../fonts/inter.woff2)', () => `url(data:font/woff2;base64,${b('fonts/inter.woff2')})`);
const html = t('index.html')
  .replace('<link rel="stylesheet" href="css/style.css">', () => `<style>\n${css}</style>`)
  .replace(/<link rel="manifest".*\n/, '').replace(/<link rel="apple-touch-icon".*\n/, '')
  .replace('href="icons/icon.svg"', () => `href="data:image/svg+xml;base64,${b('icons/icon.svg')}"`)
  .replace('<script src="js/util.js">', '<script>window.PZ_SINGLE = true;</script>\n<script src="js/util.js">')
  .replace(/<script src="(js\/[\w-]+\.js)"><\/script>/g, (_, f) => `<script>\n${t(f).replace(/<\/script/gi, '<\\/script')}</script>`);
const out = process.argv[2] || 'pissicato.html'; writeFileSync(out, html); console.log(`${out}: ${Math.round(html.length / 1024)} KB`);
