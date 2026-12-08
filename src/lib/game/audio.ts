/**
 * Lightweight WebAudio synth for game SFX.
 * All sounds are generated procedurally — no asset files needed.
 */
export class Sfx {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  muted = false

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      this.ctx = new AC()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.3
      this.master.connect(this.ctx.destination)

      const len = Math.floor(this.ctx.sampleRate * 0.6)
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
      const data = this.noiseBuffer.getChannelData(0)
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  /** Call from a user gesture to unlock audio on mobile */
  unlock() {
    this.ensure()
  }

  setMuted(m: boolean) {
    this.muted = m
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    slideTo?: number,
    delay = 0,
  ) {
    const ctx = this.ensure()
    if (!ctx || !this.master || this.muted) return
    const t0 = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur)
    gain.gain.setValueAtTime(vol, t0)
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur)
    osc.connect(gain)
    gain.connect(this.master)
    osc.start(t0)
    osc.stop(t0 + dur + 0.02)
  }

  private noise(dur: number, vol: number, cutoff: number, delay = 0) {
    const ctx = this.ensure()
    if (!ctx || !this.master || !this.noiseBuffer || this.muted) return
    const t0 = ctx.currentTime + delay
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(cutoff, t0)
    filter.frequency.exponentialRampToValueAtTime(60, t0 + dur)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(vol, t0)
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    src.start(t0)
    src.stop(t0 + dur + 0.02)
  }

  place() {
    this.tone(190, 0.09, 'square', 0.45, 95)
  }

  explosion() {
    this.noise(0.5, 0.85, 1100)
    this.tone(72, 0.42, 'sine', 0.9, 38)
  }

  pickup() {
    this.tone(523, 0.08, 'square', 0.4)
    this.tone(659, 0.08, 'square', 0.4, undefined, 0.07)
    this.tone(784, 0.12, 'square', 0.4, undefined, 0.14)
  }

  /** sneakers («кроссовки-скороходы»): quick rising zip */
  boost() {
    this.tone(330, 0.22, 'sawtooth', 0.28, 1320)
    this.tone(660, 0.14, 'square', 0.22, undefined, 0.16)
  }

  death() {
    this.tone(420, 0.55, 'sawtooth', 0.5, 70)
    this.tone(300, 0.55, 'square', 0.3, 55, 0.08)
  }

  win() {
    const notes = [523, 659, 784, 1046]
    notes.forEach((f, i) => this.tone(f, 0.16, 'square', 0.4, undefined, i * 0.11))
  }

  tick() {
    this.tone(880, 0.06, 'square', 0.35)
  }

  count() {
    this.tone(440, 0.09, 'square', 0.35)
  }

  go() {
    this.tone(880, 0.18, 'square', 0.45)
  }
}
