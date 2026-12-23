import { getAppraiserHeartCount } from '../data/appraiserRelationships'
import './AppraiserAffinityHearts.css'

export default function AppraiserAffinityHearts({ affinity, className = '', showPercent = true }: {
  affinity: number; className?: string; showPercent?: boolean
}) {
  const filled = getAppraiserHeartCount(affinity)
  const percent = Math.min(100, Math.max(0, affinity))
  return <span className={`appraiser-affinity ${className}`} role="img" aria-label={`호감도 ${filled} / 3${showPercent ? `, ${percent}%` : ''}`}>
    <span className="appraiser-affinity-hearts" aria-hidden="true">
      {[0, 1, 2].map(index => <span key={index} className={index < filled ? 'is-filled' : ''} style={{ animationDelay: `${index * 180}ms` }}>
        {index < filled ? '♥' : '♡'}
      </span>)}
    </span>
    {showPercent && <span className="appraiser-affinity-percent" aria-hidden="true">{percent}%</span>}
  </span>
}
