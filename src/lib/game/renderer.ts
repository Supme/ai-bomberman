import { BOARD_H, BOARD_W, BOMB_SPAWN_EASE_MS, COLS, DIR_VEC, ENTITY_R, EXPLOSION_MS, ROWS, TILE } from './constants'
import type { GameEngine } from './engine'
import type { Bomb, Entity, PowerupType } from './types'

// ---------------------------------------------------------------- helpers

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

// ------------------------------------------------------------------ tiles

function drawFloor(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#14161b'
  ctx.fillRect(0, 0, BOARD_W, BOARD_H)
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if ((x + y) % 2 === 0) {
        ctx.fillStyle = '#181b21'
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE)
      }
    }
  }
  // vignette
  const grad = ctx.createRadialGradient(
    BOARD_W / 2,
    BOARD_H / 2,
    BOARD_H * 0.3,
    BOARD_W / 2,
    BOARD_H / 2,
    BOARD_W * 0.75,
  )
  grad.addColorStop(0, 'rgba(0,0,0,0)')
  grad.addColorStop(1, 'rgba(0,0,0,0.42)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, BOARD_W, BOARD_H)
}

function drawHardWall(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const px = x * TILE
  const py = y * TILE
  ctx.fillStyle = '#2b303a'
  ctx.fillRect(px, py, TILE, TILE)
  ctx.fillStyle = '#3a4150'
  ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 8)
  ctx.fillStyle = '#22262e'
  ctx.fillRect(px + 2, py + TILE - 6, TILE - 4, 4)
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  ctx.fillRect(px + 2, py + 2, TILE - 4, 3)
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  for (const [rx, ry] of [
    [7, 8],
    [TILE - 7, 8],
    [7, TILE - 10],
    [TILE - 7, TILE - 10],
  ]) {
    ctx.beginPath()
    ctx.arc(px + rx, py + ry, 1.6, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawSoftWall(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const px = x * TILE
  const py = y * TILE

  ctx.save()
  // clip strictly to this tile so the staggered brick pattern
  // never bleeds into neighbouring cells
  ctx.beginPath()
  ctx.rect(px, py, TILE, TILE)
  ctx.clip()

  // mortar / base
  ctx.fillStyle = '#5a3018'
  ctx.fillRect(px, py, TILE, TILE)

  const rows = 3
  const bh = TILE / rows
  for (let r = 0; r < rows; r++) {
    const by = py + r * bh
    const offset = r % 2 === 0 ? 0 : TILE / 4
    for (let c = -1; c < 3; c++) {
      const bx = px + offset + c * (TILE / 2)
      ctx.fillStyle = (r + c) % 2 === 0 ? '#8f5230' : '#84492a'
      ctx.fillRect(bx + 1.5, by + 1.5, TILE / 2 - 3, bh - 3)
      ctx.fillStyle = 'rgba(255,255,255,0.08)'
      ctx.fillRect(bx + 1.5, by + 1.5, TILE / 2 - 3, 2)
    }
  }

  // subtle bevel for depth
  ctx.fillStyle = 'rgba(255,255,255,0.06)'
  ctx.fillRect(px + 1, py + 1, TILE - 2, 2)
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.fillRect(px + 1, py + TILE - 3, TILE - 2, 2)

  // dark outline
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'
  ctx.lineWidth = 2
  ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2)

  ctx.restore()
}

// --------------------------------------------------------------- powerups

const POWERUP_STYLE: Record<PowerupType, { ring: string; glow: string }> = {
  bomb: { ring: '#ff9e00', glow: 'rgba(255,158,0,0.55)' },
  flame: { ring: '#ff4d00', glow: 'rgba(255,77,0,0.55)' },
  speed: { ring: '#ffd60a', glow: 'rgba(255,214,10,0.55)' },
  sneakers: { ring: '#4ade80', glow: 'rgba(74,222,128,0.55)' },
  life: { ring: '#ff4d6d', glow: 'rgba(255,77,109,0.55)' },
}

function drawPowerupIcon(ctx: CanvasRenderingContext2D, type: PowerupType, cx: number, cy: number) {
  ctx.lineWidth = 2.4
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  switch (type) {
    case 'bomb': {
      ctx.fillStyle = '#1a1d24'
      ctx.beginPath()
      ctx.arc(cx - 1, cy + 2, 6.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#ff9e00'
      ctx.beginPath()
      ctx.moveTo(cx + 2, cy - 3)
      ctx.quadraticCurveTo(cx + 5, cy - 8, cx + 8, cy - 6)
      ctx.stroke()
      break
    }
    case 'flame': {
      ctx.fillStyle = '#ff4d00'
      ctx.beginPath()
      ctx.moveTo(cx, cy - 9)
      ctx.quadraticCurveTo(cx + 8, cy - 1, cx + 3, cy + 6)
      ctx.quadraticCurveTo(cx + 6, cy + 1, cx, cy - 2)
      ctx.quadraticCurveTo(cx - 6, cy + 1, cx - 3, cy + 6)
      ctx.quadraticCurveTo(cx - 8, cy - 1, cx, cy - 9)
      ctx.fill()
      ctx.fillStyle = '#ffd166'
      ctx.beginPath()
      ctx.arc(cx, cy + 4, 3, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'speed': {
      ctx.fillStyle = '#ffd60a'
      ctx.beginPath()
      ctx.moveTo(cx + 2, cy - 9)
      ctx.lineTo(cx - 6, cy + 1)
      ctx.lineTo(cx - 1, cy + 1)
      ctx.lineTo(cx - 3, cy + 9)
      ctx.lineTo(cx + 6, cy - 2)
      ctx.lineTo(cx + 1, cy - 2)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'sneakers': {
      // boot upper (toe pointing right)
      ctx.fillStyle = '#4ade80'
      ctx.beginPath()
      ctx.moveTo(cx - 8, cy + 3)
      ctx.lineTo(cx - 8, cy - 5)
      ctx.quadraticCurveTo(cx - 8, cy - 8, cx - 5, cy - 8)
      ctx.quadraticCurveTo(cx - 2, cy - 8, cx - 2, cy - 5)
      ctx.lineTo(cx - 2, cy - 1)
      ctx.quadraticCurveTo(cx + 3, cy - 1, cx + 8, cy + 2)
      ctx.quadraticCurveTo(cx + 9, cy + 3, cx + 8, cy + 3)
      ctx.closePath()
      ctx.fill()
      // sole
      ctx.fillStyle = '#f5f5f4'
      roundRect(ctx, cx - 9, cy + 3, 18, 4.5, 2.2)
      ctx.fill()
      // laces
      ctx.strokeStyle = '#f5f5f4'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(cx - 4.5, cy - 6.5)
      ctx.lineTo(cx - 1.5, cy - 4.5)
      ctx.moveTo(cx - 5.5, cy - 3.5)
      ctx.lineTo(cx - 2.5, cy - 1.5)
      ctx.stroke()
      break
    }
    case 'life': {
      ctx.fillStyle = '#ff4d6d'
      ctx.beginPath()
      ctx.moveTo(cx, cy + 7)
      ctx.bezierCurveTo(cx - 11, cy - 2, cx - 5, cy - 10, cx, cy - 4)
      ctx.bezierCurveTo(cx + 5, cy - 10, cx + 11, cy - 2, cx, cy + 7)
      ctx.fill()
      break
    }
  }
}

function drawPowerup(
  ctx: CanvasRenderingContext2D,
  type: PowerupType,
  tx: number,
  ty: number,
  now: number,
  seed: number,
) {
  const cx = tx * TILE + TILE / 2
  const cy = ty * TILE + TILE / 2 + Math.sin(now / 320 + seed) * 2.5
  const style = POWERUP_STYLE[type]
  ctx.save()
  ctx.shadowColor = style.glow
  ctx.shadowBlur = 14
  ctx.fillStyle = 'rgba(16,18,24,0.92)'
  ctx.beginPath()
  ctx.arc(cx, cy, 15, 0, Math.PI * 2)
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.strokeStyle = style.ring
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(cx, cy, 15, 0, Math.PI * 2)
  ctx.stroke()
  drawPowerupIcon(ctx, type, cx, cy)
  ctx.restore()
}

// ------------------------------------------------------------------ bombs

function drawBomb(ctx: CanvasRenderingContext2D, b: Bomb, now: number) {
  const tx = b.tx * TILE + TILE / 2
  const ty = b.ty * TILE + TILE / 2 + 2
  // ease the bomb from where it popped out (entity position) to its tile
  // centre so placement always reads as "out of my character"
  const t = Math.max(0, Math.min(1, (now - b.bornAt) / BOMB_SPAWN_EASE_MS))
  const ease = 1 - Math.pow(1 - t, 3)
  const cx = b.spawnX + (tx - b.spawnX) * ease
  const cy = b.spawnY + (ty - b.spawnY) * ease
  const spawnScale = 0.55 + 0.45 * ease
  const pulse = 1 + 0.06 * Math.sin(now / 110)
  const r = 15 * pulse
  const critical = b.fuse < 550

  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(spawnScale, spawnScale)
  ctx.translate(-cx, -cy)

  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  ctx.beginPath()
  ctx.ellipse(cx, cy + r * 0.85, r * 0.9, r * 0.35, 0, 0, Math.PI * 2)
  ctx.fill()

  if (critical) {
    ctx.shadowColor = `rgba(255,60,0,${0.5 + 0.4 * Math.sin(now / 60)})`
    ctx.shadowBlur = 18
  }
  const grad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.15, cx, cy, r)
  grad.addColorStop(0, '#4a4f5a')
  grad.addColorStop(0.55, '#23262e')
  grad.addColorStop(1, '#0d0f13')
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.shadowBlur = 0

  // cap + fuse
  ctx.fillStyle = '#565b66'
  ctx.fillRect(cx - 3, cy - r - 4, 6, 5)
  ctx.strokeStyle = '#c9a227'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(cx, cy - r - 3)
  ctx.quadraticCurveTo(cx + 6, cy - r - 9, cx + 9, cy - r - 5)
  ctx.stroke()

  // spark
  const sx = cx + 9
  const sy = cy - r - 5
  ctx.fillStyle = '#ffd166'
  ctx.shadowColor = '#ff9e00'
  ctx.shadowBlur = 8
  ctx.beginPath()
  ctx.arc(sx + (Math.random() - 0.5) * 2, sy + (Math.random() - 0.5) * 2, 2.4 + Math.random() * 1.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

// ------------------------------------------------------------- explosions

function drawExplosions(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (const ex of engine.explosions) {
    const age = (engine.now - ex.bornAt) / EXPLOSION_MS
    if (age < 0 || age > 1) continue
    const grow = Math.min(1, age / 0.18)
    const fade = 1 - age
    for (let i = 0; i < ex.cells.length; i++) {
      const c = ex.cells[i]
      const cx = c.tx * TILE + TILE / 2
      const cy = c.ty * TILE + TILE / 2
      const isCenter = i === 0
      const base = isCenter ? TILE * 0.62 : TILE * 0.56
      const r = base * grow * (0.9 + 0.1 * Math.sin(engine.now / 40 + i))
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
      grad.addColorStop(0, `rgba(255,255,240,${0.95 * fade})`)
      grad.addColorStop(0.35, `rgba(255,209,102,${0.8 * fade})`)
      grad.addColorStop(0.7, `rgba(255,107,53,${0.55 * fade})`)
      grad.addColorStop(1, 'rgba(255,60,0,0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

// --------------------------------------------------------------- entities

function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  ctx.beginPath()
  ctx.ellipse(x, y + r * 0.95, r * 0.85, r * 0.32, 0, 0, Math.PI * 2)
  ctx.fill()
}

function drawPlayer(ctx: CanvasRenderingContext2D, e: Entity, now: number) {
  const bob = e.moving ? Math.sin(e.animT / 60) * 1.6 : Math.sin(now / 500) * 1.2
  const x = e.x
  const y = e.y + bob
  const size = ENTITY_R * 2

  ctx.save()
  if (!e.alive && e.dyingAt !== null) {
    const t = Math.min(1, (now - e.dyingAt) / 900)
    ctx.globalAlpha = 1 - t
    ctx.translate(x, y)
    ctx.rotate(t * 5)
    ctx.scale(1 - t * 0.7, 1 - t * 0.7)
    ctx.translate(-x, -y)
  }

  drawShadow(ctx, e.x, e.y, ENTITY_R)

  // sneakers boost: green aura ring + speed streaks trailing behind
  if (e.alive && now < e.boostUntil) {
    if (e.moving) {
      const [fx, fy] = DIR_VEC[e.facing]
      const t = (now % 240) / 240
      ctx.strokeStyle = `rgba(74, 222, 128, ${0.7 - t * 0.5})`
      ctx.lineWidth = 2.2
      ctx.lineCap = 'round'
      for (const off of [-7, 0, 7]) {
        const ox = fy !== 0 ? off : 0
        const oy = fx !== 0 ? off : 0
        const tail = size / 2 + 5 + t * 11
        ctx.beginPath()
        ctx.moveTo(x - fx * tail + ox, y - fy * tail + oy)
        ctx.lineTo(x - fx * (tail + 8) + ox, y - fy * (tail + 8) + oy)
        ctx.stroke()
      }
    }
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(x, y, ENTITY_R + 4 + Math.sin(now / 120) * 1.5, 0, Math.PI * 2)
    ctx.stroke()
  }

  // antenna
  ctx.strokeStyle = '#7a3b00'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x, y - size / 2)
  ctx.lineTo(x, y - size / 2 - 7)
  ctx.stroke()
  ctx.fillStyle = '#ff006e'
  ctx.shadowColor = '#ff006e'
  ctx.shadowBlur = 6
  ctx.beginPath()
  ctx.arc(x, y - size / 2 - 9, 2.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.shadowBlur = 0

  // body
  const grad = ctx.createLinearGradient(x, y - size / 2, x, y + size / 2)
  grad.addColorStop(0, '#ffc94d')
  grad.addColorStop(1, '#fb8500')
  ctx.fillStyle = grad
  ctx.strokeStyle = '#7a3b00'
  ctx.lineWidth = 2
  roundRect(ctx, x - size / 2, y - size / 2, size, size, 9)
  ctx.fill()
  ctx.stroke()

  // eyes
  const ex = e.facing === 'left' ? -3 : e.facing === 'right' ? 3 : 0
  const ey = e.facing === 'up' ? -3 : e.facing === 'down' ? 1 : -1
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(x - 5.5 + ex * 0.6, y - 2 + ey * 0.6, 4.4, 0, Math.PI * 2)
  ctx.arc(x + 5.5 + ex * 0.6, y - 2 + ey * 0.6, 4.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#1a1d24'
  ctx.beginPath()
  ctx.arc(x - 5.5 + ex, y - 2 + ey, 2.1, 0, Math.PI * 2)
  ctx.arc(x + 5.5 + ex, y - 2 + ey, 2.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawBot(ctx: CanvasRenderingContext2D, e: Entity, now: number, index: number) {
  const bob = e.moving ? Math.sin(e.animT / 50) * 1.8 : 0
  const x = e.x
  const y = e.y + bob
  const size = ENTITY_R * 2

  ctx.save()
  if (!e.alive && e.dyingAt !== null) {
    const t = Math.min(1, (now - e.dyingAt) / 900)
    ctx.globalAlpha = 1 - t
    ctx.translate(x, y)
    ctx.rotate(t * 4)
    ctx.scale(1 - t * 0.7, 1 - t * 0.7)
    ctx.translate(-x, -y)
  }

  drawShadow(ctx, e.x, e.y, ENTITY_R)

  // treads
  ctx.fillStyle = '#15171c'
  ctx.fillRect(x - size / 2 - 2, y - 4, 4, size * 0.62)
  ctx.fillRect(x + size / 2 - 2, y - 4, 4, size * 0.62)

  // antenna
  ctx.strokeStyle = e.color
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x, y - size / 2)
  ctx.lineTo(x + Math.sin(now / 300 + index) * 3, y - size / 2 - 8)
  ctx.stroke()

  // body
  const grad = ctx.createLinearGradient(x, y - size / 2, x, y + size / 2)
  grad.addColorStop(0, e.color)
  grad.addColorStop(1, 'rgba(0,0,0,0.55)')
  ctx.fillStyle = grad
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'
  ctx.lineWidth = 2
  roundRect(ctx, x - size / 2, y - size / 2, size, size, 8)
  ctx.fill()
  ctx.stroke()

  // visor with scanning pupil
  ctx.fillStyle = '#0b0c10'
  roundRect(ctx, x - size / 2 + 5, y - 6, size - 10, 9, 4)
  ctx.fill()
  const scan = Math.sin(now / 260 + index * 2) * (size / 2 - 10)
  ctx.fillStyle = '#ffd166'
  ctx.shadowColor = '#ffd166'
  ctx.shadowBlur = 5
  ctx.beginPath()
  ctx.arc(x + scan, y - 1.5, 2.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawEntities(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  const alive = engine.entities.filter((e) => e.alive)
  const dead = engine.entities.filter((e) => !e.alive)
  for (const e of dead) {
    if (e.dyingAt === null || engine.now - e.dyingAt < 900) {
      if (e.isBot) drawBot(ctx, e, engine.now, engine.entities.indexOf(e))
      else drawPlayer(ctx, e, engine.now)
    }
  }
  for (const e of alive) {
    if (e.isBot) drawBot(ctx, e, engine.now, engine.entities.indexOf(e))
    else drawPlayer(ctx, e, engine.now)
  }
}

// -------------------------------------------------------------- particles

function drawParticles(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  for (const p of engine.particles) {
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife))
    ctx.globalAlpha = alpha
    ctx.fillStyle = p.color
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
  }
  ctx.globalAlpha = 1
}

// ------------------------------------------------------------------ main

export function render(ctx: CanvasRenderingContext2D, engine: GameEngine, scale: number) {
  // scale — коэффициент логических координат в физические пиксели канваса
  // (обычно canvas.width / BOARD_W), а не только devicePixelRatio:
  // поле может быть растянуто шире базовых 720px
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, BOARD_W, BOARD_H)

  ctx.save()
  if (engine.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * engine.shake, (Math.random() - 0.5) * engine.shake)
  }

  drawFloor(ctx)

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const cell = engine.grid[y][x]
      if (cell.type === 'hard') drawHardWall(ctx, x, y)
      else if (cell.type === 'soft') drawSoftWall(ctx, x, y)
    }
  }

  engine.powerups.forEach((u, i) => drawPowerup(ctx, u.type, u.tx, u.ty, engine.now, i * 1.7))

  drawEntities(ctx, engine)
  for (const b of engine.bombs) drawBomb(ctx, b, engine.now)

  drawExplosions(ctx, engine)
  drawParticles(ctx, engine)

  ctx.restore()
}
