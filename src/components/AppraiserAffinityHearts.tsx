import { getAppraiserHeartCount, getAppraiserHeartFill } from '../data/appraiserRelationships'
import './AppraiserAffinityHearts.css'

export default function AppraiserAffinityHearts({ affinity, className = '', showPercent = true }: {
  affinity: number; className?: string; showPercent?: boolean
}) {
  const filled = getAppraiserHeartCount(affinity)
  const percent = Math.min(100, Math.max(0, affinity))
  return <span className={`appraiser-affinity ${className}`} role="img" aria-label={`호감도 ${filled} / 3, ${percent}%`}>
    <span className="appraiser-affinity-hearts" aria-hidden="true">
      {[0, 1, 2].map(index => <span key={index} style={{ animationDelay: `${index * 180}ms` }}>
        <svg viewBox="0 0 24 24" className="appraiser-affinity-heart">
          <path className="appraiser-affinity-heart-fill" style={{ clipPath: `inset(0 ${100 - getAppraiserHeartFill(percent, index)}% 0 0)` }}
            d="M12 21S2 15.1 2 8.8C2 5.9 4.1 4 6.8 4c2.2 0 4 1.2 5.2 3 1.2-1.8 3-3 5.2-3C19.9 4 22 5.9 22 8.8 22 15.1 12 21 12 21Z" />
          <path className="appraiser-affinity-heart-outline"
            d="M12 21S2 15.1 2 8.8C2 5.9 4.1 4 6.8 4c2.2 0 4 1.2 5.2 3 1.2-1.8 3-3 5.2-3C19.9 4 22 5.9 22 8.8 22 15.1 12 21 12 21Z" />
        </svg>
      </span>)}
    </span>
    {showPercent && <span className="appraiser-affinity-percent" aria-hidden="true">{percent}%</span>}
  </span>
}
