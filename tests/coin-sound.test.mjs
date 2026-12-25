import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('coin sound plays once per transaction and reports playback failures', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  const originalAudio = globalThis.Audio
  const originalWarn = console.warn
  const instances = []
  const warnings = []
  try {
    globalThis.Audio = class {
      constructor(src) {
        this.src = src
        this.plays = 0
        instances.push(this)
      }

      play() {
        this.plays += 1
        return instances.length === 2 ? Promise.reject(new Error('playback blocked')) : Promise.resolve()
      }
    }
    console.warn = (...args) => warnings.push(args)
    const { playCoinSound } = await vite.ssrLoadModule('/src/lib/coinSound.ts')
    playCoinSound()
    playCoinSound()
    await Promise.resolve()

    assert.equal(instances.length, 2)
    for (const audio of instances) {
      assert.match(audio.src, /assets\/sound\/num_coin\.mp3$/)
      assert.equal(audio.volume, 0.72)
      assert.equal(audio.plays, 1)
    }
    assert.equal(warnings.length, 1)
    assert.match(warnings[0][1].message, /playback blocked/)
  } finally {
    globalThis.Audio = originalAudio
    console.warn = originalWarn
    await vite.close()
  }
})

test('slide sound plays once and reports playback failures', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  const originalAudio = globalThis.Audio
  const originalWarn = console.warn
  const instances = []
  const warnings = []
  try {
    globalThis.Audio = class {
      constructor(src) { this.src = src; this.plays = 0; instances.push(this) }
      play() {
        this.plays += 1
        return instances.length === 2 ? Promise.reject(new Error('playback blocked')) : Promise.resolve()
      }
    }
    console.warn = (...args) => warnings.push(args)
    const { playSlideSound } = await vite.ssrLoadModule('/src/lib/slideSound.ts')
    playSlideSound()
    playSlideSound()
    await Promise.resolve()
    assert.equal(instances.length, 2)
    for (const audio of instances) {
      assert.match(audio.src, /assets\/sound\/slide\.mp3$/)
      assert.equal(audio.plays, 1)
      assert.equal(audio.volume, 0.8)
    }
    assert.equal(warnings.length, 1)
    assert.match(warnings[0][1].message, /playback blocked/)
  } finally {
    globalThis.Audio = originalAudio
    console.warn = originalWarn
    await vite.close()
  }
})
