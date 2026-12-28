import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('dialogue sound follows revealed characters, skips punctuation, and stops on cleanup', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  const originalWindow = globalThis.window
  const originalAudio = globalThis.Audio
  let tick
  let cleared = 0
  const sounds = []
  globalThis.window = {
    setInterval(callback, delay) { tick = callback; assert.equal(delay, 42); return 1 },
    clearInterval(id) { assert.equal(id, 1); cleared++ },
  }
  globalThis.Audio = class {
    constructor(src) { this.src = src; sounds.push(this) }
    play() { this.plays = (this.plays ?? 0) + 1; return Promise.resolve() }
    pause() { this.paused = true }
  }
  try {
    const { startDialogueSound } = await vite.ssrLoadModule('/src/lib/dialogueSound.ts')
    const stop = startDialogueSound('“가나다라 마바사”', 42)
    assert.equal(sounds[0].plays, undefined)
    tick()
    assert.equal(sounds[0].plays, 1)
    for (let i = 0; i < 4; i++) tick()
    assert.equal(sounds[0].plays, 1)
    tick()
    assert.equal(sounds[0].plays, 2)
    stop()
    assert.equal(cleared, 1)
    assert.equal(sounds[0].paused, true)
    assert.match(sounds[0].src, /assets\/sound\/talk-click\.mp3$/)

    startDialogueSound('“안녕하세요!”')()
    assert.equal(sounds[1].plays, 1)
    startDialogueSound(' ... \n')()
    assert.equal(sounds.length, 2)
  } finally {
    globalThis.window = originalWindow
    globalThis.Audio = originalAudio
    await vite.close()
  }
})
