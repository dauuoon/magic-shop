import { useEffect, useRef, useState } from 'react'
import { animate } from 'framer-motion'

export default function AnimatedNumber({ value, initialValue = value, duration = .4, reducedMotion }: {
  value: number; initialValue?: number; duration?: number; reducedMotion: boolean | null
}) {
  const start = reducedMotion ? value : initialValue
  const current = useRef(start)
  const [displayed, setDisplayed] = useState(start)

  useEffect(() => {
    if (reducedMotion) {
      current.current = value
      setDisplayed(value)
      return
    }
    if (current.current === value) return
    const animation = animate(current.current, value, {
      duration,
      ease: 'easeOut',
      onUpdate: latest => {
        current.current = latest
        setDisplayed(Math.floor(latest))
      },
      onComplete: () => {
        current.current = value
        setDisplayed(value)
      },
    })
    return () => animation.stop()
  }, [value, duration, reducedMotion])

  return <>{displayed.toLocaleString()}</>
}
