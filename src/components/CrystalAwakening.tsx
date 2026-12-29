import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useReducedMotion } from 'framer-motion'
import { MATERIAL_COLOR_STOPS } from '../data/materialColors'
import type { CraftRatios, StoneFrame } from '../data/itemCrafting'
import CraftedItemIcon from './CraftedItemIcon'
import './CrystalAwakening.css'

type Props = {
  materialIds: [string, string, string]
  ratios: CraftRatios
  modifierMaterialId: string
  liquidSnapshot: string
  crystalSeed: number
  frame: StoneFrame
  initiallyRevealed: boolean
  hasCustomization: boolean
  onContinue: () => void
}

type Phase = 'sealed' | 'shaking' | 'burst' | 'revealed'
const CHARGE_DURATION = 3600

export default function CrystalAwakening({ materialIds, ratios, modifierMaterialId, liquidSnapshot, crystalSeed, frame, initiallyRevealed, hasCustomization, onContinue }: Props) {
  const [phase, setPhase] = useState<Phase>(initiallyRevealed ? 'revealed' : 'sealed')
  const sounds = useRef<HTMLAudioElement[]>([])
  const reducedMotion = useReducedMotion()
  const color = MATERIAL_COLOR_STOPS[modifierMaterialId]?.[0] ?? '#a995c7'

  useEffect(() => {
    if (phase !== 'shaking') return
    const timer = window.setTimeout(() => setPhase('burst'), CHARGE_DURATION)
    return () => window.clearTimeout(timer)
  }, [phase])

  useEffect(() => {
    if (phase !== 'burst') return
    for (const [file, volume] of [['thud.mp3', .6], ['shine_0.mp3', .8]] as const) {
      const audio = new Audio(`${import.meta.env.BASE_URL}assets/sound/${file}`)
      audio.volume = volume
      sounds.current.push(audio)
      void audio.play().catch((error: unknown) => console.warn('마법석 공개 효과음을 재생하지 못했습니다.', error))
    }
    const timer = window.setTimeout(() => setPhase('revealed'), 650)
    return () => window.clearTimeout(timer)
  }, [phase])

  useEffect(() => () => {
    for (const audio of sounds.current) {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
  }, [])

  const awaken = () => {
    if (phase !== 'sealed') return
    if (!reducedMotion && typeof navigator.vibrate === 'function') navigator.vibrate(25)
    setPhase(reducedMotion ? 'revealed' : 'shaking')
  }
  const visible = phase === 'burst' || phase === 'revealed'

  return (
    <section className={`crystal-awakening is-${phase}`} role="dialog" aria-modal="true" aria-labelledby="awakening-title"
      style={{ '--awakening-color': color, '--awakening-duration': `${CHARGE_DURATION}ms` } as CSSProperties}>
      {phase === 'shaking' && <div className="crystal-awakening-rim" aria-hidden="true" />}
      <div className="crystal-awakening-content">
        <h2 id="awakening-title">{visible ? '마법석이 깨어났어요!' : '마법석을 깨워 주세요'}</h2>
        <p aria-live="polite">{phase === 'sealed' ? '두근두근, 어떤 마법석이 나올까요?'
          : phase === 'shaking' ? '마법의 기운이 모이고 있어요…' : '세상에 하나뿐인 마법석이 탄생했어요'}</p>
        <div className="crystal-awakening-stage">
          {phase === 'shaking' && <div className="crystal-awakening-energy" aria-hidden="true">
            {Array.from({ length: 16 }, (_, index) => <i key={index} style={{
              '--energy-angle': `${index * 22.5}deg`,
              '--energy-delay': `${(index % 4) * .17}s`,
              '--energy-distance': `${160 + (index % 3) * 55}px`,
            } as CSSProperties} />)}
          </div>}
          {!visible && <button type="button" className="crystal-awakening-seal" onClick={awaken} disabled={phase !== 'sealed'}
            aria-label="마법석 깨우기" autoFocus>
            <span className="crystal-awakening-core" aria-hidden="true" />
          </button>}
          {visible && <div className="crystal-awakening-stone">
            <CraftedItemIcon materialIds={materialIds} modifierMaterialId={modifierMaterialId} craftRatios={ratios}
              liquidSnapshot={liquidSnapshot} crystalSeed={crystalSeed} frame={frame} animateGlow className="h-full w-full" />
          </div>}
          {phase === 'burst' && <div className="crystal-awakening-burst" aria-hidden="true">
            <span className="crystal-awakening-flash" />
            {Array.from({ length: 8 }, (_, index) => <i key={index} style={{ '--ray-angle': `${index * 45}deg` } as CSSProperties} />)}
          </div>}
        </div>
        {phase === 'sealed' && <button type="button" className="crystal-awakening-action" onClick={awaken}>깨우기</button>}
        {phase === 'shaking' && <button type="button" className="crystal-awakening-skip" onClick={() => setPhase('revealed')} autoFocus>연출 건너뛰기</button>}
        {phase === 'revealed' && <button type="button" className="crystal-awakening-action" onClick={onContinue} autoFocus>
          {hasCustomization ? '마법석 꾸미기' : '완성하기'}
        </button>}
      </div>
    </section>
  )
}
