import { COLS, ROWS, SPAWNS } from './constants'
import type { Cell, PowerupType } from './types'

const POWERUP_WEIGHTS: [PowerupType, number][] = [
  ['flame', 32],
  ['bomb', 26],
  ['speed', 20],
  ['sneakers', 12],
  ['life', 5],
]

const TOTAL_WEIGHT = POWERUP_WEIGHTS.reduce((s, [, w]) => s + w, 0)

function pickPowerup(): PowerupType {
  let r = Math.random() * TOTAL_WEIGHT
  for (const [type, w] of POWERUP_WEIGHTS) {
    r -= w
    if (r <= 0) return type
  }
  return 'flame'
}

function manhattan(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by)
}

export function generateLevel(round: number): Cell[][] {
  const density = Math.min(0.42 + round * 0.03, 0.62)

  const grid: Cell[][] = []
  for (let y = 0; y < ROWS; y++) {
    const row: Cell[] = []
    for (let x = 0; x < COLS; x++) {
      const border = x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1
      const pillar = x % 2 === 0 && y % 2 === 0
      row.push({ type: border || pillar ? 'hard' : 'floor', powerup: null })
    }
    grid.push(row)
  }

  // protected zones around all spawn points
  const protectedTiles = new Set<string>()
  for (const [sx, sy] of SPAWNS) {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (manhattan(x, y, sx, sy) <= 2) protectedTiles.add(`${x},${y}`)
      }
    }
  }

  // fill soft walls
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      const cell = grid[y][x]
      if (cell.type !== 'floor') continue
      if (protectedTiles.has(`${x},${y}`)) continue
      if (Math.random() < density) cell.type = 'soft'
    }
  }

  // distribute powerups hidden under soft walls
  const softTiles: [number, number][] = []
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (grid[y][x].type === 'soft') softTiles.push([x, y])
    }
  }
  for (const [x, y] of softTiles) {
    if (Math.random() < 0.3) grid[y][x].powerup = pickPowerup()
  }
  // guarantee minimum number of powerups
  let count = 0
  for (const [x, y] of softTiles) if (grid[y][x].powerup) count++
  let guard = softTiles.length * 2
  while (count < 5 && guard-- > 0) {
    const [x, y] = softTiles[Math.floor(Math.random() * softTiles.length)]
    if (!grid[y][x].powerup) {
      grid[y][x].powerup = pickPowerup()
      count++
    }
  }

  return grid
}
