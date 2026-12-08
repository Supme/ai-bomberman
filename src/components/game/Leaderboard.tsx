'use client'

import { Trophy } from 'lucide-react'
import type { LeaderboardEntry } from '@/lib/game/types'

const RANK_STYLE = [
  'bg-amber-400/20 text-amber-300 border-amber-400/40',
  'bg-zinc-300/15 text-zinc-200 border-zinc-300/40',
  'bg-orange-700/25 text-orange-300 border-orange-700/50',
]

export function Leaderboard({
  entries,
  loading,
  highlightId,
}: {
  entries: LeaderboardEntry[]
  loading: boolean
  highlightId?: string | null
}) {
  if (loading) {
    return (
      <div className="space-y-2 py-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-9 animate-pulse rounded-md bg-zinc-900" />
        ))}
      </div>
    )
  }
  if (entries.length === 0) {
    return <p className="py-6 text-center text-sm text-zinc-500">Рекордов пока нет — станьте первым!</p>
  }
  return (
    <ol className="space-y-1.5 py-1">
      {entries.map((e, i) => (
        <li
          key={e.id}
          className={`flex items-center gap-3 rounded-md border px-3 py-1.5 ${
            e.id === highlightId
              ? 'border-amber-400/50 bg-amber-400/10'
              : 'border-transparent bg-zinc-900/60'
          }`}
        >
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-bold ${
              i < 3 ? RANK_STYLE[i] : 'border-zinc-800 bg-zinc-900 text-zinc-400'
            }`}
          >
            {i < 3 ? <Trophy className="h-3.5 w-3.5" aria-hidden /> : i + 1}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm text-zinc-200">{e.name}</span>
          <span className="shrink-0 font-mono text-xs text-zinc-500">раунд {e.rounds}</span>
          <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-amber-400">
            {e.score.toLocaleString('ru-RU')}
          </span>
        </li>
      ))}
    </ol>
  )
}
