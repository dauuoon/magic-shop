import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const storageKey = 'spiria.game-state.v1'
const markedBoard = (ids, leaderId) => ({
  version: 3,
  size: 3,
  leaderId,
  mark: { effect: 'glow', position: [0, 0] },
  placements: [
    { materialId: leaderId, anchor: [0, 0], turns: 0 },
    ...ids.filter(id => id !== leaderId).map((materialId, index) => ({ materialId, anchor: [2, index], turns: 0 })),
  ],
  effects: [],
  paths: [],
})

test('crafting displays the current chapter guidance on the original request parchment', async () => {
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { default: Quest } = await vite.ssrLoadModule('/src/components/ChapterOneQuest.tsx')
    const initial = store.getInitialState()
    const previousChapter = initial.chapterOne
    try {
      for (const [phase, text] of [
        ['clues', '감정 화면에서 숲속의 편지'],
        ['craft', '별 재료가 가장 많이 들어간 마법석'],
        ['delivery', '마법석을 만들었어요'],
      ]) {
        initial.chapterOne = { ...previousChapter, phase }
        const html = renderToStaticMarkup(React.createElement(Quest))
        assert.match(html, /paper_bg_light_l\.png/)
        assert.ok(html.includes(text))
        assert.match(html, /data-tutorial-target="quest"/)
      }
      initial.chapterOne = { ...previousChapter, phase: 'waiting' }
      assert.equal(renderToStaticMarkup(React.createElement(Quest)), '')
    } finally { initial.chapterOne = previousChapter }
  } finally { await vite.close(); delete globalThis.localStorage }
})

test('chapter one persists from Rowen letter through appraiser clues, star-led crafting and delivery', async () => {
  const saved = new Map()
  let shouldFailStorage = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => {
      if (shouldFailStorage) throw new Error('Storage unavailable')
      saved.set(key, String(value))
    },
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
    assert.equal(store.getState().startChapterOne().ok, true)
    assert.equal(store.getState().chapterOne.phase, 'welcome')
    assert.equal(store.getState().rowen.met, true)
    assert.equal(store.getState().beginChapterOneRequest().ok, true)
    const startingCoins = store.getState().coins
    store.setState({ inventory: { ...store.getState().inventory, flower: 1 } })
    shouldFailStorage = true
    assert.deepEqual(store.getState().completeChapterOneIntroRequest(), { ok: false, reason: 'storage' })
    assert.equal(store.getState().inventory.flower, 1)
    assert.equal(store.getState().chapterOne.phase, 'request')
    shouldFailStorage = false
    assert.deepEqual(store.getState().completeChapterOneIntroRequest(), { ok: true })
    assert.equal(store.getState().inventory.flower, 0)
    assert.equal(store.getState().coins, startingCoins + 50)
    assert.equal(store.getState().chapterOne.phase, 'waiting')
    const waitingDay = store.getState().chapterOne.waitUntilDay
    assert.equal(store.getState().advanceGameDay(store.getState().gameDay.day).ok, true)
    assert.equal(store.getState().gameDay.day, waitingDay)
    assert.equal(store.getState().chapterOne.phase, 'intro')
    assert.equal(store.getState().acceptChapterOneLetter().ok, true)
    assert.deepEqual(store.getState().askChapterOneAppraiser('serena'), { ok: true, phase: 'clues' })
    assert.deepEqual(store.getState().askChapterOneAppraiser('edwin'), { ok: true, phase: 'craft' })

    const materials = ['star', 'soil', 'wind']
    store.setState({ inventory: { star: 1, soil: 1, wind: 1 } })
    const crafted = store.getState().craftItemFromMaterials(
      materials, [40, 30, 30], 'data:image/png;base64,aGVsbG8=', 'star', 300, markedBoard(materials, 'star'), 344,
    )
    assert.equal(crafted.ok, true)
    assert.equal(store.getState().chapterOne.phase, 'delivery')
    assert.equal(store.getState().chapterOne.craftedItemId, crafted.itemId)
    assert.equal(store.getState().inventory[crafted.itemId], 1)

    const beforeDelivery = saved.get(storageKey)
    shouldFailStorage = true
    assert.deepEqual(store.getState().completeChapterOneDelivery(), { ok: false, reason: 'storage' })
    assert.equal(saved.get(storageKey), beforeDelivery)
    assert.equal(store.getState().chapterOne.phase, 'delivery')
    shouldFailStorage = false

    assert.deepEqual(store.getState().completeChapterOneDelivery(), { ok: true })
    assert.equal(store.getState().chapterOne.phase, 'complete')
    assert.equal(store.getState().inventory[crafted.itemId], 0)
    assert.equal(store.getState().appraiserRelationships.rowen.affinity, 0.2)

    const restored = await loadStore()
    assert.equal(restored.getState().chapterOne.phase, 'complete')
    assert.equal(restored.getState().chapterOne.craftedItemId, crafted.itemId)
    assert.equal(restored.getState().inventory[crafted.itemId], 0)
  } finally {
    for (const vite of servers) await vite.close()
    delete globalThis.localStorage
  }
})

test('chapter one rejects actions out of order and an unrelated delivered stone', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    assert.deepEqual(store.getState().acceptChapterOneLetter(), { ok: false, reason: 'invalidPhase' })
    assert.deepEqual(store.getState().askChapterOneAppraiser('serena'), { ok: false, reason: 'invalidPhase' })
    assert.deepEqual(store.getState().completeChapterOneDelivery(), { ok: false, reason: 'invalidItem' })

    const unrelatedId = 'crafted_unrelated'
    store.setState({
      chapterOne: { phase: 'delivery', serenaClue: true, edwinClue: true, craftedItemId: unrelatedId, waitUntilDay: null },
      craftedItems: { [unrelatedId]: { id: unrelatedId, craftedMaterialIds: ['flower', 'leaf', 'water'], modifierMaterialId: 'soil' } },
      inventory: { [unrelatedId]: 1 },
    })
    assert.deepEqual(store.getState().completeChapterOneDelivery(), { ok: false, reason: 'invalidItem' })
    assert.equal(store.getState().inventory[unrelatedId], 1)
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})
