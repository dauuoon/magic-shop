import { useState } from 'react'
import CraftedItemIcon from './CraftedItemIcon'
import { FACETED_CRYSTAL_SEED_OFFSET } from '../data/crystal'
import type { CraftRatios } from '../data/itemCrafting'
import { STONE_LIGHT_EFFECTS } from '../data/stoneOrnaments'
import type { StoneOrnament } from '../data/stoneOrnaments'
import type { RuneBoard } from '../lib/runeBoard'
import './CrystalComparison.css'

const PALETTES: { label: string; description: string; materials: [string, string, string] }[] = [
  { label: '단색', description: '달, 마법, 보석', materials: ['moon', 'magic', 'gem'] },
  { label: '두 색', description: '꽃, 에테르, 물', materials: ['flower', 'ether', 'water'] },
  { label: '세 색', description: '별, 마법, 물', materials: ['star', 'magic', 'water'] },
]
const SEEDS = [0, 7, 14, 21, 28, 35].map(seed => FACETED_CRYSTAL_SEED_OFFSET + seed)
const RATIOS: CraftRatios[] = [[40, 35, 25], [60, 20, 20], [20, 60, 20], [20, 20, 60]]
const LIGHTS: StoneOrnament[] = ['butterfly', 'feather', 'shell', 'vine']

export default function CrystalComparison() {
  const [selectedPalette, setSelectedPalette] = useState(2)
  const [selectedRatio, setSelectedRatio] = useState(0)
  const [light, setLight] = useState<StoneOrnament | null>(null)
  const palette = PALETTES[selectedPalette]
  const ratios = RATIOS[selectedRatio]
  const leader = palette.materials[ratios.indexOf(Math.max(...ratios))]
  const runeBoard: RuneBoard | undefined = light ? {
    size: 4, placements: [], effects: [], paths: [], ornament: light, ornamentStyle: 'light',
  } : undefined
  return <main className="crystal-comparison">
    <header>
      <h1>마법석 결정 비교</h1>
      <p>동일한 재료 · {palette.description}</p>
      <p>가루 없이 빛 효과를 비교합니다.</p>
      <div className="crystal-comparison-palettes" aria-label="재료 색 비교">
        {PALETTES.map((option, index) => <button key={option.label} type="button" aria-pressed={selectedPalette === index}
          onClick={() => setSelectedPalette(index)}>{option.label}</button>)}
      </div>
      <div className="crystal-comparison-palettes" aria-label="배합 비율 비교">
        {RATIOS.map((ratio, index) => <button key={ratio.join('-')} type="button" aria-pressed={selectedRatio === index}
          onClick={() => setSelectedRatio(index)}>{ratio.join('·')}</button>)}
      </div>
      <div className="crystal-comparison-palettes" aria-label="빛 효과 비교">
        <button type="button" aria-pressed={light === null} onClick={() => setLight(null)}>효과 없음</button>
        {LIGHTS.map(kind => <button key={kind} type="button" aria-pressed={light === kind}
          onClick={() => setLight(kind)}>{STONE_LIGHT_EFFECTS[kind].name}</button>)}
      </div>
    </header>
    <div className="crystal-comparison-grid">
      {SEEDS.map((seed, index) => <section key={seed} className="crystal-comparison-sample" aria-label={`결정 ${index + 1}`}>
        <span className="crystal-comparison-number">{String(index + 1).padStart(2, '0')}</span>
        <CraftedItemIcon materialIds={palette.materials} modifierMaterialId={leader} craftRatios={ratios} crystalSeed={seed} runeBoard={runeBoard} animateGlow className="crystal-comparison-large" />
        <div className="crystal-comparison-small-wrap">
          <CraftedItemIcon materialIds={palette.materials} modifierMaterialId={leader} craftRatios={ratios} crystalSeed={seed} runeBoard={runeBoard} animateGlow className="crystal-comparison-small" />
        </div>
        <span className="crystal-comparison-label">가방 크기</span>
      </section>)}
    </div>
  </main>
}
