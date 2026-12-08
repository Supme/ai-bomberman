'use client'

import { useEffect, useRef } from 'react'
import { BOARD_H, BOARD_W, KEY_TO_DIR } from '@/lib/game/constants'
import { GameEngine } from '@/lib/game/engine'
import { render } from '@/lib/game/renderer'
import type { Sfx } from '@/lib/game/audio'
import type { HudState, RoundEndResult } from '@/lib/game/types'

interface GameBoardProps {
  round: number
  startScore: number
  startLives: number
  muted: boolean
  paused: boolean
  sfx: Sfx
  onHud: (h: HudState) => void
  onRoundEnd: (r: RoundEndResult) => void
  onReady: (engine: GameEngine) => void
  onPauseToggle: () => void
  onMuteToggle: () => void
}

export default function GameBoard(props: GameBoardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<GameEngine | null>(null)
  const cbRef = useRef(props)
  useEffect(() => {
    cbRef.current = props
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    // Поле может занимать любую ширину (мобильные full-bleed, сенсорные
    // экраны шире 720px) — держим внутреннее разрешение канваса равным
    // физическому размеру, чтобы картинка оставалась чёткой на любом масштабе
    const fitCanvas = () => {
      const rect = canvas.getBoundingClientRect()
      const dprNow = Math.min(window.devicePixelRatio || 1, 3)
      const w = Math.max(1, Math.round(rect.width * dprNow))
      if (canvas.width !== w) {
        canvas.width = w
        canvas.height = Math.max(1, Math.round((w * BOARD_H) / BOARD_W))
      }
    }
    fitCanvas()
    const ro = new ResizeObserver(fitCanvas)
    ro.observe(canvas)
    window.addEventListener('resize', fitCanvas)

    const { sfx } = cbRef.current
    const engine = new GameEngine(
      cbRef.current.round,
      cbRef.current.startScore,
      cbRef.current.startLives,
      sfx,
      {
        onHud: (h) => cbRef.current.onHud(h),
        onRoundEnd: (r) => cbRef.current.onRoundEnd(r),
      },
    )
    engineRef.current = engine
    cbRef.current.onReady(engine)

    const ctx = canvas.getContext('2d')
    let raf = 0
    let last = performance.now()
    const loop = (t: number) => {
      const dt = t - last
      last = t
      engine.update(dt)
      if (ctx) render(ctx, engine, canvas.width / BOARD_W)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

    // Печатает ли пользователь в текстовое поле (имя игрока на экране Game Over и т.п.):
    // в этом случае игровые клавиши не перехватываем, иначе буквы Ц/Ф/Ы/В (KeyW/KeyA/KeyS/KeyD),
    // З/Ь (KeyP/KeyM), пробел и стрелки не попадут в input, а P/M ещё и дёргают паузу/звук
    const isEditableTarget = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (!el) return false
      return (
        el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        el.isContentEditable
      )
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e)) return
      const dir = KEY_TO_DIR[e.code]
      if (dir) {
        engine.setInputDir(dir, true)
        e.preventDefault()
        return
      }
      if (e.code === 'Space') {
        if (!e.repeat) engine.pressBomb()
        e.preventDefault()
        return
      }
      if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) {
        cbRef.current.onPauseToggle()
        e.preventDefault()
        return
      }
      if (e.code === 'KeyM' && !e.repeat) {
        cbRef.current.onMuteToggle()
        e.preventDefault()
      }
    }
    // keyup обрабатываем ВСЕГДА (даже над input): отпускание клавиши движения
    // не должно «залипать», если кнопку отпустили над текстовым полем
    const onKeyUp = (e: KeyboardEvent) => {
      const dir = KEY_TO_DIR[e.code]
      if (dir) engine.setInputDir(dir, false)
    }
    // При фокусе в текстовое поле сбрасываем зажатые направления,
    // чтобы персонаж не продолжал идти, пока пользователь печатает имя
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.isContentEditable)
      ) {
        engine.clearInput()
      }
    }
    const onBlur = () => engine.clearInput()
    const unlock = () => sfx.unlock()

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    document.addEventListener('focusin', onFocusIn)
    window.addEventListener('blur', onBlur)
    window.addEventListener('pointerdown', unlock, { once: true })

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('resize', fitCanvas)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      document.removeEventListener('focusin', onFocusIn)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('pointerdown', unlock)
      engine.clearInput()
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    engineRef.current?.setPaused(props.paused)
  }, [props.paused])

  useEffect(() => {
    props.sfx.setMuted(props.muted)
  }, [props.muted, props.sfx])

  return (
    <canvas
      ref={canvasRef}
      className="block h-auto w-full touch-none select-none"
      aria-label="Игровое поле AI Bomberman"
      role="img"
    />
  )
}
