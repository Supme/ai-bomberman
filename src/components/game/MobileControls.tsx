'use client'

import { useRef, useState } from 'react'
import { Bomb } from 'lucide-react'
import type { Dir } from '@/lib/game/types'

const ALL_DIRS: Dir[] = ['up', 'down', 'left', 'right']

const DIR_ROTATION: Record<Dir, string> = {
  up: '',
  right: 'rotate-90',
  down: 'rotate-180',
  left: '-rotate-90',
}

function sameDirs(a: Set<Dir>, b: Set<Dir>): boolean {
  if (a.size !== b.size) return false
  return ALL_DIRS.every((d) => a.has(d) === b.has(d))
}

function ArrowGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M12 4 L19 14 L5 14 Z" />
    </svg>
  )
}

function ArrowCell({ dir, on, className = '' }: { dir: Dir; on: boolean; className?: string }) {
  return (
    <div
      data-dir={dir}
      data-active={on ? 'true' : 'false'}
      className={`flex items-center justify-center rounded-lg border transition-colors ${
        on
          ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
          : 'border-zinc-700 bg-zinc-900/90 text-zinc-400'
      } ${className}`}
    >
      <ArrowGlyph className={`h-6 w-6 fill-current ${DIR_ROTATION[dir]}`} />
    </div>
  )
}

/** Угловая стрелка-подсказка: подсвечивается, когда активна соответствующая диагональ. */
function DiagCorner({ deg, on, className = '' }: { deg: number; on: boolean; className?: string }) {
  return (
    <div
      aria-hidden
      className={`flex items-center justify-center rounded-lg border transition-colors ${
        on
          ? 'border-amber-500/40 bg-amber-500/10 text-amber-300/90'
          : 'border-zinc-800/60 bg-zinc-900/40 text-zinc-600'
      } ${className}`}
    >
      <div style={{ transform: `rotate(${deg}deg)` }}>
        <ArrowGlyph className="h-4 w-4 fill-current" />
      </div>
    </div>
  )
}

interface DpadControlProps {
  onDir: (dir: Dir, pressed: boolean) => void
  className?: string
}

/**
 * Аналоговый сенсорный D-pad: одна зона касания вместо четырёх отдельных кнопок.
 * Направление (или пара направлений — диагональ, как у геймпада) вычисляется из
 * положения пальца относительно центра пэда (8 секторов по 45°). Движок принимает
 * несколько направлений одновременно, поэтому «срезание» поворотов работает так
 * же, как на клавиатуре: бежишь вверх, добавляешь вправо — свернёшь в ближайшем проёме.
 */
export function DpadControl({ onDir, className = '' }: DpadControlProps) {
  const padRef = useRef<HTMLDivElement | null>(null)
  const pointerIdRef = useRef<number | null>(null)
  const activeRef = useRef<Set<Dir>>(new Set())
  const [active, setActive] = useState<Set<Dir>>(() => new Set())

  const apply = (dirs: Dir[]) => {
    const next = new Set(dirs)
    const prev = activeRef.current
    if (sameDirs(next, prev)) return
    for (const d of ALL_DIRS) {
      if (next.has(d) !== prev.has(d)) onDir(d, next.has(d))
    }
    activeRef.current = next
    setActive(next)
  }

  const dirsAt = (clientX: number, clientY: number): Dir[] => {
    const el = padRef.current
    if (!el) return []
    const rect = el.getBoundingClientRect()
    const dx = clientX - (rect.left + rect.width / 2)
    const dy = clientY - (rect.top + rect.height / 2)
    const half = Math.min(rect.width, rect.height) / 2
    if (Math.hypot(dx, dy) < half * 0.16) return [] // мёртвая зона в центре
    // 8 секторов по 45°: 0° = вправо, 90° = вниз (ось Y экрана смотрит вниз)
    const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360
    switch (Math.round(angle / 45) % 8) {
      case 0:
        return ['right']
      case 1:
        return ['down', 'right']
      case 2:
        return ['down']
      case 3:
        return ['down', 'left']
      case 4:
        return ['left']
      case 5:
        return ['up', 'left']
      case 6:
        return ['up']
      default:
        return ['up', 'right']
    }
  }

  const update = (clientX: number, clientY: number) => apply(dirsAt(clientX, clientY))

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return // второй палец на пэде игнорируем
    e.preventDefault()
    pointerIdRef.current = e.pointerId
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // синтетический pointer (автотесты) не всегда поддерживает capture — не критично
    }
    update(e.clientX, e.clientY)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return
    update(e.clientX, e.clientY)
  }

  const release = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current === null || e.pointerId !== pointerIdRef.current) return
    pointerIdRef.current = null
    apply([])
  }

  const isOn = (d: Dir) => active.has(d)

  return (
    <div
      ref={padRef}
      role="group"
      aria-label="Джойстик движения: ведите палец от центра — в сторону или наискосок (диагонали поддерживаются)"
      className={`relative grid h-44 w-44 shrink-0 touch-none select-none grid-cols-3 grid-rows-3 gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-1.5 shadow-inner ${className}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      <DiagCorner deg={-45} on={isOn('up') && isOn('left')} className="col-start-1 row-start-1" />
      <ArrowCell dir="up" on={isOn('up')} className="col-start-2 row-start-1" />
      <DiagCorner deg={45} on={isOn('up') && isOn('right')} className="col-start-3 row-start-1" />

      <ArrowCell dir="left" on={isOn('left')} className="col-start-1 row-start-2" />
      <div className="flex items-center justify-center">
        <div
          className={`h-2 w-2 rounded-full transition-colors ${
            active.size > 0 ? 'bg-amber-500/70' : 'bg-zinc-700'
          }`}
        />
      </div>
      <ArrowCell dir="right" on={isOn('right')} className="col-start-3 row-start-2" />

      <DiagCorner deg={-135} on={isOn('down') && isOn('left')} className="col-start-1 row-start-3" />
      <ArrowCell dir="down" on={isOn('down')} className="col-start-2 row-start-3" />
      <DiagCorner deg={135} on={isOn('down') && isOn('right')} className="col-start-3 row-start-3" />
    </div>
  )
}

interface BombControlProps {
  onBomb: () => void
  className?: string
}

export function BombControl({ onBomb, className = '' }: BombControlProps) {
  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    onBomb()
  }
  return (
    <button
      type="button"
      aria-label="Положить бомбу"
      className={`flex h-24 w-24 shrink-0 touch-none select-none items-center justify-center rounded-full border-2 border-orange-400/50 bg-gradient-to-b from-orange-500/30 to-red-600/30 text-orange-300 shadow-[0_0_25px_rgba(255,107,53,0.25)] active:scale-95 active:border-orange-400 active:text-orange-200 ${className}`}
      onPointerDown={down}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Bomb className="h-10 w-10" aria-hidden />
    </button>
  )
}
