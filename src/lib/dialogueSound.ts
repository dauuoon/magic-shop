const MIN_SOUND_INTERVAL_MS = 168

export function startDialogueSound(text: string, characterIntervalMs?: number): () => void {
  const characters = Array.from(text)
  if (!characters.some(character => /[\p{L}\p{N}]/u.test(character))) return () => {}

  const audio = new Audio(`${import.meta.env.BASE_URL}assets/sound/talk-click.mp3`)
  audio.volume = 0.35
  let stopped = false
  let failed = false
  let index = characterIntervalMs ? 0 : characters.findIndex(character => /[\p{L}\p{N}]/u.test(character))
  let nextSoundIndex = 0
  let timer: number | undefined
  const spacing = characterIntervalMs ? Math.ceil(MIN_SOUND_INTERVAL_MS / characterIntervalMs) : 1

  const tick = () => {
    const character = characters[index]
    if (index >= nextSoundIndex && character && /[\p{L}\p{N}]/u.test(character) && !failed) {
      nextSoundIndex = index + spacing
      audio.currentTime = 0
      void audio.play().catch((error: unknown) => {
        if (!stopped && !failed) {
          failed = true
          console.warn('대사 효과음을 재생하지 못했습니다.', error)
        }
      })
    }
    index += 1
    if (index >= characters.length && timer !== undefined) window.clearInterval(timer)
  }

  tick()
  if (characterIntervalMs && index < characters.length) timer = window.setInterval(tick, characterIntervalMs)
  return () => {
    stopped = true
    if (timer !== undefined) window.clearInterval(timer)
    audio.pause()
  }
}
