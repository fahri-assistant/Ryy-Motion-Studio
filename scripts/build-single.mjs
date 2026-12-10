// Membuat satu file HTML mandiri (tanpa npm/Vite): node scripts/build-single.mjs
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'fs';
const order = ['core', 'render', 'audio', 'media', 'storage', 'timeline', 'exporter', 'panels', 'main']; // urutan dependensi
const src = {};
for (const n of order) src[n] = readFileSync(`src/${n}.js`, 'utf8').replace(/^import '\.\/style\.css';\s*$/m, '');
const css = readFileSync('src/style.css', 'utf8');
const loader = `const SRC=${JSON.stringify(src).replace(/</g, '\\u003c')};const urls={};
for(const n of ${JSON.stringify(order)}){const code=SRC[n].replace(/from '\\.\\/(\\w+)\\.js'/g,(m,d)=>"from '"+urls[d]+"'");urls[n]=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));}
await import(urls.main);`;
let html = readFileSync('index.html', 'utf8');
const inject = `<style>${css}</style>\n<script type="module">${loader}</script>`;
html = html.replace('<script type="module" src="/src/main.js"></script>', () => inject);
if (!html.includes('<style>')) throw new Error('Tag script tidak ditemukan di index.html');
mkdirSync('dist-simple', { recursive: true });
writeFileSync('dist-simple/index.html', html);
for (const f of ['manifest.webmanifest', 'icon.svg', 'sw.js']) copyFileSync(`public/${f}`, `dist-simple/${f}`);
writeFileSync('ryy-motion.html', html);
console.log('OK  ryy-motion.html + dist-simple/ (' + Math.round(html.length / 1024) + ' KB)');
