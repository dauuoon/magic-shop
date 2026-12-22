import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('changing pages with the same BGM preserves playback, while changing tracks resets it', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { prepareBgmTrack } = await vite.ssrLoadModule('/src/components/BgmPlayer.tsx')
    const audio = {
      src: null,
      currentTime: 0,
      pauses: 0,
      getAttribute() { return this.src },
      setAttribute(_, value) { this.src = value; this.currentTime = 0 },
      removeAttribute() { this.src = null },
      load() { this.currentTime = 0 },
      pause() { this.pauses += 1 },
    }
    prepareBgmTrack(audio, '/assets/magic.mp3', 0.25)
    audio.currentTime = 37
    const pauses = audio.pauses
    prepareBgmTrack(audio, '/assets/magic.mp3', 0.25)
    assert.equal(audio.currentTime, 37)
    assert.equal(audio.pauses, pauses)
    prepareBgmTrack(audio, '/assets/main.mp3', 0.35)
    assert.equal(audio.currentTime, 0)
    assert.equal(audio.pauses, pauses + 1)
    assert.equal(audio.volume, 0.35)
    prepareBgmTrack(audio, null, 0.35)
    assert.equal(audio.src, null)
  } finally {
    await vite.close()
  }
})

test('main and crafting-related screens share music while preserving custom tracks and legacy settings', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getBgmSelection, prepareBgmTrack } = await vite.ssrLoadModule('/src/components/BgmPlayer.tsx')
    const { DEFAULT_SCENE_PROJECT, upgradeSceneProject } = await vite.ssrLoadModule('/src/lib/screenEditor.ts')
    const project = structuredClone(DEFAULT_SCENE_PROJECT)
    const main = project.pages.find(page => page.gameScreen === 'main')
    const craft = project.pages.find(page => page.gameScreen === 'craft')
    const baseline = getBgmSelection('main', false, project)
    const audio = {
      src: null, currentTime: 0, pauses: 0,
      getAttribute() { return this.src },
      setAttribute(_, value) { this.src = value; this.currentTime = 0 },
      removeAttribute() { this.src = null },
      load() { this.currentTime = 0 },
      pause() { this.pauses += 1 },
    }
    prepareBgmTrack(audio, baseline.music, baseline.volume)
    audio.currentTime = 37
    for (const screen of ['craft', 'craftResult', 'bag', 'book', 'spiritDetail', 'exchange', 'main']) {
      const selected = getBgmSelection(screen, false, project)
      assert.equal(selected.music, baseline.music)
      assert.equal(selected.volume, baseline.volume)
      prepareBgmTrack(audio, selected.music, selected.volume)
      assert.equal(audio.currentTime, 37)
    }
    main.bgm = 'assets/sound/custom.mp3'
    assert.deepEqual(getBgmSelection('craft', false, project), getBgmSelection('main', false, project))
    craft.bgm = 'assets/sound/other.mp3'
    assert.notEqual(getBgmSelection('craft', false, project).music, getBgmSelection('main', false, project).music)
    main.bgm = undefined
    craft.bgm = 'assets/sound/bgm1.mp3'
    assert.equal(getBgmSelection('craft', false, project).music, null)

    const legacy = structuredClone(DEFAULT_SCENE_PROJECT)
    legacy.schemaRevision = 7
    legacy.pages.find(page => page.gameScreen === 'craft').bgm = 'assets/sound/magic_bgm.mp3'
    legacy.pages.find(page => page.gameScreen === 'bag').bgm = 'assets/sound/custom.mp3'
    const upgraded = upgradeSceneProject(legacy)
    assert.equal(upgraded.schemaRevision, 8)
    assert.equal(upgraded.pages.find(page => page.gameScreen === 'craft').bgm, 'assets/sound/bgm1.mp3')
    assert.equal(upgraded.pages.find(page => page.gameScreen === 'bag').bgm, 'assets/sound/custom.mp3')
    assert.equal(upgraded.pages.find(page => page.gameScreen === 'sale').bgm, 'assets/sound/magic_bgm.mp3')
    upgraded.pages.find(page => page.gameScreen === 'craft').bgm = 'assets/sound/magic_bgm.mp3'
    assert.equal(upgradeSceneProject(upgraded).pages.find(page => page.gameScreen === 'craft').bgm, 'assets/sound/magic_bgm.mp3')
  } finally {
    await vite.close()
  }
})
