export function playSlideSound() {
  const sound = new Audio(`${import.meta.env.BASE_URL}assets/sound/slide.mp3`)
  sound.volume = 0.8
  void sound.play().catch((error: unknown) => console.warn('슬라이드 효과음을 재생하지 못했습니다.', error))
}
