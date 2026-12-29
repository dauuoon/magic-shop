import type { StoneOrnament } from '../data/stoneOrnaments'

export default function StoneLightSymbol({ kind, className = '' }: { kind: StoneOrnament; className?: string }) {
  return <svg viewBox="0 0 32 32" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    {kind === 'butterfly' && <><circle cx="16" cy="16" r="6" strokeWidth="1.5" /><ellipse cx="16" cy="16" rx="14" ry="5" transform="rotate(-25 16 16)" strokeWidth="2" /></>}
    {kind === 'feather' && <><path d="M5 8 27 24 M8 26 24 6 M16 12v8 M12 16h8" strokeWidth="2" /><circle cx="16" cy="16" r="2" fill="currentColor" stroke="none" /></>}
    {kind === 'shell' && <><circle cx="16" cy="16" r="6" strokeWidth="2" /><circle cx="16" cy="16" r="2" fill="currentColor" stroke="none" /><path d="M16 3v4 M16 25v4 M3 16h4 M25 16h4" strokeWidth="1.7" /></>}
    {kind === 'vine' && <><path d="M16 4 18.5 13.5 28 16 18.5 18.5 16 28 13.5 18.5 4 16 13.5 13.5Z" fill="currentColor" stroke="none" /><circle cx="25" cy="7" r="1.5" fill="currentColor" stroke="none" /></>}
  </svg>
}
