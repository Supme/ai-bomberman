import type { Dir } from './types'

export const COLS = 15
export const ROWS = 13
export const TILE = 48
export const BOARD_W = COLS * TILE // 720
export const BOARD_H = ROWS * TILE // 624

export const ENTITY_R = TILE * 0.34

export const FUSE_MS = 2200
export const CHAIN_MS = 70
export const EXPLOSION_MS = 520
/** how long the bomb visually rolls from the entity to its tile centre */
export const BOMB_SPAWN_EASE_MS = 130

export const ROUND_TIME = 180
/** pre-round countdown: one second per digit (3 · 2 · 1), then a short «GO!» */
export const COUNTDOWN_STEP_MS = 1000
export const COUNTDOWN_MS = COUNTDOWN_STEP_MS * 3 + 800

export const PLAYER_BASE_SPEED = 150
export const SPEED_PER_LEVEL = 0.12
export const MAX_SPEED_LEVEL = 5
/** duration of the sneakers («кроссовки-скороходы») temporary speed boost */
export const SNEAKER_MS = 10_000
/** speed multiplier while the sneakers boost is active (never stacks) */
export const SNEAKER_MULT = 1.55
export const MAX_BOMBS_CAP = 6
export const MAX_RANGE_CAP = 8
export const MAX_LIVES_CAP = 9

/** Spawn points: player first, then bots (corners + mid-edges) */
export const SPAWNS: [number, number][] = [
  [1, 1],
  [COLS - 2, 1],
  [1, ROWS - 2],
  [COLS - 2, ROWS - 2],
  [7, 1],
  [7, ROWS - 2],
]

export const BOT_COLORS = ['#ef476f', '#c1121f', '#9d4edd', '#ff7b00', '#b5179e', '#e5383b']

// ---------------------------------------------------------------- bot AI
// Тумблеры сложности ботов: «глупее» = проще для игрока.
// Боты охотятся и на других ботов, так что часть раундов заканчивается
// из-за боя ботов между собой.
export const BOT_AI = {
  /** скорость бота как доля базовой скорости игрока */
  baseSpeedMult: 0.6,
  speedPerRound: 0.03,
  maxSpeedMult: 0.8,
  /** максимум одновременных бомб и дальность взрыва бота */
  maxBombs: 2,
  baseRange: 2,
  rangePerRounds: 4,
  maxRange: 3,
  /** интервал «размышлений»: thinkBase - round*thinkDecayPerRound (не ниже thinkMin) + jitter */
  thinkBase: 500,
  thinkDecayPerRound: 15,
  thinkMin: 320,
  thinkJitter: 200,
  /** шанс сбежать случайным шагом вместо оптимального пути (паника) */
  panicChance: 0.25,
  /** шанс поставить бомбу без проверенного выхода — бот может загнуться в своём взрыве */
  recklessChance: 0.25,
  /** атака игрока */
  bombPlayerChance: 0.45, // игрок в соседней плитке
  huntPlayerChance: 0.3, // преследовать игрока
  huntPlayerRange: 4,
  ambushChance: 0.05, // засада: игрок в пределах 4 плиток
  /** атака ближайшего другого бота */
  bombBotChance: 0.55, // бот в пределах 2 плиток
  huntBotChance: 0.45, // преследовать бота
  huntBotRange: 5,
  /** ломать мягкие стены */
  demolishChance: 0.5,
  /** минимальная манхэттен-дистанция до других ботов при «разбегании» */
  spreadDistance: 3,
  /** задержка реакции, мс: сколько времени бот не замечает, что плитка-цель вот-вот взорвётся */
  reverseReactMs: 250,
}

export const DIR_VEC: Record<Dir, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
}

export const KEY_TO_DIR: Record<string, Dir> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
}
