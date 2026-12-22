export function playGoldSound(file: 'gold-slide.mp3' | 'gold-down.mp3') {
  try {
    const sound = new Audio(`${import.meta.env.BASE_URL}assets/sound/${file}`)
    void sound.play().catch((error: unknown) => console.warn('골드 효과음을 재생하지 못했습니다.', error))
  } catch (error) {
    console.warn('골드 효과음을 재생하지 못했습니다.', error)
  }
}
