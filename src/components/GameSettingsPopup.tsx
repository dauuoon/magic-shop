import { useEffect, useRef, useSyncExternalStore } from 'react'
import { getAudioSettings, subscribeAudioSettings, updateAudioSettings } from '../lib/audioSettings'
import './GameSettingsPopup.css'

const CHANNELS = [['music', '음악'], ['sfx', '효과음']] as const

export default function GameSettingsPopup({ onClose }: { onClose: () => void }) {
  const settings = useSyncExternalStore(subscribeAudioSettings, getAudioSettings, getAudioSettings)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => { closeRef.current?.focus() }, [])

  return <div className="game-settings-overlay" onClick={event => { if (event.target === event.currentTarget) onClose() }}
    onKeyDown={event => { if (event.key === 'Escape') onClose() }}>
    <section className="game-settings-panel" role="dialog" aria-modal="true" aria-labelledby="game-settings-title">
      <h2 id="game-settings-title">게임설정</h2>
      {CHANNELS.map(([kind, label]) => {
        const { volume, muted } = settings[kind]
        const percent = muted ? 0 : Math.round(volume * 100)
        return <div key={kind} className="game-settings-channel">
          <div className="game-settings-heading">
            <span>{label}</span>
            <output>{muted ? '음소거' : `${percent}%`}</output>
          </div>
          <div className="game-settings-controls">
            <button type="button" aria-label={`${label} 음소거`} aria-pressed={muted || volume === 0}
              onClick={() => updateAudioSettings(kind, muted || volume === 0
                ? { muted: false, volume: volume || 1 } : { muted: true })}>
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />
                {percent === 0 ? <path d="m16 9 6 6m0-6-6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
              </svg>
            </button>
            <input type="range" min={0} max={100} step={5} value={percent} aria-label={`${label} 음량`}
              style={{ '--fill': `${percent}%` } as React.CSSProperties}
              onChange={event => updateAudioSettings(kind, { volume: Number(event.target.value) / 100, muted: false })} />
          </div>
        </div>
      })}
      <button ref={closeRef} type="button" className="game-settings-close" onClick={onClose}>확인</button>
    </section>
  </div>
}
