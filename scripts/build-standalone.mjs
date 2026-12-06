// Bundle our own dependency-free modules into a portable offline HTML preview.
// This is a mechanical build; edit dist/ sources, not the generated preview.
import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
let html=await readFile(new URL('dist/index.html',root),'utf8');
const css=await readFile(new URL('dist/styles.css',root),'utf8');
const model=(await readFile(new URL('dist/model.mjs',root),'utf8')).replace(/^export /gm,'');
const app=(await readFile(new URL('dist/app.mjs',root),'utf8')).replace(/^import .*;\n/,'');
html=html.replace('<link rel="stylesheet" href="./styles.css">',`<style>${css}</style>`)
  .replace('  <script type="module" src="./app.mjs"></script>\n','')
  .replace('</body>',`<script>\n(()=>{\n${model}\n${app}\n})();\n</script>\n</body>`);
await writeFile(new URL('calculator-preview.html',root),html);
console.log('Built calculator-preview.html. Open it directly in a browser; no server is required.');
