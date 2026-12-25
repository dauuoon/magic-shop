import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const key = 'spiria.game-state.v1'
const itemId = 'crafted_flower_leaf_water_flower_1'
const item = {
  id: itemId, name: '꽃 마법석', category: '기타',
  craftedMaterialIds: ['flower', 'leaf', 'water'], modifierMaterialId: 'flower', frame: 'rounded',
}

async function withStore(run) {
  const saved = new Map([[key, JSON.stringify({
    level: 5, expInLevel: 0, coins: 50, inventory: { [itemId]: 1 },
    mana: 2, manaUpdatedAt: 9999999999999, craftedItems: { [itemId]: item },
    appraiserRelationshipsVersion: 2,
  })]])
  const servers = []
  let shouldFail = false
  const originalRandom = Math.random
  globalThis.localStorage = {
    getItem: name => saved.get(name) ?? null,
    setItem: (name, value) => {
      if (shouldFail) throw new Error('Storage unavailable')
      saved.set(name, String(value))
    },
    removeItem: name => saved.delete(name),
  }
  const load = async () => {
    const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    servers.push(vite)
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    return { store, vite }
  }
  try {
    await run({ ...await load(), reload: load, fail: value => { shouldFail = value }, saved })
  } finally {
    Math.random = originalRandom
    for (const server of servers) await server.close()
    delete globalThis.localStorage
  }
}

test('visits use probability, current unlocked region, random frame and per-region limit', async () => {
  await withStore(async ({ store, reload, vite }) => {
    const { addCalendarDays } = await vite.ssrLoadModule('/src/data/mail.ts')
    Math.random = () => 0.2
    assert.deepEqual(store.getState().tryRowenVisit(), { ok: true, appeared: false })
    assert.deepEqual(store.getState().tryRowenVisit(), { ok: true, appeared: false })
    store.setState(state => ({ gameDay: { ...state.gameDay, date: addCalendarDays(state.gameDay.date, 1) } }))
    const sequence = [0.1, 0.5]
    Math.random = () => sequence.shift() ?? 0
    assert.deepEqual(store.getState().tryRowenVisit(), { ok: true, appeared: true })
    assert.deepEqual(store.getState().rowen, {
      visits: { wind_canyon: 1 }, request: { regionId: 'wind_canyon', frame: 'rounded' },
    })
    assert.deepEqual(store.getState().tryRowenVisit(), { ok: true, appeared: false })
    const { store: restored } = await reload()
    assert.deepEqual(restored.getState().rowen, store.getState().rowen)
    restored.setState({ rowen: { visits: { wind_canyon: 3 }, request: null } })
    Math.random = () => 0
    assert.deepEqual(restored.getState().tryRowenVisit(), { ok: true, appeared: false })
  })
})

test('new requests choose only craftable frames', async () => {
  await withStore(async ({ store, vite }) => {
    const { SELECTABLE_STONE_FRAMES } = await vite.ssrLoadModule('/src/data/itemCrafting.ts')
    const frames = []
    for (const roll of [0, 0.499, 0.5, 0.999]) {
      store.setState({ rowen: { visits: {}, request: null }, rowenVisitDay: null })
      const sequence = [0, roll]
      Math.random = () => sequence.shift() ?? 0
      assert.equal(store.getState().tryRowenVisit().appeared, true)
      frames.push(store.getState().rowen.request.frame)
    }
    assert.deepEqual(frames, ['classic', 'classic', 'rounded', 'rounded'])
    assert.ok(frames.every(frame => SELECTABLE_STONE_FRAMES.includes(frame)))
  })
})

test('legacy diamond requests remain completable without changing saved stones or visit counts', async () => {
  await withStore(async ({ saved, reload }) => {
    const legacy = JSON.parse(saved.get(key))
    legacy.rowen = { visits: { wind_canyon: 2 }, request: { regionId: 'wind_canyon', frame: 'circle' } }
    legacy.craftedItems[itemId].frame = 'circle'
    const classicId = 'crafted_flower_leaf_water_flower_2'
    legacy.craftedItems[classicId] = { ...item, id: classicId, frame: 'classic' }
    legacy.inventory[classicId] = 1
    saved.set(key, JSON.stringify(legacy))
    const { store } = await reload()
    assert.deepEqual(store.getState().rowen, {
      visits: { wind_canyon: 2 }, request: { regionId: 'wind_canyon', frame: 'classic' },
    })
    assert.equal(store.getState().craftedItems[itemId].frame, 'circle')
    assert.deepEqual(store.getState().completeRowenRequest(itemId), { ok: false, reason: 'invalidItem' })
    assert.deepEqual(store.getState().completeRowenRequest(classicId), { ok: true })
    const restored = (await reload()).store.getState()
    assert.equal(restored.rowen.request, null)
    assert.equal(restored.rowen.visits.wind_canyon, 2)
    assert.equal(restored.coins, 150)
    assert.equal(restored.craftedItems[itemId].frame, 'circle')
    assert.equal(restored.inventory[itemId], 1)
    assert.equal(restored.inventory[classicId], 0)
  })
})

test('delivery checks the requested frame and saves item, reward and completion atomically', async () => {
  await withStore(async ({ store, reload, fail, saved }) => {
    let values = [0.1, 0.5]
    Math.random = () => values.shift() ?? 0
    store.getState().tryRowenVisit()
    assert.deepEqual(store.getState().completeRowenRequest('missing'), { ok: false, reason: 'invalidItem' })
    store.setState(state => ({ craftedItems: { ...state.craftedItems, [itemId]: { ...state.craftedItems[itemId], frame: 'circle' } } }))
    assert.deepEqual(store.getState().completeRowenRequest(itemId), { ok: false, reason: 'invalidItem' })
    store.setState(state => ({ craftedItems: { ...state.craftedItems, [itemId]: item } }))
    store.setState(state => ({ auction: { ...state.auction, active: { status: 'pending', itemId } } }))
    assert.deepEqual(store.getState().completeRowenRequest(itemId), { ok: false, reason: 'invalidItem' })
    store.setState(state => ({ auction: { ...state.auction, active: null } }))
    const before = saved.get(key)
    fail(true)
    assert.deepEqual(store.getState().completeRowenRequest(itemId), { ok: false, reason: 'storage' })
    assert.equal(saved.get(key), before)
    assert.equal(store.getState().coins, 50)
    assert.equal(store.getState().inventory[itemId], 1)
    fail(false)
    assert.deepEqual(store.getState().completeRowenRequest(itemId), { ok: true })
    assert.deepEqual(store.getState().completeRowenRequest(itemId), { ok: false, reason: 'invalidItem' })
    const { store: restored } = await reload()
    assert.equal(restored.getState().inventory[itemId], 0)
    assert.equal(restored.getState().coins, 150)
    assert.equal(restored.getState().rowen.request, null)
    assert.equal(restored.getState().rowen.visits.wind_canyon, 1)
  })
})

test('rowen is in all and other tabs, with a shared detail screen, without joining trade roles', async () => {
  await withStore(async ({ vite }) => {
    const { default: PeopleCodex } = await vite.ssrLoadModule('/src/components/PeopleCodex.tsx')
    const { default: BookScreen } = await vite.ssrLoadModule('/src/components/BookScreen.tsx')
    const { AppraiserDetailScreen } = await vite.ssrLoadModule('/src/components/SpiritDetailScreen.tsx')
    const { APPRAISER_IDS } = await vite.ssrLoadModule('/src/data/appraiserRelationships.ts')
    const { BIDDER_IDS } = await vite.ssrLoadModule('/src/data/bidderProfiles.ts')
    const renderList = () => renderToStaticMarkup(React.createElement(PeopleCodex))
    const markup = renderList()
    assert.match(markup, /로웬 상세/)
    assert.match(markup, /people-codex-bidder is-rowen"><span aria-hidden="true" class="bidder-idle-sprite bidder-profile-sprite"/)
    assert.match(markup, /people-codex-hearts/)
    const book = renderToStaticMarkup(React.createElement(BookScreen))
    for (const label of ['전체(11)', '감정사(2)', '입찰자(8)', '기타(1)']) assert.ok(book.includes(label))
    const detail = renderToStaticMarkup(React.createElement(AppraiserDetailScreen, { buyer: 'rowen' }))
    assert.match(detail, /직업: 우편배달부/)
    assert.match(detail, /관계 단계/)
    assert.match(detail, /말풍선 소통/)
    assert.match(detail, /아직 등록된 취향이 없어요/)
    assert.match(detail, /bidder-idle-sprite/)
    assert.ok(!APPRAISER_IDS.includes('rowen') && !BIDDER_IDS.includes('rowen'))
  })
})

test('rowen conversations preserve old relationships and persist costs, affinity, limits and lines atomically', async () => {
  await withStore(async ({ saved, reload, fail }) => {
    const previous = { affinity: 12.25, stage: 'awkward', discoveredPreferenceIds: [], seenPreferenceIds: [] }
    const legacy = JSON.parse(saved.get(key))
    legacy.appraiserRelationships = { serena: previous }
    saved.set(key, JSON.stringify(legacy))
    const { store } = await reload()
    assert.deepEqual(store.getState().appraiserRelationships.serena, previous)
    assert.equal(store.getState().appraiserRelationships.rowen.affinity, 0)
    Math.random = () => 0
    const first = store.getState().talkToAppraiser('rowen')
    assert.equal(first.cost, 10)
    assert.equal(store.getState().appraiserRelationships.rowen.affinity, 0.1)
    assert.equal(store.getState().coins, 40)
    const before = structuredClone({
      coins: store.getState().coins,
      relationships: store.getState().appraiserRelationships,
      conversations: store.getState().appraiserConversations,
    })
    const savedBefore = saved.get(key)
    fail(true)
    assert.deepEqual(store.getState().talkToAppraiser('rowen'), { ok: false, reason: 'storage' })
    assert.equal(saved.get(key), savedBefore)
    assert.equal(store.getState().coins, before.coins)
    assert.deepEqual(store.getState().appraiserRelationships, before.relationships)
    assert.deepEqual(store.getState().appraiserConversations, before.conversations)
    fail(false)
    const second = store.getState().talkToAppraiser('rowen')
    const third = store.getState().talkToAppraiser('rowen')
    assert.equal(new Set([first.line, second.line, third.line]).size, 3)
    assert.deepEqual(store.getState().talkToAppraiser('rowen'), { ok: false, reason: 'limit' })
    const restored = (await reload()).store
    assert.equal(restored.getState().coins, 20)
    assert.equal(restored.getState().appraiserRelationships.rowen.affinity, 0.3)
    assert.deepEqual(restored.getState().appraiserRelationships.serena, previous)
    assert.equal(restored.getState().appraiserConversations.counts.rowen, 3)
    assert.deepEqual(restored.getState().appraiserConversations.usedLines.rowen, [0, 1, 2])
    assert.deepEqual(restored.getState().talkToAppraiser('rowen'), { ok: false, reason: 'limit' })
    restored.setState({ coins: 9, appraiserConversations: { dayKey: '2000-01-01', counts: {}, usedLines: {} } })
    assert.deepEqual(restored.getState().talkToAppraiser('rowen'), { ok: false, reason: 'insufficientCoins' })
    assert.equal(restored.getState().appraiserRelationships.rowen.affinity, 0.3)
  })
})
