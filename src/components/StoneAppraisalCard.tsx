import type { CraftedItemDef, StoneFrame } from '../data/itemCrafting'
import { SPIRIT_RARITY_TOKENS } from '../data/rarity'
import { getAppraisal, getStoneDisplayName } from '../data/trade'
import type { StoneAppraisal } from '../data/trade'
import type { RuneEffect } from '../lib/runeBoard'
import { RUNE_SYMBOL_PATHS, RUNE_SYMBOL_SCALE } from './runeSymbols'
import './SaleScreen.css'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

export function CoinAmount({ amount, prefix = '' }: { amount: number; prefix?: string }) {
  return <span className="sale-coin" aria-label={`${prefix}${amount.toLocaleString()}코인`}>
    <img src={asset('assets/particle/money.png')} alt="" draggable={false} />
    <span aria-hidden="true">{prefix}{amount.toLocaleString()}</span>
  </span>
}

export function FramePreferenceIcon({ frame }: { frame: StoneFrame }) {
  const paths: Record<StoneFrame, string> = {
    classic: 'M7 3H17L22 12L17 21H7L2 12Z', rounded: 'M8 3H16Q21 3 21 8V16Q21 21 16 21H8Q3 21 3 16V8Q3 3 8 3Z',
    circle: 'M12 2L22 12L12 22L2 12Z',
  }
  return <svg className="sale-frame-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[frame]} /></svg>
}

export function EngravingIcon({ effect }: { effect: RuneEffect }) {
  return <svg className="sale-rune-icon" data-effect={effect} viewBox="-30 -32 60 64" aria-hidden="true">
    <path d={RUNE_SYMBOL_PATHS[effect]} transform={`scale(${RUNE_SYMBOL_SCALE[effect]})`} fillRule="evenodd" />
  </svg>
}

export default function StoneAppraisalCard({ item, appraisal, revealed = true, compact = false }: {
  item: CraftedItemDef; appraisal?: StoneAppraisal; revealed?: boolean; compact?: boolean
}) {
  const completed = appraisal?.status === 'completed' && revealed ? appraisal : null
  const basePrice = appraisal?.status === 'completed' ? appraisal.basePrice : getAppraisal(item)
  return <div className="stone-appraisal-card">
    <div className="sale-stone-info">
      <div className="sale-stone-copy">
        <div className="sale-stone-heading">
          <strong title={getStoneDisplayName(item)} style={{ color: SPIRIT_RARITY_TOKENS[item.rarity ?? 'common'].mainColor }}>{getStoneDisplayName(item)}</strong>
        </div>
        {!compact && <div className="sale-price-breakdown">
          <span className="sale-base-price" aria-label={`기본가 ${basePrice.toLocaleString()}코인`}>기본가 <CoinAmount amount={basePrice} /></span>
          {completed && completed.bonusAmount > 0 && <span className="sale-price-bonus">(보너스 +{completed.bonusAmount.toLocaleString()})</span>}
        </div>}
      </div>
      <div className="sale-offer-price">
        <CoinAmount amount={completed?.finalPrice ?? basePrice} />
        {!compact && <span className="sale-offer-label">{completed ? '감정가' : '기본가'}</span>}
      </div>
    </div>
  </div>
}
