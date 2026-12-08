export type TileType = 'floor' | 'hard' | 'soft'

export type PowerupType = 'bomb' | 'flame' | 'speed' | 'life' | 'sneakers'

export type Dir = 'up' | 'down' | 'left' | 'right'

export type RoundOutcome = 'clear' | 'death' | 'timeup'

export interface Cell {
  type: TileType
  powerup: PowerupType | null
}

export interface Bomb {
  id: number
  tx: number
  ty: number
  fuse: number
  range: number
  ownerIsPlayer: boolean
  ownerId: number
  /** where the bomb visually popped out (entity position on placement) */
  spawnX: number
  spawnY: number
  bornAt: number
}

export interface TilePos {
  tx: number
  ty: number
}

export interface Explosion {
  id: number
  cells: TilePos[]
  bornAt: number
  ownerIsPlayer: boolean
}

export interface Entity {
  id: number
  isBot: boolean
  x: number
  y: number
  speed: number
  alive: boolean
  dyingAt: number | null
  facing: Dir
  maxBombs: number
  range: number
  /** engine-time until which the sneakers speed boost is active (0 = none) */
  boostUntil: number
  bombsActive: number
  passBombId: number | null
  color: string
  // rail-based movement (bots)
  curTx: number
  curTy: number
  tgtTx: number
  tgtTy: number
  moving: boolean
  nextDecision: number
  path: TilePos[]
  animT: number
}

export interface RevealedPowerup {
  tx: number
  ty: number
  type: PowerupType
  bornAt: number
}

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  color: string
  gravity: number
}

export interface HudState {
  score: number
  lives: number
  round: number
  timeLeft: number
  bombsActive: number
  maxBombs: number
  range: number
  speedLevel: number
  /** ms remaining of the sneakers speed boost (rounded to 100ms, 0 = inactive) */
  boostLeftMs: number
  phase: 'countdown' | 'playing' | 'ended'
  countdownLabel: string
  botsLeft: number
  paused: boolean
}

export interface RoundEndResult {
  outcome: RoundOutcome
  score: number
  livesAfter: number
  round: number
}

export interface LeaderboardEntry {
  id: string
  name: string
  score: number
  rounds: number
  createdAt: string
}
