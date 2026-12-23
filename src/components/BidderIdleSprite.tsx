import { getBidder } from '../data/trade'
import type { BidderId } from '../data/trade'
import './BidderIdleSprite.css'

export default function BidderIdleSprite({ id, className = '' }: { id: BidderId; className?: string }) {
  const image = `${import.meta.env.BASE_URL}assets/character/auction/${getBidder(id).portrait}`
  return <span aria-hidden="true" data-bidder-id={id} className={`bidder-idle-sprite ${className}`}
    style={{ backgroundImage: `url("${image}")` }} />
}
