// Menggambar ikon amplop + angka (untuk tray, notifikasi, dan overlay taskbar).
const INK = '#2b2118'

function envelopeSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect x="5" y="15" width="50" height="36" rx="6" fill="#fffaf0" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  <path d="M8 19 L30 37 L52 19" fill="none" stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
</svg>`
}

let envImg: HTMLImageElement | null = null
function loadEnvelope(): Promise<HTMLImageElement> {
  if (envImg) return Promise.resolve(envImg)
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      envImg = img
      resolve(img)
    }
    img.onerror = reject
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(envelopeSvg())
  })
}

function drawBubble(ctx: CanvasRenderingContext2D, size: number, count: number, cx: number, cy: number, r: number) {
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = '#d8452f'
  ctx.fill()
  ctx.lineWidth = Math.max(1.5, size / 22)
  ctx.strokeStyle = INK
  ctx.stroke()
  const label = count > 99 ? '99+' : String(count)
  ctx.fillStyle = '#fffaf0'
  ctx.font = `700 ${Math.round(r * (label.length > 1 ? 1.05 : 1.35))}px Fredoka, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, cx, cy + r * 0.08)
}

async function render(size: number, count: number, withEnvelope: boolean): Promise<string> {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  if (withEnvelope) {
    const img = await loadEnvelope()
    ctx.drawImage(img, 0, size * 0.04, size * 0.9, size * 0.9)
  }
  if (count > 0) {
    if (withEnvelope) drawBubble(ctx, size, count, size * 0.72, size * 0.3, size * 0.28)
    else drawBubble(ctx, size, count, size / 2, size / 2, size * 0.46)
  }
  return c.toDataURL('image/png')
}

let lastSent = -1
export async function pushBadge(count: number, force = false) {
  if (count === lastSent && !force) return
  lastSent = count
  await document.fonts.ready
  const [tray, envelope, overlay] = await Promise.all([
    render(32, count, true),
    render(128, count, true),
    count > 0 ? render(32, count, false) : Promise.resolve(null)
  ])
  window.questlog.updateBadge({ count, tray, envelope, overlay })
}
