export function playCoinSound() {
  try {
    const audio = new Audio(`${import.meta.env.BASE_URL}assets/sound/num_coin.mp3`)
    audio.volume = 0.72
    void audio.play().catch((error: unknown) => console.warn('코인 효과음을 재생하지 못했습니다.', error))
  } catch (error) {
    console.warn('코인 효과음을 재생하지 못했습니다.', error)
  }
}
