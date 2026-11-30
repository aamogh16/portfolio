/**
 * Ambient background: a faint field of characters that drifts like slow
 * water behind the page. The cursor leaves a soft wake. Drawn on one fixed
 * canvas, colored from the --ink theme token so it follows light/dark.
 */

const CELL_W = 10
const CELL_H = 14
const RAMP = ' .·-~~='
const LEVELS = 6
const WAKE_R = 140

export function startCurrent() {
  if (typeof window === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    zIndex: '-1',
    pointerEvents: 'none',
  })
  document.body.prepend(canvas)
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let cols = 0
  let rows = 0
  let ink = '17 17 17'
  let maxAlpha = 0.14
  const wake: { x: number; y: number; life: number }[] = []

  const readTheme = () => {
    ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || ink
    maxAlpha = document.documentElement.classList.contains('dark') ? 0.11 : 0.14
  }

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.floor(window.innerWidth * dpr)
    canvas.height = Math.floor(window.innerHeight * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.font = '11px "JetBrains Mono", ui-monospace, monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    cols = Math.ceil(window.innerWidth / CELL_W) + 1
    rows = Math.ceil(window.innerHeight / CELL_H) + 1
  }

  // Domain-warped sines: cheap, smooth, and loops forever without seams.
  const field = (x: number, y: number, t: number) => {
    const wx = x + 4 * Math.sin(y * 0.12 + t * 0.25) + 2 * Math.sin(y * 0.05 - t * 0.13)
    const wy = y + 3 * Math.sin(x * 0.04 + t * 0.18)
    const v =
      0.55 * Math.sin(wx * 0.06 + wy * 0.32 + t * 0.5) +
      0.3 * Math.sin(wx * 0.13 - wy * 0.1 - t * 0.35) +
      0.15 * Math.sin((wx - wy) * 0.21 + t * 0.7)
    return (v + 1) / 2
  }

  const buckets: number[][] = Array.from({ length: LEVELS }, () => [])

  const draw = (now: number) => {
    const t = now / 1000
    const w = window.innerWidth
    const h = window.innerHeight
    ctx.clearRect(0, 0, w, h)
    for (const b of buckets) b.length = 0

    for (const p of wake) p.life *= 0.965
    while (wake.length && wake[0].life < 0.02) wake.shift()

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = c * CELL_W
        const py = r * CELL_H
        let v = field(c, r, t)
        for (const p of wake) {
          const d2 = (px - p.x) ** 2 + (py - p.y) ** 2
          if (d2 < WAKE_R * WAKE_R) v += 0.35 * p.life * (1 - Math.sqrt(d2) / WAKE_R)
        }
        // Only the crests show; troughs stay empty so the page reads clean.
        const s = (v - 0.6) / 0.4
        if (s <= 0) continue
        const level = Math.min(LEVELS - 1, Math.floor(s * LEVELS))
        const ch = Math.min(RAMP.length - 1, 1 + Math.floor(s * (RAMP.length - 1)))
        buckets[level].push(px, py, ch)
      }
    }

    for (let l = 0; l < LEVELS; l++) {
      const b = buckets[l]
      if (!b.length) continue
      ctx.fillStyle = `rgb(${ink} / ${(((l + 1) / LEVELS) * maxAlpha).toFixed(3)})`
      for (let i = 0; i < b.length; i += 3) ctx.fillText(RAMP[b[i + 2]], b[i], b[i + 1])
    }
  }

  let raf = 0
  let last = 0
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    if (now - last < 33) return // ~30fps is plenty for something this slow
    last = now
    draw(now)
  }

  const start = () => {
    cancelAnimationFrame(raf)
    if (reduced.matches) draw(0)
    else raf = requestAnimationFrame(loop)
  }

  window.addEventListener('pointermove', (e) => {
    if (reduced.matches || e.pointerType === 'touch') return
    const lastP = wake[wake.length - 1]
    if (lastP && Math.hypot(e.clientX - lastP.x, e.clientY - lastP.y) < 24) return
    wake.push({ x: e.clientX, y: e.clientY, life: 1 })
    if (wake.length > 24) wake.shift()
  })
  window.addEventListener('resize', () => {
    resize()
    if (reduced.matches) draw(0)
  })
  new MutationObserver(() => {
    readTheme()
    if (reduced.matches) draw(0)
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  reduced.addEventListener('change', start)
  document.fonts?.ready.then(() => {
    resize()
    if (reduced.matches) draw(0)
  })

  readTheme()
  resize()
  start()
}
