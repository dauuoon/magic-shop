let primedContext: AudioContext | null = null
export const AUCTION_BID_PREVIEW_MS = 800

export function primeDramaticBidSound() {
  try {
    if (!primedContext || primedContext.state === 'closed') primedContext = new AudioContext()
    if (primedContext.state === 'suspended') {
      void primedContext.resume().catch(error => console.warn('입찰 효과음을 활성화하지 못했습니다.', error))
    }
  } catch (error) {
    console.warn('입찰 효과음을 준비하지 못했습니다.', error)
  }
}

export function disposePrimedDramaticBidSound() {
  const context = primedContext
  primedContext = null
  if (context && context.state !== 'closed') {
    void context.close().catch(error => console.warn('입찰 효과음을 정리하지 못했습니다.', error))
  }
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
    master.connect(context.destination)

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
          tone.connect(gain).connect(context.destination)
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
