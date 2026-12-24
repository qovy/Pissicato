// Draws the PNG icons from icons/icon.svg. Needs Playwright. Usage: node tools/make-icons.cjs
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), dir = path.join(__dirname, '../icons');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), svg = fs.readFileSync(dir + '/icon.svg', 'utf8');
  for (const [name, size, square] of [['icon-192', 192], ['icon-512', 512], ['icon-180', 180, 1], ['icon-mask', 512, 1]]) {
    await p.setViewportSize({ width: size, height: size }); await p.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${square ? svg.replace('rx="115"', '') : svg}`);
    await p.screenshot({ path: `${dir}/${name}.png`, omitBackground: true });
  }
  await b.close();
})();
