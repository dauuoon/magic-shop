import { effectsOutput } from './audioSettings'

let primedContext: AudioContext | null = null
let heartbeatContext: AudioContext | null = null
export const AUCTION_BID_PREVIEW_MS = 800
const HEARTBEAT_MS = 900

/** 마지막 한마디를 고르는 동안 반복하는 두 박 심장박동입니다. 반환한 함수를 부르면 멈춥니다. */
export function startHeartbeatSound(): () => void {
  try {
    if (!heartbeatContext || heartbeatContext.state === 'closed') heartbeatContext = new AudioContext()
    const context = heartbeatContext
    const output = effectsOutput(context)
    const master = context.createGain()
    master.connect(output)
    const beat = () => {
      if (context.state !== 'running') return
      for (const [delay, volume] of [[0, .32], [.22, .22]]) {
        const start = context.currentTime + delay
        const tone = context.createOscillator()
        const gain = context.createGain()
        tone.type = 'triangle'
        tone.frequency.setValueAtTime(120, start)
        tone.frequency.exponentialRampToValueAtTime(52, start + .16)
        gain.gain.setValueAtTime(volume, start)
        gain.gain.exponentialRampToValueAtTime(.0001, start + .18)
        tone.connect(gain).connect(master)
        tone.start(start)
        tone.stop(start + .2)
      }
    }
    void context.resume().then(beat).catch(error => console.warn('심장박동 효과음을 재생하지 못했습니다.', error))
    const timer = window.setInterval(beat, HEARTBEAT_MS)
    return () => {
      window.clearInterval(timer)
      master.disconnect()
    }
  } catch (error) {
    console.warn('심장박동 효과음을 준비하지 못했습니다.', error)
    return () => {}
  }
}

export function primeDramaticBidSound() {
  try {
    if (!heartbeatContext || heartbeatContext.state === 'closed') heartbeatContext = new AudioContext()
    if (heartbeatContext.state === 'suspended') {
      void heartbeatContext.resume().catch(error => console.warn('심장박동 효과음을 활성화하지 못했습니다.', error))
    }
    if (!primedContext || primedContext.state === 'closed') primedContext = new AudioContext()
    if (primedContext.state === 'suspended') {
      void primedContext.resume().catch(error => console.warn('입찰 효과음을 활성화하지 못했습니다.', error))
    }
  } catch (error) {
    console.warn('입찰 효과음을 준비하지 못했습니다.', error)
  }
}

export function disposePrimedDramaticBidSound() {
  for (const context of [primedContext, heartbeatContext]) {
    if (context && context.state !== 'closed') {
      void context.close().catch(error => console.warn('입찰 효과음을 정리하지 못했습니다.', error))
    }
  }
  primedContext = heartbeatContext = null
}

export function startDramaticBidSound(): { reveal: () => void; cancel: () => void } | null {
  try {
    const context = primedContext?.state !== 'closed' && primedContext ? primedContext : new AudioContext()
    primedContext = null
    const now = context.currentTime
    const duration = AUCTION_BID_PREVIEW_MS / 1000
    const master = context.createGain()
    master.gain.setValueAtTime(0.0001, now)
    master.gain.exponentialRampToValueAtTime(0.09, now + duration * 0.8)
    master.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    const output = effectsOutput(context)
    master.connect(output)

    for (const frequency of [530, 1063, 1597]) {
      const tone = context.createOscillator()
      const partial = context.createGain()
      tone.type = 'triangle'
      tone.frequency.setValueAtTime(frequency, now)
      tone.frequency.exponentialRampToValueAtTime(frequency * 1.32, now + duration)
      partial.gain.value = frequency === 530 ? 0.45 : 0.18
      tone.connect(partial).connect(master)
      tone.start(now)
      tone.stop(now + duration)
    }

    const tremolo = context.createOscillator()
    const modulation = context.createGain()
    tremolo.frequency.value = 22
    modulation.gain.value = 0.025
    tremolo.connect(modulation).connect(master.gain)
    tremolo.start(now)
    tremolo.stop(now + duration)
    void context.resume().catch(error => console.warn('입찰 예고 효과음을 재생하지 못했습니다.', error))

    let closed = false
    const close = () => {
      if (closed) return
      closed = true
      void context.close().catch(error => console.warn('입찰 효과음을 정리하지 못했습니다.', error))
    }
    return {
      reveal: () => {
        const start = context.currentTime
        let lastTone: OscillatorNode | null = null
        for (const [frequency, volume] of [[1760, 0.13], [2640, 0.05], [3520, 0.025]]) {
          const tone = context.createOscillator()
          const gain = context.createGain()
          tone.type = 'sine'
          tone.frequency.value = frequency
          gain.gain.setValueAtTime(volume, start)
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65)
          tone.connect(gain).connect(output)
          tone.start(start)
          tone.stop(start + 0.65)
          lastTone = tone
        }
        if (lastTone) lastTone.onended = close
      },
      cancel: close,
    }
  } catch (error) {
    console.warn('입찰 예고 효과음을 준비하지 못했습니다.', error)
    return null
  }
}
