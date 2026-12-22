import { useEffect, useState } from 'react'
import { animate, motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'
import useAppStore from '../lib/store'

type CoinGainAnimation = { id: number; from: number; to: number }

type Props = {
  onBack?: () => void
  title?: string
  hideResources?: boolean
  backDisabled?: boolean
  backImage?: string
  coinGain?: CoinGainAnimation | null
  secondaryResource?: ReactNode
}

function AnimatedCoinBalance({ from, to, reducedMotion }: { from: number; to: number; reducedMotion: boolean | null }) {
  const [value, setValue] = useState(reducedMotion ? to : from)

  useEffect(() => {
    if (reducedMotion) {
      setValue(to)
      return
    }
    const animation = animate(from, to, {
      duration: 0.8,
      ease: 'easeOut',
      onUpdate: latest => setValue(Math.floor(latest)),
      onComplete: () => setValue(to),
    })
    return () => animation.stop()
  }, [from, to, reducedMotion])

  return <>{value.toLocaleString()}</>
}

export default function TopBar({ onBack, title, hideResources = false, backDisabled = false, backImage = 'assets/particle/back.png', coinGain = null, secondaryResource }: Props) {
  const setScreen = useAppStore((s) => s.setScreen)
  const mana = useAppStore((s) => s.mana)
  const coins = useAppStore((s) => s.coins)
  const reducedMotion = useReducedMotion()
  const activeCoinGain = coinGain?.to === coins ? coinGain : null
  const a = (p: string) => `${import.meta.env.BASE_URL}${p.replace(/^\//, '')}`

  const handleBack = onBack ?? (() => setScreen('main'))

  return (
    <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <motion.button
          type="button"
          disabled={backDisabled}
          whileTap={backDisabled ? undefined : { scale: 0.95 }}
          onClick={handleBack}
          className={`relative inline-flex items-center justify-center w-[48px] h-[48px] p-0 bg-transparent border-0 text-white shadow-none ${backDisabled ? 'cursor-not-allowed opacity-45' : ''}`}
          aria-label="뒤로"
        >
          <span aria-hidden className="pointer-events-none absolute -inset-1 rounded-full bg-[radial-gradient(closest-side,rgba(227,189,135,0.45),rgba(227,189,135,0)_75%)] blur-[12px]" />
          <img src={a(backImage)} alt="뒤로" className="w-[48px] h-[48px] object-contain" draggable={false} />
        </motion.button>
        {title && (
          <div className="text-[#d5bd8a] text-[16px] font-extrabold tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]">
            {title}
          </div>
        )}
      </div>
      {!hideResources && <div className="flex items-center gap-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          className="flex items-center gap-2 rounded-full px-3 py-1.5 bg-[rgba(10,12,30,0.55)] border border-white/10 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_6px_24px_rgba(0,0,0,0.25)]"
          aria-label="코인"
        >
          <motion.span key={activeCoinGain?.id ?? 'coin'} className="relative inline-flex w-5 h-5 items-center justify-center"
            initial={{ scale: 1, rotate: 0 }}
            animate={activeCoinGain && !reducedMotion ? { scale: [1, 1.25, 1], rotate: [0, -12, 8, 0] } : { scale: 1, rotate: 0 }}
            transition={{ duration: 0.55 }}>
            <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(closest-side,rgba(255,214,99,0.55),rgba(255,214,99,0)_70%)] blur-[6px]" />
            <img src={a('assets/particle/money.png')} alt="coin" className="relative w-5 h-5 drop-shadow-[0_0_8px_rgba(227,189,135,0.35)]" />
          </motion.span>
          <span className="text-white/90 text-[14px] font-semibold tabular-nums">
            {activeCoinGain ? <AnimatedCoinBalance key={activeCoinGain.id} from={activeCoinGain.from} to={activeCoinGain.to}
              reducedMotion={reducedMotion} /> : coins.toLocaleString()}
          </span>
        </motion.button>

        {secondaryResource !== undefined ? <div className="flex items-center gap-2 rounded-full px-3 py-1.5 bg-[rgba(10,12,30,0.55)] border border-white/10 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_6px_24px_rgba(0,0,0,0.25)] text-white/90 text-[14px] font-semibold tabular-nums">
          {secondaryResource}
        </div> : <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          className="flex items-center gap-2 rounded-full px-3 py-1.5 bg-[rgba(10,12,30,0.55)] border border-white/10 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_6px_24px_rgba(0,0,0,0.25)]"
          aria-label="마나"
        >
          <span className="relative inline-flex w-5 h-5 items-center justify-center">
            <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(closest-side,rgba(155,203,255,0.5),rgba(155,203,255,0)_70%)] blur-[6px]" />
            <img src={a('assets/particle/gem.png')} alt="mana" className="relative w-5 h-5 drop-shadow-[0_0_8px_rgba(155,203,255,0.35)]" />
          </span>
          <span className="text-white/90 text-[14px] font-semibold tabular-nums">{mana}</span>
        </motion.button>}
      </div>}
    </div>
  )
}
