import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('auction ambience is selected only on the auction screen and removed on exit', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getBgmSelection, prepareBgmTrack } = await vite.ssrLoadModule('/src/components/BgmPlayer.tsx')
    const { DEFAULT_SCENE_PROJECT } = await vite.ssrLoadModule('/src/lib/screenEditor.ts')
    const project = structuredClone(DEFAULT_SCENE_PROJECT)
    const auction = getBgmSelection('auction', false, project)
    assert.match(auction.ambience, /\/assets\/sound\/auction-ambience\.mp3$/)
    assert.match(auction.music, /\/assets\/sound\/magic_bgm\.mp3$/)
    const audio = {
      src: null, pauses: 0,
      getAttribute() { return this.src },
      setAttribute(_name, value) { this.src = value },
      removeAttribute() { this.src = null },
      load() {},
      pause() { this.pauses += 1 },
    }
    prepareBgmTrack(audio, auction.ambience, .28)
    const pauses = audio.pauses
    const sale = getBgmSelection('sale', false, project)
    assert.equal(sale.ambience, null)
    prepareBgmTrack(audio, sale.ambience, .28)
    assert.equal(audio.src, null)
    assert.equal(audio.pauses, pauses + 1)
    project.pages.find(page => page.gameScreen === 'auction').bgm = 'assets/sound/custom.mp3'
    assert.equal(getBgmSelection('auction', false, project).ambience, auction.ambience)
  } finally {
    await vite.close()
  }
})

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

test('weather music stays the same on ordinary screens without changing saved scene settings', async () => {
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
      assert.equal(selected.volume, screen === 'bag' ? baseline.volume * .65 : baseline.volume)
      prepareBgmTrack(audio, selected.music, selected.volume)
      assert.equal(audio.currentTime, 37)
    }
    main.bgm = 'assets/sound/custom.mp3'
    assert.deepEqual(getBgmSelection('craft', false, project), getBgmSelection('main', false, project))
    craft.bgm = 'assets/sound/other.mp3'
    assert.equal(getBgmSelection('craft', false, project).music, getBgmSelection('main', false, project).music)
    main.bgm = undefined
    craft.bgm = 'assets/sound/bgm1.mp3'
    assert.equal(getBgmSelection('craft', false, project).music, baseline.music)
    for (const [weather, filename] of [['clear', 'default'], ['rain', 'rain'], ['wind', 'wind']]) {
      for (const screen of ['main', 'craft', 'bag', 'exchange']) {
        assert.match(getBgmSelection(screen, false, project, weather).music, new RegExp(`bgm1_${filename}\\.mp3$`))
      }
    }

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

test('exploration, appraisal and auction use screen music and retain ambience and overrides', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getBgmSelection } = await vite.ssrLoadModule('/src/components/BgmPlayer.tsx')
    const { DEFAULT_SCENE_PROJECT } = await vite.ssrLoadModule('/src/lib/screenEditor.ts')
    const project = structuredClone(DEFAULT_SCENE_PROJECT)
    for (const weather of ['clear', 'rain', 'wind']) {
      assert.match(getBgmSelection('expedition', false, project, weather).music, /expedition_bgm\.mp3$/)
      for (const screen of ['map1', 'map2', 'map3', 'map4', 'map5']) {
        assert.match(getBgmSelection(screen, false, project, weather).music, /expedition_bgm\.mp3$/)
        assert.match(getBgmSelection(screen, true, project, weather).music, /expedition_hidden_bgm\.mp3$/)
        assert.ok(getBgmSelection(screen, false, project, weather).ambience)
      }
      for (const screen of ['sale', 'auction']) {
        assert.match(getBgmSelection(screen, false, project, weather).music, /magic_bgm\.mp3$/)
      }
    }
    project.pages.find(page => page.gameScreen === 'map1').bgm = 'assets/sound/custom.mp3'
    assert.match(getBgmSelection('map1', true, project, 'rain').music, /custom\.mp3$/)
    assert.equal(getBgmSelection('map1', true, project, 'rain').ambience, null)
    project.pages.find(page => page.gameScreen === 'sale').bgm = undefined
    assert.equal(getBgmSelection('sale', false, project, 'rain').music, null)
  } finally {
    await vite.close()
  }
})
