import type { ReactNode } from 'react'

type Props = {
  children: ReactNode
  disabled: boolean
  onClick: () => void
}

export default function CraftActionButton({ children, disabled, onClick }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="craft-action-button relative h-[58px] w-[90%] max-w-[380px] overflow-hidden rounded-2xl border-2 border-[#d6bdf4] shadow-[0_8px_24px_rgba(0,0,0,0.4)] enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
    >
      <img src={`${import.meta.env.BASE_URL}assets/particle/btn_bg_purple.png`} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      <span className="relative z-[1] text-[17px] font-extrabold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]">{children}</span>
    </button>
  )
}
