import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

test('music and effect settings apply separately and keep each sound mix level', async () => {
  const saved = new Map([['spiria.bgm-enabled.v1', 'false']])
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
  }
  class FakeAudio {
    nativeVolume = 1
    muted = false
    get volume() { return this.nativeVolume }
    set volume(value) { this.nativeVolume = value }
    play() { return Promise.resolve() }
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { controlAudio, updateAudioSettings, getAudioSettings } = await vite.ssrLoadModule('/src/lib/audioSettings.ts')
    assert.equal(getAudioSettings().music.muted, true, 'the previous BGM OFF choice is kept')
    assert.equal(getAudioSettings().sfx.muted, false)

    const music = controlAudio(new FakeAudio(), 'music')
    const effect = controlAudio(new FakeAudio(), 'sfx')
    effect.volume = .8
    await effect.play()
    assert.equal(music.muted, true)
    assert.equal(effect.muted, false)

    updateAudioSettings('sfx', { volume: .5 })
    assert.equal(effect.volume, .8)
    assert.equal(effect.nativeVolume, .4)

    updateAudioSettings('sfx', { muted: true })
    updateAudioSettings('music', { muted: false })
    await music.play()
    assert.equal(effect.muted, true)
    assert.equal(music.muted, false)
    assert.deepEqual(JSON.parse(saved.get('spiria.audio-settings.v1')), {
      music: { volume: 1, muted: false }, sfx: { volume: .5, muted: true },
    })
  } finally {
    delete globalThis.localStorage
    await vite.close()
  }
})
