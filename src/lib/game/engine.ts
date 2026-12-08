import {
  BOT_AI,
  BOT_COLORS,
  CHAIN_MS,
  COLS,
  COUNTDOWN_MS,
  COUNTDOWN_STEP_MS,
  DIR_VEC,
  ENTITY_R,
  EXPLOSION_MS,
  FUSE_MS,
  MAX_BOMBS_CAP,
  MAX_LIVES_CAP,
  MAX_RANGE_CAP,
  MAX_SPEED_LEVEL,
  PLAYER_BASE_SPEED,
  ROUND_TIME,
  ROWS,
  SNEAKER_MS,
  SNEAKER_MULT,
  SPEED_PER_LEVEL,
  SPAWNS,
  TILE,
} from './constants'
import { generateLevel } from './level'
import type { Sfx } from './audio'
import type {
  Bomb,
  Cell,
  Dir,
  Entity,
  Explosion,
  HudState,
  Particle,
  PowerupType,
  RevealedPowerup,
  RoundEndResult,
  RoundOutcome,
  TilePos,
} from './types'

const INF = Number.POSITIVE_INFINITY

export interface EngineCallbacks {
  onHud: (h: HudState) => void
  onRoundEnd: (r: RoundEndResult) => void
}

function manhattan(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by)
}

export class GameEngine {
  grid: Cell[][]
  bombs: Bomb[] = []
  explosions: Explosion[] = []
  powerups: RevealedPowerup[] = []
  particles: Particle[] = []
  entities: Entity[] = []
  player!: Entity
  phase: HudState['phase'] = 'countdown'
  paused = false
  now = 0
  round: number
  score: number
  lives: number
  timeLeft = ROUND_TIME
  speedLevel = 0
  shake = 0
  input: Record<Dir, boolean> = { up: false, down: false, left: false, right: false }
  wantBomb = false

  private phaseStart = 0
  private nextId = 1
  private pendingEnd: { outcome: RoundOutcome; at: number } | null = null
  private dangerCache: number[] | null = null
  private lastHudKey = ''
  private lastTickSecond = -1
  private lastCountLabel = ''
  private cb: EngineCallbacks
  private sfx: Sfx

  constructor(round: number, score: number, lives: number, sfx: Sfx, cb: EngineCallbacks) {
    this.round = round
    this.score = score
    this.lives = lives
    this.sfx = sfx
    this.cb = cb
    this.grid = generateLevel(round)
    this.spawnEntities()
    this.emitHud(true)
  }

  // ---------------------------------------------------------------- entities

  private tileCenter(t: number): number {
    return t * TILE + TILE / 2
  }

  private makeEntity(isBot: boolean, tx: number, ty: number, color: string, id: number): Entity {
    return {
      id,
      isBot,
      x: this.tileCenter(tx),
      y: this.tileCenter(ty),
      speed: PLAYER_BASE_SPEED,
      alive: true,
      dyingAt: null,
      facing: 'down',
      maxBombs: 1,
      range: 2,
      boostUntil: 0,
      bombsActive: 0,
      passBombId: null,
      color,
      curTx: tx,
      curTy: ty,
      tgtTx: tx,
      tgtTy: ty,
      moving: false,
      nextDecision: 0,
      path: [],
      animT: 0,
    }
  }

  private spawnEntities() {
    const [px, py] = SPAWNS[0]
    this.player = this.makeEntity(false, px, py, '#ffb703', this.nextId++)
    this.player.range = 2
    this.entities = [this.player]

    const botCount = Math.min(2 + this.round, SPAWNS.length - 1)
    const botSpeed =
      PLAYER_BASE_SPEED *
      Math.min(BOT_AI.baseSpeedMult + BOT_AI.speedPerRound * this.round, BOT_AI.maxSpeedMult)
    const botBombs = Math.min(1 + Math.floor(this.round / 3), BOT_AI.maxBombs)
    const botRange = Math.min(
      BOT_AI.baseRange + Math.floor(this.round / BOT_AI.rangePerRounds),
      BOT_AI.maxRange,
    )

    for (let i = 0; i < botCount; i++) {
      const [bx, by] = SPAWNS[i + 1]
      const bot = this.makeEntity(true, bx, by, BOT_COLORS[i % BOT_COLORS.length], this.nextId++)
      bot.speed = botSpeed
      bot.maxBombs = botBombs
      bot.range = botRange
      bot.nextDecision = 300 + Math.random() * 400
      this.entities.push(bot)
    }
  }

  private get bots(): Entity[] {
    return this.entities.slice(1)
  }

  // ------------------------------------------------------------------ public

  setInputDir(d: Dir, pressed: boolean) {
    this.input[d] = pressed
  }

  clearInput() {
    this.input.up = this.input.down = this.input.left = this.input.right = false
  }

  pressBomb() {
    this.wantBomb = true
  }

  setPaused(p: boolean) {
    this.paused = p
    this.emitHud(true)
  }

  // ------------------------------------------------------------------- loop

  update(dtMs: number) {
    if (this.paused) return
    const dt = Math.min(dtMs, 50)
    this.now += dt
    this.shake = Math.max(0, this.shake - dt * 0.012)

    if (this.phase === 'countdown') {
      const t = this.now - this.phaseStart
      const label = this.countLabelFor(t)
      if (label !== this.lastCountLabel) {
        this.lastCountLabel = label
        if (label === 'GO!') this.sfx.go()
        else this.sfx.count()
      }
      if (t >= COUNTDOWN_MS) {
        this.phase = 'playing'
        this.phaseStart = this.now
      }
      this.emitHud()
      return
    }

    this.updateParticles(dt)
    this.explosions = this.explosions.filter((ex) => this.now - ex.bornAt < EXPLOSION_MS)

    if (this.phase === 'ended') {
      this.emitHud()
      return
    }

    // playing
    this.timeLeft = Math.max(0, this.timeLeft - dt / 1000)
    if (this.timeLeft <= 0) {
      this.endRound('timeup')
      return
    }
    const sec = Math.ceil(this.timeLeft)
    if (sec !== this.lastTickSecond) {
      this.lastTickSecond = sec
      if (sec <= 10) this.sfx.tick()
    }

    this.handleBombInput()
    this.movePlayer(dt)
    this.updateBots(dt)
    this.updateBombs(dt)
    this.igniteBombsInActiveBlasts()
    this.checkPickups()
    this.checkDeaths()
    this.checkPendingEnd()
    this.emitHud()
  }

  // ----------------------------------------------------------------- player

  private speedOf(): number {
    const base = PLAYER_BASE_SPEED * (1 + SPEED_PER_LEVEL * this.speedLevel)
    // sneakers: temporary multiplier while the boost clock runs — never stacks
    return this.now < this.player.boostUntil ? base * SNEAKER_MULT : base
  }

  private isBoosted(e: Entity): boolean {
    return e.alive && this.now < e.boostUntil
  }

  private collides(x: number, y: number, ent: Entity): boolean {
    const r = ENTITY_R
    const minTx = Math.floor((x - r) / TILE)
    const maxTx = Math.floor((x + r) / TILE)
    const minTy = Math.floor((y - r) / TILE)
    const maxTy = Math.floor((y + r) / TILE)
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return true
        if (this.grid[ty][tx].type !== 'floor') return true
        const b = this.bombAt(tx, ty)
        // a bomb is solid unless we already overlap its tile — a bomb
        // placed under us must not trap us, we can always walk off it
        if (b && b.id !== ent.passBombId && !this.boxOverlapsTile(ent, tx, ty)) return true
      }
    }
    return false
  }

  private boxOverlapsTile(ent: Entity, tx: number, ty: number): boolean {
    const r = ENTITY_R
    return (
      ent.x - r < (tx + 1) * TILE &&
      ent.x + r > tx * TILE &&
      ent.y - r < (ty + 1) * TILE &&
      ent.y + r > ty * TILE
    )
  }

  private clearPassBombIfNeeded(ent: Entity) {
    if (ent.passBombId === null) return
    const b = this.bombs.find((x) => x.id === ent.passBombId)
    if (!b) {
      ent.passBombId = null
      return
    }
    if (!this.boxOverlapsTile(ent, b.tx, b.ty)) ent.passBombId = null
  }

  private movePlayer(dt: number) {
    const p = this.player
    if (!p.alive) return
    const rawDx = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0)
    const rawDy = (this.input.down ? 1 : 0) - (this.input.up ? 1 : 0)
    let dx = rawDx
    let dy = rawDy
    if (dx !== 0 && dy !== 0) {
      dx *= Math.SQRT1_2
      dy *= Math.SQRT1_2
    }
    const sp = this.speedOf() * (dt / 1000)
    let assisted = false

    // axis movement with corner assist ("дохождение")
    if (dx !== 0) {
      const free = this.moveAxis(p, 'x', dx, sp, rawDy)
      if (free) {
        if (rawDy === 0) assisted = this.pullToCenter(p, 'y', sp) || assisted
      } else {
        assisted = true
      }
    }
    if (dy !== 0) {
      const free = this.moveAxis(p, 'y', dy, sp, rawDx)
      if (free) {
        if (rawDx === 0) assisted = this.pullToCenter(p, 'x', sp) || assisted
      } else {
        assisted = true
      }
    }
    // idle: settle to the nearest tile centre so the next turn is clean
    if (rawDx === 0 && rawDy === 0) {
      assisted = this.pullToCenter(p, 'x', sp) || assisted
      assisted = this.pullToCenter(p, 'y', sp) || assisted
    }

    p.moving = dx !== 0 || dy !== 0 || assisted
    if (p.moving) {
      p.animT += dt
      if (Math.abs(dx) > Math.abs(dy)) p.facing = dx > 0 ? 'right' : 'left'
      else if (dy !== 0) p.facing = dy > 0 ? 'down' : 'up'
      // sneakers: speed dust kicked up behind the runner
      if (this.isBoosted(p) && Math.random() < 0.65) {
        const back = p.facing
        const [bx, by] = DIR_VEC[back]
        this.particles.push({
          x: p.x - bx * ENTITY_R * 0.7 + (Math.random() - 0.5) * 8,
          y: p.y + ENTITY_R * 0.75 - by * 4,
          vx: -bx * (30 + Math.random() * 50),
          vy: -(10 + Math.random() * 30),
          life: 260 + Math.random() * 160,
          maxLife: 420,
          size: 2 + Math.random() * 2.5,
          color: Math.random() < 0.5 ? '#4ade80' : '#a7f3d0',
          gravity: 120,
        })
      }
    }
    this.clearPassBombIfNeeded(p)
  }

  private cellPassable(tx: number, ty: number, ent: Entity): boolean {
    if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return false
    if (this.grid[ty][tx].type !== 'floor') return false
    const b = this.bombAt(tx, ty)
    return !b || b.id === ent.passBombId
  }

  /**
   * Move along one axis. If blocked, apply corner assist: slide
   * perpendicular toward the nearest corridor centre line (±1 tile)
   * that unblocks movement in the wanted direction. `perpDir` is the
   * player's held perpendicular input (-1/0/1) — assist never slides
   * against it, so it can't fight the player's steering.
   */
  private moveAxis(p: Entity, axis: 'x' | 'y', dir: number, sp: number, perpDir: number): boolean {
    const step = dir * sp
    const tryX = axis === 'x' ? p.x + step : p.x
    const tryY = axis === 'y' ? p.y + step : p.y
    if (!this.collides(tryX, tryY, p)) {
      p.x = tryX
      p.y = tryY
      return true
    }

    const perp: 'x' | 'y' = axis === 'x' ? 'y' : 'x'
    const aheadCoord = (axis === 'x' ? p.x : p.y) + dir * (ENTITY_R + 1)
    const aheadTile = Math.floor(aheadCoord / TILE)
    const perpCoord = perp === 'x' ? p.x : p.y
    const curTile = Math.floor(perpCoord / TILE)

    const candidates = [curTile, curTile - 1, curTile + 1].sort(
      (a, b) =>
        Math.abs(a * TILE + TILE / 2 - perpCoord) -
        Math.abs(b * TILE + TILE / 2 - perpCoord),
    )

    for (const t of candidates) {
      const center = t * TILE + TILE / 2
      const delta = center - perpCoord
      if (Math.abs(delta) < 0.5) continue // aligned already — the block is real
      if (perpDir !== 0 && Math.sign(delta) !== perpDir) continue // never fight held input
      // the cell we are heading for, at the candidate corridor, must be passable
      const cx = axis === 'x' ? aheadTile : t
      const cy = axis === 'x' ? t : aheadTile
      if (!this.cellPassable(cx, cy, p)) continue
      // slide toward the candidate centre (collision-checked)
      const slide = Math.sign(delta) * Math.min(sp, Math.abs(delta))
      const sx = perp === 'x' ? p.x + slide : p.x
      const sy = perp === 'y' ? p.y + slide : p.y
      if (this.collides(sx, sy, p)) continue
      p.x = sx
      p.y = sy
      // after the slide, advance along the main axis if we can
      const ax = axis === 'x' ? p.x + step : p.x
      const ay = axis === 'y' ? p.y + step : p.y
      if (!this.collides(ax, ay, p)) {
        p.x = ax
        p.y = ay
      }
      return false
    }
    return false
  }

  /** Gentle collision-checked pull toward the corridor centre line. */
  private pullToCenter(p: Entity, axis: 'x' | 'y', sp: number): boolean {
    const coord = axis === 'x' ? p.x : p.y
    const t = Math.floor(coord / TILE)
    const center = t * TILE + TILE / 2
    const delta = center - coord
    if (Math.abs(delta) < 0.5) return false
    const step = Math.sign(delta) * Math.min(sp, Math.abs(delta))
    const nx = axis === 'x' ? p.x + step : p.x
    const ny = axis === 'y' ? p.y + step : p.y
    if (this.collides(nx, ny, p)) return false
    p.x = nx
    p.y = ny
    return true
  }

  private handleBombInput() {
    if (!this.wantBomb) return
    this.wantBomb = false
    this.tryPlaceBomb(this.player, true)
  }

  private tryPlaceBomb(ent: Entity, isPlayer: boolean): boolean {
    if (!ent.alive || this.phase !== 'playing') return false
    if (ent.bombsActive >= ent.maxBombs) return false
    const tx = Math.floor(ent.x / TILE)
    const ty = Math.floor(ent.y / TILE)
    if (this.grid[ty][tx].type !== 'floor') return false
    if (this.bombAt(tx, ty)) return false
    const bomb: Bomb = {
      id: this.nextId++,
      tx,
      ty,
      fuse: FUSE_MS,
      range: ent.range,
      ownerIsPlayer: isPlayer,
      ownerId: ent.id,
      spawnX: ent.x,
      spawnY: ent.y,
      bornAt: this.now,
    }
    this.bombs.push(bomb)
    ent.bombsActive++
    ent.passBombId = bomb.id
    this.dangerCache = null
    this.sfx.place()
    return true
  }

  // ------------------------------------------------------------------ bombs

  bombAt(tx: number, ty: number): Bomb | undefined {
    return this.bombs.find((b) => b.tx === tx && b.ty === ty)
  }

  private updateBombs(dt: number) {
    const toExplode: Bomb[] = []
    for (const b of this.bombs) {
      b.fuse -= dt
      if (b.fuse <= 0) toExplode.push(b)
    }
    for (const b of toExplode) {
      if (this.bombs.some((x) => x.id === b.id)) this.explode(b)
    }
  }

  private explode(b: Bomb) {
    this.bombs = this.bombs.filter((x) => x.id !== b.id)
    const owner = this.entities.find((e) => e.id === b.ownerId)
    if (owner) owner.bombsActive = Math.max(0, owner.bombsActive - 1)

    const cells: TilePos[] = [{ tx: b.tx, ty: b.ty }]
    const dirs: [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
    for (const [dx, dy] of dirs) {
      for (let i = 1; i <= b.range; i++) {
        const tx = b.tx + dx * i
        const ty = b.ty + dy * i
        if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) break
        const cell = this.grid[ty][tx]
        if (cell.type === 'hard') break
        if (cell.type === 'soft') {
          cell.type = 'floor'
          this.spawnDebris(tx, ty)
          if (cell.powerup) {
            this.powerups.push({ tx, ty, type: cell.powerup, bornAt: this.now })
            cell.powerup = null
          }
          if (b.ownerIsPlayer) this.score += 10
          // на всякий случай: бомба, оказавшаяся в разрушаемой клетке, тоже поджигается
          const trapped = this.bombAt(tx, ty)
          if (trapped && trapped.id !== b.id) trapped.fuse = Math.min(trapped.fuse, CHAIN_MS)
          cells.push({ tx, ty })
          break
        }
        const other = this.bombAt(tx, ty)
        if (other && other.id !== b.id) other.fuse = Math.min(other.fuse, CHAIN_MS)
        cells.push({ tx, ty })
        if (other) break
      }
    }

    this.explosions.push({
      id: this.nextId++,
      cells,
      bornAt: this.now,
      ownerIsPlayer: b.ownerIsPlayer,
    })
    this.dangerCache = null
    this.shake = Math.min(14, this.shake + 4 + b.range * 0.7)
    this.sfx.explosion()
  }

  // --------------------------------------------------------------- pickups

  /**
   * Любая бомба, оказавшаяся в живом взрыве, детонирует (цепная реакция).
   * Покрывает и бомбы, подожжённые лучом в момент детонации, и бомбы,
   * появившиеся в зоне активного взрыва ПОСЛЕ него (например, поставленные ботом).
   */
  private igniteBombsInActiveBlasts() {
    for (const ex of this.explosions) {
      for (const { tx, ty } of ex.cells) {
        const b = this.bombAt(tx, ty)
        if (b) b.fuse = Math.min(b.fuse, CHAIN_MS)
      }
    }
  }

  private checkPickups() {
    const p = this.player
    if (!p.alive) return
    const tx = Math.floor(p.x / TILE)
    const ty = Math.floor(p.y / TILE)
    const idx = this.powerups.findIndex((u) => u.tx === tx && u.ty === ty)
    if (idx < 0) return
    const u = this.powerups.splice(idx, 1)[0]
    this.applyPowerup(u.type)
    this.score += 50
    this.sfx.pickup()
  }

  private applyPowerup(type: PowerupType) {
    switch (type) {
      case 'bomb':
        this.player.maxBombs = Math.min(this.player.maxBombs + 1, MAX_BOMBS_CAP)
        break
      case 'flame':
        this.player.range = Math.min(this.player.range + 1, MAX_RANGE_CAP)
        break
      case 'speed':
        this.speedLevel = Math.min(this.speedLevel + 1, MAX_SPEED_LEVEL)
        break
      case 'sneakers':
        // «кроссовки-скороходы»: refresh the boost timer — several sneakers
        // never give an additional speed multiplier, they just extend it
        this.player.boostUntil = this.now + SNEAKER_MS
        this.sfx.boost()
        break
      case 'life':
        this.lives = Math.min(this.lives + 1, MAX_LIVES_CAP)
        break
    }
  }

  // ----------------------------------------------------------------- deaths

  private kill(e: Entity, byPlayer: boolean) {
    e.alive = false
    e.dyingAt = this.now
    e.path = []
    e.moving = false
    if (e.isBot) {
      if (byPlayer) this.score += 100
      this.shake = Math.min(14, this.shake + 3)
    }
    this.sfx.death()
  }

  private checkDeaths() {
    const active: { tx: number; ty: number; byPlayer: boolean }[] = []
    for (const ex of this.explosions) {
      for (const c of ex.cells) active.push({ ...c, byPlayer: ex.ownerIsPlayer })
    }
    if (active.length === 0) return
    for (const e of this.entities) {
      if (!e.alive) continue
      for (const c of active) {
        const cx = this.tileCenter(c.tx)
        const cy = this.tileCenter(c.ty)
        if (Math.hypot(e.x - cx, e.y - cy) < TILE * 0.6) {
          this.kill(e, c.byPlayer)
          break
        }
      }
    }
  }

  private checkPendingEnd() {
    if (!this.pendingEnd) {
      if (!this.player.alive) {
        this.pendingEnd = { outcome: 'death', at: this.now + 1400 }
      } else if (this.bots.every((b) => !b.alive)) {
        this.pendingEnd = { outcome: 'clear', at: this.now + 1000 }
      }
      return
    }
    if (this.now >= this.pendingEnd.at) this.endRound(this.pendingEnd.outcome)
  }

  private endRound(outcome: RoundOutcome) {
    this.phase = 'ended'
    let livesAfter = this.lives
    if (outcome === 'clear') {
      this.score += 200 + Math.floor(this.timeLeft) * 3
      this.sfx.win()
    } else {
      livesAfter = this.lives - 1
      this.lives = livesAfter
    }
    this.pendingEnd = null
    this.cb.onRoundEnd({ outcome, score: this.score, livesAfter, round: this.round })
    this.emitHud(true)
  }

  // ------------------------------------------------------------------- bots

  private idx(tx: number, ty: number): number {
    return ty * COLS + tx
  }

  /** Danger map cached per frame; invalidated on bomb placement/explosion. */
  private getDanger(): number[] {
    if (!this.dangerCache) this.dangerCache = this.computeDanger()
    return this.dangerCache
  }

  private nearestTile(e: Entity): TilePos {
    return {
      tx: Math.max(0, Math.min(COLS - 1, Math.round((e.x - TILE / 2) / TILE))),
      ty: Math.max(0, Math.min(ROWS - 1, Math.round((e.y - TILE / 2) / TILE))),
    }
  }

  private isWalkable(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return false
    if (this.grid[ty][tx].type !== 'floor') return false
    return !this.bombAt(tx, ty)
  }

  private hasSoftNeighbor(tx: number, ty: number): boolean {
    const dirs: [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
    for (const [dx, dy] of dirs) {
      const x = tx + dx
      const y = ty + dy
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue
      if (this.grid[y][x].type === 'soft') return true
    }
    return false
  }

  /**
   * ETA danger map: for each tile, time in ms until an explosion covers it
   * (0 = exploding now, INF = safe).
   */
  private computeDanger(extra?: Bomb): number[] {
    const danger = new Array<number>(COLS * ROWS).fill(INF)
    for (const ex of this.explosions) {
      for (const c of ex.cells) danger[this.idx(c.tx, c.ty)] = 0
    }
    const bombs = extra ? [...this.bombs, extra] : [...this.bombs]
    const dirs: [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
    for (let iter = 0; iter < 4; iter++) {
      let changed = false
      for (const b of bombs) {
        const bi = this.idx(b.tx, b.ty)
        const eta = Math.min(b.fuse, danger[bi])
        if (eta < danger[bi]) {
          danger[bi] = eta
          changed = true
        }
        if (eta === INF) continue
        for (const [dx, dy] of dirs) {
          for (let i = 1; i <= b.range; i++) {
            const tx = b.tx + dx * i
            const ty = b.ty + dy * i
            if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) break
            const cell = this.grid[ty][tx]
            if (cell.type === 'hard') break
            const ti = this.idx(tx, ty)
            if (eta < danger[ti]) {
              danger[ti] = eta
              changed = true
            }
            if (cell.type === 'soft') break
            if (this.bombAt(tx, ty)) break
          }
        }
      }
      if (!changed) break
    }
    return danger
  }

  /** BFS over walkable tiles; safeOnly tiles must be outside the danger map. */
  private bfs(
    start: TilePos,
    isGoal: (t: TilePos) => boolean,
    danger: number[],
    safeOnly: boolean,
  ): TilePos[] | null {
    const startKey = this.idx(start.tx, start.ty)
    const parent = new Map<number, number>()
    const queue: TilePos[] = [start]
    parent.set(startKey, -1)
    let head = 0
    while (head < queue.length) {
      const cur = queue[head++]
      const curKey = this.idx(cur.tx, cur.ty)
      if (!(cur.tx === start.tx && cur.ty === start.ty) && isGoal(cur)) {
        // reconstruct
        const path: TilePos[] = []
        let k = curKey
        while (k !== startKey && k !== -1) {
          path.push({ tx: k % COLS, ty: Math.floor(k / COLS) })
          k = parent.get(k) ?? -1
        }
        path.reverse()
        return path
      }
      const dirs: [number, number][] = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]
      for (const [dx, dy] of dirs) {
        const nx = cur.tx + dx
        const ny = cur.ty + dy
        if (!this.isWalkable(nx, ny)) continue
        const nk = this.idx(nx, ny)
        if (parent.has(nk)) continue
        if (safeOnly && danger[nk] !== INF) continue
        parent.set(nk, curKey)
        queue.push({ tx: nx, ty: ny })
      }
    }
    return null
  }

  private bfsToSafe(start: TilePos, danger: number[]): TilePos[] | null {
    return this.bfs(start, () => true, danger, true)
  }

  /** Walk to the nearest tile that keeps some distance from every other bot. */
  private bfsSpread(b: Entity, danger: number[]): TilePos[] | null {
    const others = this.bots.filter((o) => o.alive && o.id !== b.id).map((o) => this.nearestTile(o))
    if (others.length === 0) return null
    const start = this.nearestTile(b)
    return this.bfs(start, (t) => {
      return others.every((o) => manhattan(t.tx, t.ty, o.tx, o.ty) >= BOT_AI.spreadDistance)
    }, danger, true)
  }

  private neighborTiles(t: TilePos): TilePos[] {
    return [
      { tx: t.tx + 1, ty: t.ty },
      { tx: t.tx - 1, ty: t.ty },
      { tx: t.tx, ty: t.ty + 1 },
      { tx: t.tx, ty: t.ty - 1 },
    ]
  }

  /**
   * Escape BFS that is aware of arrival times: tiles inside a FUTURE blast may be
   * crossed if the bot will be gone before detonation (with a safety margin).
   * The goal must be a permanently safe tile (danger === INF).
   */
  private bfsEscape(b: Entity, danger: number[]): TilePos[] | null {
    const start = this.nearestTile(b)
    const msPerTile = (TILE / b.speed) * 1000
    const startKey = this.idx(start.tx, start.ty)
    const parent = new Map<number, number>()
    const steps = new Map<number, number>()
    const queue: TilePos[] = [start]
    parent.set(startKey, -1)
    steps.set(startKey, 0)
    let head = 0
    const dirs: [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
    while (head < queue.length) {
      const cur = queue[head++]
      const curKey = this.idx(cur.tx, cur.ty)
      const curSteps = steps.get(curKey) ?? 0
      if (curSteps > 0 && danger[curKey] === INF) {
        const path: TilePos[] = []
        let k = curKey
        while (k !== startKey && k !== -1) {
          path.push({ tx: k % COLS, ty: Math.floor(k / COLS) })
          k = parent.get(k) ?? -1
        }
        path.reverse()
        return path
      }
      for (const [dx, dy] of dirs) {
        const nx = cur.tx + dx
        const ny = cur.ty + dy
        if (!this.isWalkable(nx, ny)) continue
        const nk = this.idx(nx, ny)
        if (parent.has(nk)) continue
        const arrival = (curSteps + 1) * msPerTile
        const d = danger[nk]
        if (d !== INF && d < arrival + 260) continue // would explode on us
        parent.set(nk, curKey)
        steps.set(nk, curSteps + 1)
        queue.push({ tx: nx, ty: ny })
      }
    }
    return null
  }

  private setBotPath(b: Entity, path: TilePos[]) {
    b.path = path
    this.stepBot(b)
  }

  private stepBot(b: Entity) {
    if (b.moving || !b.alive) return
    while (b.path.length > 0) {
      const step = b.path[0]
      if (!this.isWalkable(step.tx, step.ty)) {
        b.path = []
        return
      }
      b.path.shift()
      b.tgtTx = step.tx
      b.tgtTy = step.ty
      b.moving = true
      return
    }
  }

  private botThink(b: Entity) {
    const pos = this.nearestTile(b)
    const danger = this.getDanger()

    // 1. standing in danger -> flee
    if (danger[this.idx(pos.tx, pos.ty)] !== INF) {
      // «паника»: иногда бот не строит оптимальный путь, а просто делает
      // случайный шаг подальше от огня — и иногда погибает
      if (Math.random() < BOT_AI.panicChance) {
        const options = this.neighborTiles(pos).filter(
          (t) => this.isWalkable(t.tx, t.ty) && danger[this.idx(t.tx, t.ty)] > 500,
        )
        if (options.length > 0) {
          this.setBotPath(b, [options[Math.floor(Math.random() * options.length)]])
          return
        }
      }
      const path = this.bfsEscape(b, danger)
      if (path && path.length > 0) {
        this.setBotPath(b, path)
        return
      }
      b.path = []
      return
    }

    // 2. бомба: цель — игрок, ближайший другой бот или мягкая стена.
    // Боты НЕ щадят друг друга: если союзник в будущем взрыве — бомба всё равно ставится.
    const p = this.player
    const pTile = p.alive ? this.nearestTile(p) : null
    const distToPlayer = pTile ? manhattan(pos.tx, pos.ty, pTile.tx, pTile.ty) : 999

    let foe: Entity | null = null
    let foeDist = 999
    for (const o of this.bots) {
      if (!o.alive || o.id === b.id) continue
      const t = this.nearestTile(o)
      const d = manhattan(pos.tx, pos.ty, t.tx, t.ty)
      if (d < foeDist) {
        foeDist = d
        foe = o
      }
    }

    const wantHuntPlayer = pTile && distToPlayer <= 1 && Math.random() < BOT_AI.bombPlayerChance
    const wantHuntBot = foe !== null && foeDist <= 2 && Math.random() < BOT_AI.bombBotChance
    const wantDemolish = this.hasSoftNeighbor(pos.tx, pos.ty) && Math.random() < BOT_AI.demolishChance
    const wantAmbush = pTile && distToPlayer <= 4 && Math.random() < BOT_AI.ambushChance

    if (b.bombsActive < b.maxBombs && (wantHuntPlayer || wantHuntBot || wantDemolish || wantAmbush)) {
      const hypothetical: Bomb = {
        id: -1,
        tx: pos.tx,
        ty: pos.ty,
        fuse: FUSE_MS,
        range: b.range,
        ownerIsPlayer: false,
        ownerId: b.id,
        spawnX: this.tileCenter(pos.tx),
        spawnY: this.tileCenter(pos.ty),
        bornAt: this.now,
      }
      const dangerH = this.computeDanger(hypothetical)
      const escape = this.bfsEscape(b, dangerH)
      // «бестолковость»: иногда бот ставит бомбу без проверенного выхода
      // и гибнет в собственном взрыве (или вместе с жертвой)
      if (escape || Math.random() < BOT_AI.recklessChance) {
        if (this.tryPlaceBomb(b, false)) {
          if (escape) this.setBotPath(b, escape)
          return
        }
      }
    }

    // 3. choose a new target: nearest bot (often) or the player (now rarely)
    if (!b.moving && b.path.length === 0) {
      let path: TilePos[] | null = null
      if (foe && foeDist <= BOT_AI.huntBotRange && Math.random() < BOT_AI.huntBotChance) {
        const ft = this.nearestTile(foe)
        path = this.bfs(pos, (t) => t.tx === ft.tx && t.ty === ft.ty, danger, true)
      }
      if (
        !path &&
        pTile &&
        distToPlayer <= BOT_AI.huntPlayerRange &&
        danger[this.idx(pTile.tx, pTile.ty)] === INF &&
        Math.random() < BOT_AI.huntPlayerChance
      ) {
        path = this.bfs(pos, (t) => t.tx === pTile.tx && t.ty === pTile.ty, danger, true)
      }
      if (!path) {
        path = this.bfs(pos, (t) => this.hasSoftNeighbor(t.tx, t.ty), danger, true)
      }
      if (!path) {
        path = this.bfsSpread(b, danger)
      }
      if (path && path.length > 0) {
        this.setBotPath(b, path)
        return
      }
      // wander
      const options = this.neighborTiles(pos).filter(
        (t) => this.isWalkable(t.tx, t.ty) && danger[this.idx(t.tx, t.ty)] === INF,
      )
      if (options.length > 0) {
        this.setBotPath(b, [options[Math.floor(Math.random() * options.length)]])
      }
    }
  }

  private moveBot(b: Entity, dt: number) {
    if (!b.alive) return
    // emergency reversal: target tile is about to explode while we walk to it
    if (b.moving && this.dangerCache) {
      const curSafe = this.dangerCache[this.idx(b.curTx, b.curTy)] === INF
      const tgtDanger = this.dangerCache[this.idx(b.tgtTx, b.tgtTy)]
      if (tgtDanger !== INF && tgtDanger <= BOT_AI.reverseReactMs && curSafe) {
        const ttx = b.curTx
        const tty = b.curTy
        b.curTx = b.tgtTx
        b.curTy = b.tgtTy
        b.tgtTx = ttx
        b.tgtTy = tty
        b.path = []
        b.nextDecision = 0
      }
    }
    if (!b.moving) {
      this.stepBot(b)
      if (!b.moving) return
    }
    let remaining = (b.speed * dt) / 1000
    while (remaining > 0 && b.moving) {
      const cx = this.tileCenter(b.tgtTx)
      const cy = this.tileCenter(b.tgtTy)
      const d = Math.hypot(cx - b.x, cy - b.y)
      if (d <= remaining) {
        b.x = cx
        b.y = cy
        b.curTx = b.tgtTx
        b.curTy = b.tgtTy
        b.moving = false
        remaining -= d
        this.stepBot(b)
      } else {
        const k = remaining / d
        const prevX = b.x
        const prevY = b.y
        b.x += (cx - b.x) * k
        b.y += (cy - b.y) * k
        if (Math.abs(b.x - prevX) > Math.abs(b.y - prevY)) b.facing = b.x > prevX ? 'right' : 'left'
        else b.facing = b.y > prevY ? 'down' : 'up'
        remaining = 0
      }
    }
    b.animT += dt
  }

  private updateBots(dt: number) {
    this.dangerCache = this.computeDanger()
    for (const b of this.bots) {
      if (!b.alive) continue
      if (this.now >= b.nextDecision) {
        const base = Math.max(
          BOT_AI.thinkMin,
          BOT_AI.thinkBase - this.round * BOT_AI.thinkDecayPerRound,
        )
        b.nextDecision = this.now + base + Math.random() * BOT_AI.thinkJitter
        this.botThink(b)
      }
      this.moveBot(b, dt)
    }
  }

  // -------------------------------------------------------------- particles

  private spawnDebris(tx: number, ty: number) {
    const cx = this.tileCenter(tx)
    const cy = this.tileCenter(ty)
    const colors = ['#a05a2c', '#7a4426', '#c97b4a', '#5a3018']
    for (let i = 0; i < 10; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = 60 + Math.random() * 160
      this.particles.push({
        x: cx + (Math.random() - 0.5) * TILE * 0.6,
        y: cy + (Math.random() - 0.5) * TILE * 0.6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 80,
        life: 500 + Math.random() * 300,
        maxLife: 800,
        size: 3 + Math.random() * 5,
        color: colors[Math.floor(Math.random() * colors.length)],
        gravity: 640,
      })
    }
  }

  private updateParticles(dt: number) {
    const dts = dt / 1000
    for (const p of this.particles) {
      p.life -= dt
      p.vy += p.gravity * dts
      p.x += p.vx * dts
      p.y += p.vy * dts
    }
    this.particles = this.particles.filter((p) => p.life > 0)
  }

  // -------------------------------------------------------------------- hud

  private countdownLabel(): string {
    if (this.phase !== 'countdown') return ''
    return this.countLabelFor(this.now - this.phaseStart)
  }

  /** классический обратный отсчёт: 3 → 2 → 1 → GO! */
  private countLabelFor(t: number): string {
    return t < COUNTDOWN_STEP_MS
      ? '3'
      : t < COUNTDOWN_STEP_MS * 2
        ? '2'
        : t < COUNTDOWN_STEP_MS * 3
          ? '1'
          : 'GO!'
  }

  private emitHud(force = false) {
    const hud: HudState = {
      score: this.score,
      lives: this.lives,
      round: this.round,
      timeLeft: Math.ceil(this.timeLeft),
      bombsActive: this.player.bombsActive,
      maxBombs: this.player.maxBombs,
      range: this.player.range,
      speedLevel: this.speedLevel,
      boostLeftMs: Math.max(0, Math.ceil((this.player.boostUntil - this.now) / 100) * 100),
      phase: this.phase,
      countdownLabel: this.countdownLabel(),
      botsLeft: this.bots.filter((b) => b.alive).length,
      paused: this.paused,
    }
    const key = JSON.stringify(hud)
    if (force || key !== this.lastHudKey) {
      this.lastHudKey = key
      this.cb.onHud(hud)
    }
  }
}
