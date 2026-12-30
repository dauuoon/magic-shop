import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { useReducedMotion } from 'framer-motion'
import type { CraftRatios, StoneFrame } from '../data/itemCrafting'
import { SPIRIT_RARITY_TOKENS } from '../data/rarity'
import { CRAFTING_MATERIALS } from '../data/items'
import type { SpiritRarity } from '../types/game'
import type { RuneBoard } from '../lib/runeBoard'
import type { GlowPaint } from '../data/glowPowder'
import type { OrnamentPosition } from '../data/stoneOrnaments'
import { startAwakeningSound } from '../lib/awakeningSound'
import CraftedItemIcon from './CraftedItemIcon'
import TopBar from './TopBar'
import './CrystalAwakening.css'

type Props = {
  materialIds: [string, string, string]
  ratios: CraftRatios
  modifierMaterialId: string
  liquidSnapshot: string
  crystalSeed: number
  frame: StoneFrame
  rarity: SpiritRarity
  name: string
  initiallyRevealed: boolean
  mixTenths: number
  targetTenths: number
  customization?: ReactNode
  previewRuneBoard?: RuneBoard
  previewPaint?: GlowPaint | null
  ornamentPosition?: OrnamentPosition
  audioPlayback?: ReturnType<typeof startAwakeningSound>
  onContinue: () => void
}

type Phase = 'shaking' | 'burst' | 'revealed'
const CHARGE_DURATION = 3600

export default function CrystalAwakening({ materialIds, ratios, modifierMaterialId, liquidSnapshot, crystalSeed, frame, rarity = 'common', name, initiallyRevealed, mixTenths, targetTenths, customization, previewRuneBoard, previewPaint, ornamentPosition, audioPlayback, onContinue }: Props) {
  const reducedMotion = useReducedMotion()
  const [phase, setPhase] = useState<Phase>(initiallyRevealed || reducedMotion ? 'revealed' : 'shaking')
  const sound = useRef<ReturnType<typeof startAwakeningSound> | null>(null)
  const color = SPIRIT_RARITY_TOKENS[rarity].mainColor
  const materialNames = materialIds.map(id => CRAFTING_MATERIALS.find(material => material.id === id)?.name)
    .filter((material): material is string => Boolean(material))

  useEffect(() => {
    if (phase !== 'shaking') return
    const timer = window.setTimeout(() => setPhase('burst'), CHARGE_DURATION)
    return () => window.clearTimeout(timer)
  }, [phase])

  useEffect(() => {
    if (initiallyRevealed) return
    const playback = audioPlayback ?? startAwakeningSound()
    sound.current = playback
    return () => {
      sound.current = null
      if (!audioPlayback) playback.dispose()
    }
  }, [audioPlayback, initiallyRevealed])

  useEffect(() => {
    if (phase === 'shaking' || initiallyRevealed) return
    const timer = window.setTimeout(() => {
      sound.current?.reveal()
      if (phase === 'revealed') sound.current?.finishAnimation()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [phase, initiallyRevealed])

  useEffect(() => {
    if (phase !== 'burst') return
    const timer = window.setTimeout(() => setPhase('revealed'), 650)
    return () => window.clearTimeout(timer)
  }, [phase])

  const visible = phase === 'burst' || phase === 'revealed'
  const editing = phase === 'revealed' && Boolean(customization)

  return (
    <section className={`crystal-awakening is-${phase}`} role="dialog" aria-modal="true"
      aria-label={editing ? name : visible ? `${name}, ${SPIRIT_RARITY_TOKENS[rarity].ko}` : '마법석 제작 연출'}
      style={{ '--awakening-color': color, '--awakening-border-color': SPIRIT_RARITY_TOKENS[rarity].borderColor, '--awakening-duration': `${CHARGE_DURATION}ms` } as CSSProperties}>
      {phase === 'shaking' && <div className="crystal-awakening-rim" aria-hidden="true" />}
      {visible && <>
        <img className="crystal-awakening-background" src={`${import.meta.env.BASE_URL}assets/background/make2_back.png`} alt="" draggable={false} />
        <div className="crystal-awakening-background-shade" aria-hidden="true" />
        {!editing && <TopBar title="제작 완료" backDisabled />}
      </>}
      <div className={`crystal-awakening-content${editing ? ' is-editing' : ''}`}>
        <h2 aria-live="polite" style={visible ? { color } : undefined}>{visible ? `${editing ? `[${SPIRIT_RARITY_TOKENS[rarity].ko}] ` : ''}${name}` : '\u00a0'}</h2>
        {!editing && <p>{visible ? <><span style={{ color }}>{SPIRIT_RARITY_TOKENS[rarity].ko}</span>
          {materialNames.length > 0 && ` · ${materialNames.join(' · ')}`}</> : '\u00a0'}</p>}
        {visible && !editing && <p className="crystal-awakening-mix">혼합률 {(mixTenths / 10).toFixed(1)}% · 목표 {(targetTenths / 10).toFixed(1)}%</p>}
        {editing ? customization : <div className="crystal-awakening-stage">
          {phase === 'shaking' && <div className="crystal-awakening-energy" aria-hidden="true">
            {Array.from({ length: 16 }, (_, index) => <i key={index} style={{
              '--energy-angle': `${index * 22.5}deg`,
              '--energy-delay': `${(index % 4) * .17}s`,
              '--energy-distance': `${160 + (index % 3) * 55}px`,
            } as CSSProperties} />)}
          </div>}
          {phase === 'shaking' && <div className="crystal-awakening-rarity-hint" aria-hidden="true" />}
          {!visible && <div className="crystal-awakening-seal" aria-hidden="true">
            <span className="crystal-awakening-core" aria-hidden="true" />
          </div>}
          {visible && <div className="crystal-awakening-stone">
            <CraftedItemIcon materialIds={materialIds} modifierMaterialId={modifierMaterialId} craftRatios={ratios}
              liquidSnapshot={liquidSnapshot} crystalSeed={crystalSeed} frame={frame} runeBoard={previewRuneBoard}
              glowType={previewPaint?.type} glowPoints={previewPaint?.points} ornamentPosition={ornamentPosition}
              animateGlow className="h-full w-full" />
          </div>}
          {phase === 'burst' && <div className="crystal-awakening-burst" aria-hidden="true">
            <span className="crystal-awakening-flash" />
            {Array.from({ length: 8 }, (_, index) => <i key={index} style={{ '--ray-angle': `${index * 45}deg` } as CSSProperties} />)}
          </div>}
        </div>}
        {phase === 'shaking' && <button type="button" className="crystal-awakening-skip" onClick={() => { sound.current?.reveal(); setPhase('revealed') }} autoFocus>연출 건너뛰기</button>}
        {phase === 'burst' && <div className="crystal-awakening-action crystal-awakening-action-placeholder" aria-hidden="true" />}
        {phase === 'revealed' && !editing && <button type="button" className="crystal-awakening-action" onClick={onContinue} autoFocus>
          마법석 완성하기
        </button>}
      </div>
    </section>
  )
}
