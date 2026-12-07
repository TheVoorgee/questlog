// Render logo SVG -> resources/icon.png & resources/tray.png
// Jalankan: node scripts/make-icons.cjs
const { Resvg } = require('@resvg/resvg-js')
const { writeFileSync, mkdirSync } = require('node:fs')
const { join } = require('node:path')

const INK = '#2b2118'
function star(cx, cy, o, i, n = 5) {
  const p = []
  for (let k = 0; k < n * 2; k++) {
    const r = k % 2 ? i : o
    const a = ((-90 + (k * 180) / n) * Math.PI) / 180
    p.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`)
  }
  return 'M' + p.join('L') + 'Z'
}
const s = (w = 3) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`
const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect x="8" y="6" width="44" height="52" rx="8" fill="#e2703a" ${s()}/>
<rect x="15" y="14" width="30" height="36" rx="4" fill="#fffaf0" ${s(2.5)}/>
<path d="M21 32 l6 6 l12 -14" fill="none" stroke="#3e7c74" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
<path d="${star(52, 12, 9, 4)}" fill="#e9b949" ${s(2.5)}/>
</svg>`
const envelope = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect x="5" y="15" width="50" height="36" rx="6" fill="#fffaf0" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
<path d="M8 19 L30 37 L52 19" fill="none" stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
</svg>`

const out = join(__dirname, '..', 'resources')
mkdirSync(out, { recursive: true })
const png = (svg, size) => new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng()
writeFileSync(join(out, 'icon.png'), png(logo, 256))
writeFileSync(join(out, 'tray.png'), png(envelope, 32))
// sumber ikon versi Tauri (lalu: npx tauri icon src-tauri/app-icon.png)
mkdirSync(join(__dirname, '..', 'src-tauri'), { recursive: true })
writeFileSync(join(__dirname, '..', 'src-tauri', 'app-icon.png'), png(logo, 1024))
console.log('icons ok')
