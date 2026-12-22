export function playStoneDropSound() {
  const sound = new Audio(`${import.meta.env.BASE_URL}assets/sound/magicstone_drop.mp3`)
  sound.volume = 0.8
  void sound.play().catch((error: unknown) => console.warn('마법석 배치 효과음을 재생하지 못했습니다.', error))
}
