'use client'

import { Bot, Bomb, Flame, Footprints, Heart, Pause, Play, Timer, Volume2, VolumeX, Zap } from 'lucide-react'
import type { HudState } from '@/lib/game/types'
import { Button } from '@/components/ui/button'

function formatTime(s: number): string {
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${m}:${String(sec).padStart(2, '0')}`
}

function Chip({
  icon,
  value,
  title,
  className,
}: {
  icon: React.ReactNode
  value: React.ReactNode
  title: string
  className?: string
}) {
  return (
    <div
      title={title}
      className={`flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-xs ${
        className ?? 'border-zinc-800 bg-zinc-900/80 text-zinc-300'
      }`}
    >
      {icon}
      <span>{value}</span>
    </div>
  )
}

interface HudProps {
  hud: HudState
  muted: boolean
  onToggleMute: () => void
  onPauseToggle: () => void
}

export function Hud({ hud, muted, onToggleMute, onPauseToggle }: HudProps) {
  const hearts = Math.min(hud.lives, 6)
  return (
    <div className="flex w-full max-w-[720px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-1 md:px-0 coarse:max-w-none coarse:px-0">
      <div className="flex items-center gap-2 sm:gap-3">
        <div
          className="flex items-center gap-0.5"
          title={`Жизни: ${hud.lives}`}
          aria-label={`Жизни: ${hud.lives}`}
        >
          {Array.from({ length: hearts }).map((_, i) => (
            <Heart key={i} className="h-4 w-4 fill-red-500 text-red-500" aria-hidden />
          ))}
          {hud.lives > 6 && (
            <span className="ml-1 font-mono text-xs text-red-400">+{hud.lives - 6}</span>
          )}
          {hud.lives <= 0 && <span className="font-mono text-xs text-red-400">—</span>}
        </div>
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-xs text-amber-300">
          Раунд {hud.round}
        </div>
        <Chip icon={<Bot className="h-3.5 w-3.5 text-rose-400" aria-hidden />} value={hud.botsLeft} title="Осталось ботов" />
      </div>

      <div
        className="font-mono text-xl font-bold tabular-nums text-amber-400 drop-shadow-[0_0_12px_rgba(251,191,36,0.35)] sm:text-2xl"
        aria-label={`Счёт: ${hud.score}`}
      >
        {hud.score.toLocaleString('ru-RU')}
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <Chip
          icon={<Timer className={`h-3.5 w-3.5 ${hud.timeLeft <= 30 ? 'text-red-400' : 'text-zinc-400'}`} aria-hidden />}
          value={
            <span className={hud.timeLeft <= 30 ? 'text-red-400' : ''}>{formatTime(hud.timeLeft)}</span>
          }
          title="Время раунда"
        />
        <Chip icon={<Bomb className="h-3.5 w-3.5 text-orange-400" aria-hidden />} value={`${hud.bombsActive}/${hud.maxBombs}`} title="Бомбы" />
        <Chip icon={<Flame className="h-3.5 w-3.5 text-orange-500" aria-hidden />} value={hud.range} title="Радиус взрыва" />
        <Chip icon={<Zap className="h-3.5 w-3.5 text-yellow-400" aria-hidden />} value={hud.speedLevel} title="Скорость" />
        {hud.boostLeftMs > 0 && (
          <Chip
            icon={<Footprints className="h-3.5 w-3.5 text-emerald-400" aria-hidden />}
            value={<span className="text-emerald-300 tabular-nums">{(hud.boostLeftMs / 1000).toFixed(1)}с</span>}
            title="Кроссовки-скороходы: ускорение активно"
            className="border-emerald-500/40 bg-emerald-500/10"
          />
        )}
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8 border-zinc-800 bg-zinc-900/80 hover:bg-zinc-800"
            onClick={onPauseToggle}
            aria-label={hud.paused ? 'Продолжить' : 'Пауза'}
          >
            {hud.paused ? <Play className="h-4 w-4" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />}
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8 border-zinc-800 bg-zinc-900/80 hover:bg-zinc-800"
            onClick={onToggleMute}
            aria-label={muted ? 'Включить звук' : 'Выключить звук'}
          >
            {muted ? <VolumeX className="h-4 w-4" aria-hidden /> : <Volume2 className="h-4 w-4" aria-hidden />}
          </Button>
        </div>
      </div>
    </div>
  )
}
