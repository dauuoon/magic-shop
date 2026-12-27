import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

const storageKey = 'spiria.game-state.v1'

test('story menus unlock at their respective milestones and legacy saves retain access', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getStoryUnlocks } = await vite.ssrLoadModule('/src/data/chapterTwo.ts')
    assert.deepEqual(getStoryUnlocks('welcome', 'notStarted', true),
      { mail: false, sale: false, exchange: false, book: false, auction: false })
    assert.deepEqual(getStoryUnlocks('waiting', 'notStarted', true),
      { mail: true, sale: false, exchange: false, book: false, auction: false })
    assert.deepEqual(getStoryUnlocks('clues', 'notStarted', true),
      { mail: true, sale: true, exchange: false, book: false, auction: false })
    assert.deepEqual(getStoryUnlocks('craft', 'notStarted', true),
      { mail: true, sale: true, exchange: true, book: false, auction: false })
    assert.deepEqual(getStoryUnlocks('complete', 'repair', true),
      { mail: true, sale: true, exchange: true, book: true, auction: false })
    assert.deepEqual(getStoryUnlocks('complete', 'complete', true),
      { mail: true, sale: true, exchange: true, book: true, auction: true })
    assert.deepEqual(getStoryUnlocks('welcome', 'notStarted', false),
      { mail: true, sale: true, exchange: true, book: true, auction: true })
  } finally { await vite.close() }
})

test('chapter two persists ordered progress and repairs once without consuming materials on failure', async () => {
  const saved = new Map()
  let fail = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw new Error('Storage unavailable'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  const servers = []
  const loadStore = async () => {
    const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    servers.push(vite)
    return (await vite.ssrLoadModule('/src/lib/store.ts')).default
  }
  try {
    const store = await loadStore()
    assert.equal(store.getState().progressionEnabled, true)
    store.getState().setScreen('book')
    assert.equal(store.getState().screen, 'loading')
    assert.deepEqual(store.getState().advanceChapterTwo('notStarted'), { ok: false, reason: 'invalidPhase' })
    store.setState(state => ({ chapterOne: { ...state.chapterOne, phase: 'complete' }, inventory: { star: 2, wind: 1 } }))
    assert.deepEqual(store.getState().advanceChapterTwo('notStarted'), { ok: true })
    assert.deepEqual(store.getState().advanceChapterTwo('edwin'), { ok: false, reason: 'invalidPhase' })
    assert.deepEqual(store.getState().advanceChapterTwo('serena'), { ok: true })
    assert.deepEqual(store.getState().advanceChapterTwo('edwin'), { ok: true })
    store.setState({ inventory: { star: 2, wind: 0 } })
    assert.deepEqual(store.getState().advanceChapterTwo('repair'), { ok: false, reason: 'insufficientMaterial' })
    store.setState({ inventory: { star: 0, wind: 1 } })
    assert.deepEqual(store.getState().advanceChapterTwo('repair'), { ok: false, reason: 'insufficientMaterial' })
    assert.equal(store.getState().chapterTwo, 'repair')
    store.setState({ inventory: { star: 2, wind: 1 } })
    fail = true
    assert.deepEqual(store.getState().advanceChapterTwo('repair'), { ok: false, reason: 'storage' })
    assert.deepEqual(store.getState().inventory, { star: 2, wind: 1 })
    assert.equal(store.getState().chapterTwo, 'repair')
    fail = false
    assert.deepEqual(store.getState().advanceChapterTwo('repair'), { ok: true })
    assert.deepEqual(store.getState().inventory, { star: 1, wind: 0 })
    assert.deepEqual(store.getState().advanceChapterTwo('repair'), { ok: false, reason: 'invalidPhase' })
    const restored = await loadStore()
    assert.equal(restored.getState().progressionEnabled, true)
    assert.equal(restored.getState().chapterTwo, 'aftermath')
    assert.equal(restored.getState().inventory.star, 1)
    assert.equal(restored.getState().inventory.wind, 0)
    assert.deepEqual(restored.getState().advanceChapterTwo('aftermath'), { ok: true })
    assert.equal(JSON.parse(saved.get(storageKey)).chapterTwo, 'complete')
  } finally {
    for (const vite of servers) await vite.close()
    delete globalThis.localStorage
  }
})

test('old saves keep all menu access after reloading while a fresh reset enables progression', async () => {
  const saved = new Map([[storageKey, JSON.stringify({
    level: 2, expInLevel: 0, coins: 50, inventory: {}, mana: 5, manaUpdatedAt: null,
  })]])
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    assert.equal(store.getState().progressionEnabled, false)
    store.getState().addCoins(1)
    assert.equal(JSON.parse(saved.get(storageKey)).progressionEnabled, false)
    store.getState().resetGameData()
    assert.equal(store.getState().progressionEnabled, true)
    assert.equal(JSON.parse(saved.get(storageKey)).progressionEnabled, true)
  } finally { await vite.close(); delete globalThis.localStorage }
})
