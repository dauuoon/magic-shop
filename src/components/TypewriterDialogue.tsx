import { useEffect, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { formatDialogue } from '../lib/dialogueText'
import { dialogueKeywords } from './DialogueKeywords'
import DialogueSound from './DialogueSound'

export default function TypewriterDialogue({ text }: { text: string }) {
  const formatted = formatDialogue(text)
  const reducedMotion = useReducedMotion()
  const [visibleCount, setVisibleCount] = useState(0)

  useEffect(() => {
    setVisibleCount(reducedMotion ? formatted.length : 0)
    if (reducedMotion || !formatted.length) return
    let count = 0
    const timer = window.setInterval(() => {
      count += 1
      setVisibleCount(count)
      if (count >= formatted.length) window.clearInterval(timer)
    }, 42)
    return () => window.clearInterval(timer)
  }, [formatted, reducedMotion])

  return <>
    <DialogueSound text={formatted} characterIntervalMs={42} />
    <span className="sr-only" aria-live="polite">{formatted}</span>
    <p aria-hidden="true">{dialogueKeywords(formatted, visibleCount)}</p>
  </>
}
