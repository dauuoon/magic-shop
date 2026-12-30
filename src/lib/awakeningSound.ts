export function startAwakeningSound(startImmediately = false) {
  const audio = new Audio(`${import.meta.env.BASE_URL}assets/sound/twinkle2.mp3`)
  audio.preload = 'auto'
  let active = true
  let revealed = false
  let animationFinished = false
  let successFinished = false
  let resumed = false
  let fallback: number | undefined
  let chargeTimer: number | undefined

  const resumeBgm = () => {
    if (resumed) return
    resumed = true
    window.dispatchEvent(new Event('spiria:resume-bgm-temp'))
  }
  const finishSuccess = () => {
    successFinished = true
    if (animationFinished) resumeBgm()
  }
  const onSuccessError = () => {
    if (!active || !revealed) return
    console.warn('마법석 완성 효과음을 재생하지 못했습니다.', audio.error)
    finishSuccess()
  }
  const onEnded = () => { if (revealed) finishSuccess() }
  audio.addEventListener('ended', onEnded)
  audio.addEventListener('error', onSuccessError)
  window.dispatchEvent(new Event('spiria:pause-bgm-temp'))
  const playCharge = () => {
    void audio.play().then(() => {
      if (!active) audio.pause()
    }).catch((error: unknown) => {
      if (active && !revealed) console.warn('마법석 탄생 효과음을 재생하지 못했습니다.', error)
    })
  }
  if (startImmediately) playCharge()
  else chargeTimer = window.setTimeout(playCharge, 0)

  return {
    reveal() {
      if (!active || revealed) return
      revealed = true
      if (chargeTimer !== undefined) window.clearTimeout(chargeTimer)
      audio.pause()
      audio.src = `${import.meta.env.BASE_URL}assets/sound/craft_success.mp3`
      audio.load()
      fallback = window.setTimeout(finishSuccess, 8000)
      void audio.play().catch((error: unknown) => {
        if (!active) return
        console.warn('마법석 완성 효과음을 재생하지 못했습니다.', error)
        finishSuccess()
      })
    },
    finishAnimation() {
      animationFinished = true
      if (successFinished) resumeBgm()
    },
    dispose() {
      if (!active) return
      active = false
      if (chargeTimer !== undefined) window.clearTimeout(chargeTimer)
      if (fallback !== undefined) window.clearTimeout(fallback)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onSuccessError)
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      resumeBgm()
    },
  }
}
