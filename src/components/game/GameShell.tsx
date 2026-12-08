'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Bomb, Flame, Heart, Play, RotateCcw, Volume2, Zap } from 'lucide-react'
import GameBoard from './GameBoard'
import { Hud } from './Hud'
import { BombControl, DpadControl } from './MobileControls'
import { Leaderboard } from './Leaderboard'
import { Sfx } from '@/lib/game/audio'
import type { GameEngine } from '@/lib/game/engine'
import type { Dir, HudState, LeaderboardEntry, RoundEndResult } from '@/lib/game/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Screen = 'menu' | 'game'

interface GameInit {
  round: number
  score: number
  lives: number
}

const MUTE_KEY = 'ab_muted'
const NAME_KEY = 'ab_name'

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-black/70 p-4 backdrop-blur-sm">
      <div className="max-h-full w-full max-w-md space-y-4 overflow-y-auto rounded-xl border border-amber-500/20 bg-zinc-950/95 p-5 text-center shadow-[0_0_50px_rgba(255,107,53,0.15)] sm:p-6">
        {children}
      </div>
    </div>
  )
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-zinc-300">
      {children}
    </kbd>
  )
}

function PowerupRow({
  icon,
  text,
}: {
  icon: React.ReactNode
  text: string
}) {
  return (
    <div className="flex items-center gap-2 text-sm text-zinc-300">
      {icon}
      <span>{text}</span>
    </div>
  )
}

export default function GameShell() {
  const [screen, setScreen] = useState<Screen>('menu')
  const [hud, setHud] = useState<HudState | null>(null)
  const [gameInit, setGameInit] = useState<GameInit>({ round: 1, score: 0, lives: 3 })
  const [roundKey, setRoundKey] = useState(0)
  const [roundEnd, setRoundEnd] = useState<RoundEndResult | null>(null)
  const [isPaused, setIsPaused] = useState(false)
  const [muted, setMuted] = useState(false)
  const [entries, setEntries] = useState<LeaderboardEntry[]>([])
  const [loadingBoard, setLoadingBoard] = useState(true)
  const [playerName, setPlayerName] = useState('')
  const [submitState, setSubmitState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')
  const [submittedId, setSubmittedId] = useState<string | null>(null)

  const engineRef = useRef<GameEngine | null>(null)
  const [sfx] = useState(() => new Sfx())
  const loadedRef = useRef(false)

  const fetchBoard = useCallback(async () => {
    setLoadingBoard(true)
    try {
      const res = await fetch('/api/scores')
      if (res.ok) {
        const data = (await res.json()) as { scores: LeaderboardEntry[] }
        setEntries(data.scores)
      }
    } catch {
      // ignore network errors silently
    } finally {
      setLoadingBoard(false)
    }
  }, [])

  useEffect(() => {
    setMuted(localStorage.getItem(MUTE_KEY) === '1')
    const savedName = localStorage.getItem(NAME_KEY)
    if (savedName) setPlayerName(savedName)
    loadedRef.current = true
    void fetchBoard()
  }, [fetchBoard])

  useEffect(() => {
    if (!loadedRef.current) return
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
  }, [muted])

  useEffect(() => {
    if (!loadedRef.current) return
    if (playerName) localStorage.setItem(NAME_KEY, playerName)
  }, [playerName])

  const startGame = useCallback(() => {
    sfx.unlock()
    setGameInit({ round: 1, score: 0, lives: 3 })
    setRoundKey((k) => k + 1)
    setRoundEnd(null)
    setIsPaused(false)
    setSubmitState('idle')
    setSubmittedId(null)
    setScreen('game')
  }, [sfx])

  const handleHud = useCallback((h: HudState) => setHud(h), [])
  const handleRoundEnd = useCallback((r: RoundEndResult) => setRoundEnd(r), [])
  const handleReady = useCallback((e: GameEngine) => {
    engineRef.current = e
  }, [])
  const handleDir = useCallback((dir: Dir, pressed: boolean) => {
    engineRef.current?.setInputDir(dir, pressed)
  }, [])
  const handleBomb = useCallback(() => {
    engineRef.current?.pressBomb()
  }, [])
  const togglePause = useCallback(() => {
    if (!roundEnd) setIsPaused((p) => !p)
  }, [roundEnd])
  const toggleMute = useCallback(() => setMuted((m) => !m), [])

  const nextRound = useCallback(() => {
    if (!roundEnd) return
    setGameInit({ round: roundEnd.round + 1, score: roundEnd.score, lives: roundEnd.livesAfter })
    setRoundKey((k) => k + 1)
    setRoundEnd(null)
    setIsPaused(false)
  }, [roundEnd])

  const retryRound = useCallback(() => {
    setGameInit((g) => ({
      round: g.round,
      score: g.score,
      lives: Math.max(1, roundEnd?.livesAfter ?? g.lives),
    }))
    setRoundKey((k) => k + 1)
    setRoundEnd(null)
    setIsPaused(false)
  }, [roundEnd])

  const quitToMenu = useCallback(() => {
    setScreen('menu')
    setRoundEnd(null)
    setIsPaused(false)
    setHud(null)
    void fetchBoard()
  }, [fetchBoard])

  const gameOver = roundEnd !== null && roundEnd.livesAfter <= 0

  const submitScore = useCallback(async () => {
    if (!roundEnd || submitState === 'sending') return
    const name = playerName.trim() || 'Игрок'
    setSubmitState('sending')
    try {
      const res = await fetch('/api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, score: roundEnd.score, rounds: roundEnd.round }),
      })
      if (!res.ok) throw new Error('failed')
      const data = (await res.json()) as { entry: LeaderboardEntry; scores: LeaderboardEntry[] }
      setEntries(data.scores)
      setSubmittedId(data.entry.id)
      setSubmitState('done')
    } catch {
      setSubmitState('error')
    }
  }, [roundEnd, playerName, submitState])

  return (
    <div className="flex min-h-dvh flex-col bg-[radial-gradient(ellipse_at_top,#1c130c_0%,#0a0a0b_65%)] text-zinc-100">
      {/* coarse-land: в ландшафте вертикали мало — сжимаем отступы, чтобы поле было выше */}
      <main className="flex flex-1 flex-col items-center gap-3 px-0 py-4 fine-wide:gap-4 fine-wide:px-2 fine-wide:py-6 coarse-land:gap-2 coarse-land:py-1.5">
        {/* На сенсорных экранах меню во всю ширину — без жёлобов и лимитов */}
        {screen === 'menu' ? (
          <div className="w-full max-w-[720px] space-y-6 px-1 coarse:max-w-none coarse:px-0">
            <div className="space-y-2 text-center">
              <h1 className="text-4xl font-black leading-tight tracking-tight sm:text-6xl">
                <span className="bg-gradient-to-b from-amber-200 via-amber-400 to-orange-600 bg-clip-text text-transparent drop-shadow-[0_0_30px_rgba(255,107,53,0.35)]">
                  AI BOMBERMAN
                </span>
              </h1>
            </div>

            <div className="flex justify-center">
              <Button
                size="lg"
                onClick={startGame}
                className="h-14 border border-amber-400/40 bg-gradient-to-b from-amber-500 to-orange-600 px-10 text-lg font-bold text-zinc-950 shadow-[0_0_40px_rgba(255,107,53,0.35)] hover:from-amber-400 hover:to-orange-500"
              >
                <Play className="mr-2 h-5 w-5" aria-hidden />
                Начать игру
              </Button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                <h2 className="mb-3 font-mono text-sm font-bold uppercase tracking-wider text-amber-400">
                  Управление
                </h2>
                <div className="space-y-2 text-sm text-zinc-300">
                  <div className="flex items-center justify-between gap-2">
                    <span>Движение</span>
                    <span className="flex gap-1">
                      <Kbd>W</Kbd>
                      <Kbd>A</Kbd>
                      <Kbd>S</Kbd>
                      <Kbd>D</Kbd>
                      <span className="text-zinc-600">/</span>
                      <Kbd>←↑↓→</Kbd>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Бомба</span>
                    <Kbd>Пробел</Kbd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Пауза</span>
                    <Kbd>P</Kbd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Звук</span>
                    <Kbd>M</Kbd>
                  </div>
                  <p className="pt-1 text-xs text-zinc-500">
                    На телефоне — сенсорный джойстик с диагоналями (как у геймпада) и кнопка
                    бомбы: ведите палец от центра в сторону или наискосок.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                <h2 className="mb-3 font-mono text-sm font-bold uppercase tracking-wider text-amber-400">
                  Бонусы и очки
                </h2>
                <div className="space-y-2">
                  <PowerupRow
                    icon={<Bomb className="h-4 w-4 text-orange-400" aria-hidden />}
                    text="+1 бомба · +50 очков"
                  />
                  <PowerupRow
                    icon={<Flame className="h-4 w-4 text-orange-500" aria-hidden />}
                    text="+1 радиус взрыва · +50"
                  />
                  <PowerupRow
                    icon={<Zap className="h-4 w-4 text-yellow-400" aria-hidden />}
                    text="+скорость · +50"
                  />
                  <PowerupRow
                    icon={<Heart className="h-4 w-4 text-red-400" aria-hidden />}
                    text="+1 жизнь · +50"
                  />
                  <p className="pt-1 text-xs text-zinc-500">
                    Кирпичная стена +10 · бот +100 · бонус за раунд и оставшееся время.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
              <h2 className="mb-2 font-mono text-sm font-bold uppercase tracking-wider text-amber-400">
                Таблица лидеров
              </h2>
              <Leaderboard entries={entries} loading={loadingBoard} />
            </div>
          </div>
        ) : (
          <>
            {hud && (
              <Hud hud={hud} muted={muted} onToggleMute={toggleMute} onPauseToggle={togglePause} />
            )}
            {/* Управление и поле в одном flex-контейнере: в ландшафте (coarse-land)
                джойстик и кнопка бомбы встают ПО БОКАМ поля — экран используется целиком,
                в портрете они идут в ряду под полем. Порядок DOM фиксированный, канвас
                не перемонтируется — раскладку меняют только CSS-варианты. */}
            <div className="flex w-full flex-1 min-h-0 flex-col items-center gap-3 coarse-land:flex-row coarse-land:justify-between coarse-land:gap-4 coarse-land:px-2">
              <DpadControl
                onDir={handleDir}
                className="hidden coarse-land:order-1 coarse-land:grid coarse-land:h-48 coarse-land:w-48"
              />
              <div className="relative order-1 w-full overflow-hidden rounded-none border-0 shadow-[0_0_60px_rgba(255,107,53,0.12)] fine-wide:max-w-[720px] fine-wide:rounded-xl fine-wide:border fine-wide:border-amber-500/20 coarse-port:max-w-[min(100%,calc((100dvh_-_360px)*1.15385))] coarse-land:order-2 coarse-land:h-[calc(100dvh_-_120px)] coarse-land:w-auto coarse-land:rounded-xl coarse-land:border coarse-land:border-amber-500/20">
              <GameBoard
                key={roundKey}
                round={gameInit.round}
                startScore={gameInit.score}
                startLives={gameInit.lives}
                muted={muted}
                paused={isPaused || roundEnd !== null}
                sfx={sfx}
                onHud={handleHud}
                onRoundEnd={handleRoundEnd}
                onReady={handleReady}
                onPauseToggle={togglePause}
                onMuteToggle={toggleMute}
              />

              {hud?.phase === 'countdown' && !roundEnd && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span
                    key={hud.countdownLabel}
                    className="animate-pulse text-7xl font-black text-amber-400 drop-shadow-[0_0_25px_rgba(251,191,36,0.6)]"
                  >
                    {hud.countdownLabel}
                  </span>
                </div>
              )}

              {isPaused && !roundEnd && (
                <Overlay>
                  <h2 className="text-2xl font-black text-amber-400">ПАУЗА</h2>
                  <div className="flex flex-col gap-2">
                    <Button
                      onClick={togglePause}
                      className="border border-amber-400/40 bg-gradient-to-b from-amber-500 to-orange-600 font-bold text-zinc-950 hover:from-amber-400 hover:to-orange-500"
                    >
                      <Play className="mr-2 h-4 w-4" aria-hidden />
                      Продолжить
                    </Button>
                    <Button
                      variant="outline"
                      onClick={retryRound}
                      className="border-zinc-700 bg-zinc-900 hover:bg-zinc-800"
                    >
                      <RotateCcw className="mr-2 h-4 w-4" aria-hidden />
                      Заново раунд
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={quitToMenu}
                      className="text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                    >
                      В меню
                    </Button>
                  </div>
                </Overlay>
              )}

              {roundEnd && !gameOver && (
                <Overlay>
                  <h2 className="text-2xl font-black text-amber-400">
                    {roundEnd.outcome === 'clear'
                      ? `Раунд ${roundEnd.round} пройден!`
                      : roundEnd.outcome === 'timeup'
                        ? 'Время вышло!'
                        : 'Вас подорвали!'}
                  </h2>
                  <p className="font-mono text-lg text-zinc-200">
                    Счёт: <span className="font-bold text-amber-400">{roundEnd.score.toLocaleString('ru-RU')}</span>
                  </p>
                  {roundEnd.outcome !== 'clear' && (
                    <p className="text-sm text-zinc-400">
                      Осталось жизней: <span className="font-bold text-red-400">{roundEnd.livesAfter}</span>
                    </p>
                  )}
                  <div className="flex flex-col gap-2">
                    <Button
                      onClick={roundEnd.outcome === 'clear' ? nextRound : retryRound}
                      className="border border-amber-400/40 bg-gradient-to-b from-amber-500 to-orange-600 font-bold text-zinc-950 hover:from-amber-400 hover:to-orange-500"
                    >
                      {roundEnd.outcome === 'clear' ? 'Следующий раунд' : 'Ещё раз'}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={quitToMenu}
                      className="text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                    >
                      В меню
                    </Button>
                  </div>
                </Overlay>
              )}

              {roundEnd && gameOver && (
                <Overlay>
                  <h2 className="text-3xl font-black text-red-500 drop-shadow-[0_0_20px_rgba(239,68,68,0.4)]">
                    ИГРА ОКОНЧЕНА
                  </h2>
                  <p className="font-mono text-xl text-zinc-200">
                    Итог: <span className="font-bold text-amber-400">{roundEnd.score.toLocaleString('ru-RU')}</span>
                  </p>
                  {submitState !== 'done' ? (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <Input
                          value={playerName}
                          onChange={(e) => setPlayerName(e.target.value.slice(0, 16))}
                          placeholder="Ваше имя"
                          maxLength={16}
                          className="border-zinc-700 bg-zinc-900 text-center"
                        />
                        <Button
                          onClick={() => void submitScore()}
                          disabled={submitState === 'sending'}
                          className="border border-amber-400/40 bg-gradient-to-b from-amber-500 to-orange-600 font-bold text-zinc-950 hover:from-amber-400 hover:to-orange-500"
                        >
                          {submitState === 'sending' ? '...' : 'Сохранить'}
                        </Button>
                      </div>
                      {submitState === 'error' && (
                        <p className="text-xs text-red-400">Не удалось сохранить. Попробуйте ещё раз.</p>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-green-400">Результат сохранён!</p>
                  )}
                  <Leaderboard entries={entries} loading={loadingBoard} highlightId={submittedId} />
                  <div className="flex flex-col gap-2">
                    <Button
                      onClick={startGame}
                      className="border border-amber-400/40 bg-gradient-to-b from-amber-500 to-orange-600 font-bold text-zinc-950 hover:from-amber-400 hover:to-orange-500"
                    >
                      <RotateCcw className="mr-2 h-4 w-4" aria-hidden />
                      Играть снова
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={quitToMenu}
                      className="text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                    >
                      В меню
                    </Button>
                  </div>
                </Overlay>
              )}
              </div>
              <BombControl
                onBomb={handleBomb}
                className="hidden coarse-land:order-3 coarse-land:flex coarse-land:h-28 coarse-land:w-28"
              />
              {/* Портрет: управление в ряду под полем (во всю ширину, без лимита 720px) */}
              <div className="order-4 hidden w-full shrink-0 items-center justify-between px-2 coarse-port:flex">
                <DpadControl onDir={handleDir} />
                <BombControl onBomb={handleBomb} />
              </div>
            </div>

            <p className="hidden text-xs text-zinc-600 fine-wide:block">
              Стрелки / WASD — движение · Пробел — бомба · P — пауза · M — звук
            </p>
          </>
        )}
      </main>

      <footer className="mt-auto border-t border-zinc-900 py-3 text-center text-xs text-zinc-600">
        AI Bomberman · Next.js + Canvas · сделано с ♥ для классики
      </footer>
    </div>
  )
}
