import type { DealerId } from './dealer.ts'

/**
 * 100% original procedural Web Audio API sound & BGM engine (zero external audio assets).
 * Automatically unlocks on first user gesture (iOS Safari / WKWebView compliant) and pauses
 * cleanly when the tab/app enters background.
 */

interface BgmTrack {
  readonly stepMs: number
  readonly bass: readonly (number | null)[]
  readonly lead: readonly (number | null)[]
  readonly leadWave: OscillatorType
  readonly bassWave: OscillatorType
  readonly detuneCents: number
}

// Original musical motifs (MIDI note numbers; null = rest)
const BGM_TRACKS: Readonly<Record<DealerId, BgmTrack>> = {
  // Smoky desert-tavern harmonic-minor jazz/blues groove
  valenti: {
    stepMs: 260,
    bass: [45, null, 48, null, 50, null, 52, 48, 45, null, 43, null, 41, null, 40, null],
    lead: [69, null, 72, 71, 69, null, 64, null, 68, null, 69, 71, 72, null, 68, null],
    leadWave: 'triangle',
    bassWave: 'sine',
    detuneCents: 0,
  },
  // Whimsical 3/4 cartoon waltz with gentle VHS lo-fi pitch warmth
  aurelius: {
    stepMs: 235,
    bass: [48, null, 55, 55, null, 52, 50, null, 57, 55, null, 50],
    lead: [72, 76, 79, 76, 74, 71, 72, 74, 76, 79, 74, null],
    leadWave: 'sine',
    bassWave: 'triangle',
    detuneCents: 7,
  },
  // Breezy daytime neighborhood game-shop retro chip-bossa groove
  kain: {
    stepMs: 215,
    bass: [48, null, 52, null, 55, null, 52, 50, 45, null, 48, null, 50, null, 55, null],
    lead: [72, null, 76, 79, null, 76, 74, 72, 69, null, 72, 74, 76, null, 74, null],
    leadWave: 'square',
    bassWave: 'triangle',
    detuneCents: 0,
  },
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

export class GameSoundEngine {
  private ctx: AudioContext | null = null
  private bgmEnabled = true
  private seEnabled = true
  private dealerId: DealerId = 'valenti'
  private tension = 0
  private bgmTimer: number | null = null
  private stepIndex = 0
  private unlocked = false
  private hidden = false

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibility)
    }
  }

  private readonly handleVisibility = (): void => {
    this.hidden = document.hidden
    if (this.hidden) {
      this.stopBgmLoop()
    } else if (this.bgmEnabled && this.unlocked) {
      this.startBgmLoop()
    }
  }

  public unlock(): void {
    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined
    if (!AudioCtx) return

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx()
      } catch {
        return
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined)
    }
    this.unlocked = true
    if (this.bgmEnabled && !this.hidden && this.bgmTimer === null) {
      this.startBgmLoop()
    }
  }

  public setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled
    if (!enabled) {
      this.stopBgmLoop()
    } else if (this.unlocked && !this.hidden) {
      this.startBgmLoop()
    }
  }

  public setSeEnabled(enabled: boolean): void {
    this.seEnabled = enabled
  }

  public setStageContext(dealerId: DealerId, tension: number): void {
    const changed = this.dealerId !== dealerId
    this.dealerId = dealerId
    this.tension = Math.max(0, Math.min(3, tension))
    if (changed) {
      this.stepIndex = 0
      if (this.bgmTimer !== null) {
        this.stopBgmLoop()
        if (this.bgmEnabled && this.unlocked && !this.hidden) {
          this.startBgmLoop()
        }
      }
    }
  }

  private startBgmLoop(): void {
    this.stopBgmLoop()
    const scheduleNext = () => {
      if (!this.bgmEnabled || this.hidden || !this.ctx) return
      const track = BGM_TRACKS[this.dealerId]
      this.playBgmStep(track)
      this.stepIndex = (this.stepIndex + 1) % Math.max(track.bass.length, track.lead.length)
      const speedMul = this.tension >= 2 ? 0.88 : 1.0
      this.bgmTimer = window.setTimeout(scheduleNext, Math.round(track.stepMs * speedMul))
    }
    this.bgmTimer = window.setTimeout(scheduleNext, 120)
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer !== null) {
      window.clearTimeout(this.bgmTimer)
      this.bgmTimer = null
    }
  }

  private playBgmStep(track: BgmTrack): void {
    const ctx = this.ctx
    if (!ctx || ctx.state !== 'running') return
    const now = ctx.currentTime

    const bassNote = track.bass[this.stepIndex % track.bass.length]
    if (bassNote !== null && bassNote !== undefined) {
      this.tone(midiToHz(bassNote), track.bassWave, 0.22, 0.048, now, track.detuneCents * 0.5)
    }

    const leadNote = track.lead[this.stepIndex % track.lead.length]
    if (leadNote !== null && leadNote !== undefined) {
      const vol = track.leadWave === 'square' ? 0.024 : 0.036
      const warble =
        track.detuneCents > 0 ? Math.sin(this.stepIndex * 0.9) * track.detuneCents : 0
      this.tone(midiToHz(leadNote), track.leadWave, 0.16, vol, now, warble)
    }
  }

  private tone(
    freq: number,
    type: OscillatorType,
    durationSec: number,
    peakGain: number,
    startTime?: number,
    detuneCents = 0,
    endFreq?: number,
  ): void {
    const ctx = this.ctx
    if (!ctx || ctx.state !== 'running') return
    const t0 = startTime ?? ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(Math.max(40, freq), t0)
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + durationSec)
    }
    if (detuneCents !== 0) {
      osc.detune.setValueAtTime(detuneCents, t0)
    }

    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(t0)
    osc.stop(t0 + durationSec + 0.02)
  }

  public playCoinPlace(dealerId: DealerId): void {
    if (!this.seEnabled) return
    this.unlock()
    if (!this.ctx) return
    const now = this.ctx.currentTime
    if (dealerId === 'valenti') {
      // Heavy antique brass coin clink on marble
      this.tone(1420, 'triangle', 0.09, 0.11, now, 0, 980)
      this.tone(2480, 'sine', 0.07, 0.07, now + 0.012, 0, 2120)
    } else if (dealerId === 'aurelius') {
      // Bouncy cartoon pop + crisp VCR click
      this.tone(420, 'sine', 0.08, 0.12, now, 0, 880)
      this.tone(1180, 'square', 0.035, 0.04, now + 0.02)
    } else {
      // Crisp wooden board-game tile clack on glass showcase
      this.tone(680, 'triangle', 0.06, 0.12, now, 0, 390)
      this.tone(1320, 'sine', 0.045, 0.06, now + 0.01, 0, 960)
    }
  }

  public playCoinRemove(dealerId: DealerId): void {
    if (!this.seEnabled) return
    this.unlock()
    if (!this.ctx) return
    const now = this.ctx.currentTime
    const startHz = dealerId === 'aurelius' ? 620 : dealerId === 'kain' ? 520 : 780
    this.tone(startHz, 'triangle', 0.07, 0.08, now, 0, startHz * 0.58)
  }

  public playButtonClick(dealerId: DealerId): void {
    if (!this.seEnabled) return
    this.unlock()
    if (!this.ctx) return
    const now = this.ctx.currentTime
    if (dealerId === 'aurelius') {
      // Mechanical VCR push-key click
      this.tone(920, 'square', 0.03, 0.05, now, 0, 440)
    } else if (dealerId === 'kain') {
      // Wooden game tile tap
      this.tone(540, 'triangle', 0.045, 0.08, now, 0, 360)
    } else {
      // Crisp brass click
      this.tone(1120, 'triangle', 0.04, 0.07, now, 0, 740)
    }
  }

  public playTurnSubmit(hits: number, blows: number): void {
    if (!this.seEnabled) return
    this.unlock()
    if (!this.ctx) return
    const now = this.ctx.currentTime
    const notes = hits >= 3 ? [523, 659, 784, 1046] : hits > 0 ? [440, 554, 659] : blows > 0 ? [392, 466] : [330, 277]
    notes.forEach((hz, idx) => {
      this.tone(hz, 'triangle', 0.11, 0.09, now + idx * 0.055)
    })
  }

  public playTrapTrigger(): void {
    if (!this.seEnabled) return
    this.unlock()
    if (!this.ctx) return
    const now = this.ctx.currentTime
    this.tone(220, 'sawtooth', 0.28, 0.11, now, 0, 110)
    this.tone(311, 'sawtooth', 0.24, 0.08, now + 0.05, 0, 155)
  }

  public playRelicActivate(): void {
    if (!this.seEnabled) return
    this.unlock()
    if (!this.ctx) return
    const now = this.ctx.currentTime
    const arp = [587, 740, 880, 1175, 1480]
    arp.forEach((hz, idx) => {
      this.tone(hz, 'sine', 0.16, 0.085, now + idx * 0.04)
    })
  }

  public playVictory(): void {
    if (!this.seEnabled) return
    this.unlock()
    if (!this.ctx) return
    const now = this.ctx.currentTime
    const fanfare = [523, 659, 784, 1046, 1318]
    fanfare.forEach((hz, idx) => {
      this.tone(hz, 'triangle', 0.22, 0.11, now + idx * 0.075)
    })
  }

  public playDefeat(): void {
    if (!this.seEnabled) return
    this.unlock()
    if (!this.ctx) return
    const now = this.ctx.currentTime
    const fall = [392, 370, 349, 293]
    fall.forEach((hz, idx) => {
      this.tone(hz, 'sawtooth', 0.24, 0.07, now + idx * 0.11)
    })
  }

  public dispose(): void {
    this.stopBgmLoop()
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibility)
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined)
      this.ctx = null
    }
  }
}
