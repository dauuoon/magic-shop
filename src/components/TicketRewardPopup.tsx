import { useEffect } from 'react'
import './TicketRewardPopup.css'

const ticketImage = `${import.meta.env.BASE_URL}assets/particle/ticket.png`

export default function TicketRewardPopup({ count, title = '경매권 획득', onClose }: { count: number; title?: string; onClose: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const sound = new Audio(`${import.meta.env.BASE_URL}assets/sound/gamesuccess.mp3`)
      void sound.play().catch((error: unknown) => console.warn('경매권 획득 효과음을 재생하지 못했습니다.', error))
    }, 200)
    return () => window.clearTimeout(timer)
  }, [])

  return <div className="ticket-reward-overlay" role="dialog" aria-modal="true" aria-labelledby="ticket-reward-title"
    aria-describedby="ticket-reward-description" onKeyDown={event => {
      if (event.key === 'Tab') {
        event.preventDefault()
        event.currentTarget.querySelector('button')?.focus()
      }
    }}>
    <div className="ticket-reward-panel">
      <h2 id="ticket-reward-title">{title}</h2>
      <div className="ticket-reward-art" aria-hidden="true">
        <div className="ticket-reward-rays" />
        <div className="ticket-reward-glow" />
        <div className="ticket-reward-ticket">
          <img src={ticketImage} alt="" draggable={false} />
          <div className="ticket-reward-shine" style={{ maskImage: `url("${ticketImage}")`, WebkitMaskImage: `url("${ticketImage}")` }} />
          <span className="ticket-reward-count">×{count}</span>
        </div>
        <span className="ticket-reward-star ticket-reward-star-one">✦</span>
        <span className="ticket-reward-star ticket-reward-star-two">✦</span>
        <span className="ticket-reward-star ticket-reward-star-three">✦</span>
      </div>
      <span id="ticket-reward-description" className="sr-only">경매권 {count}개</span>
      <button type="button" autoFocus onClick={onClose}>확인</button>
    </div>
  </div>
}
