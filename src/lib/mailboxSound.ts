export function playMailboxSound(sound: 'paper' | 'send' | 'merchant_open') {
  try {
    const audio = new Audio(`${import.meta.env.BASE_URL}assets/sound/${sound}.mp3`)
    void audio.play().catch((error: unknown) => console.warn('우편 효과음을 재생하지 못했습니다.', error))
  } catch (error) {
    console.warn('우편 효과음을 재생하지 못했습니다.', error)
  }
}
