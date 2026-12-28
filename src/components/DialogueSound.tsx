import { useEffect } from 'react'
import { startDialogueSound } from '../lib/dialogueSound'

export default function DialogueSound({ text, characterIntervalMs, enabled = true }: {
  text: string
  characterIntervalMs?: number
  enabled?: boolean
}) {
  useEffect(() => {
    if (!enabled) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    return startDialogueSound(text, reducedMotion ? undefined : characterIntervalMs)
  }, [text, characterIntervalMs, enabled])
  return null
}
