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

test('visits use 40 percent probability and continue beyond the old region limit', async () => {
  await withStore(async ({ store, reload, vite }) => {
    const { addCalendarDays } = await vite.ssrLoadModule('/src/data/mail.ts')
    Math.random = () => 0.4
    assert.deepEqual(store.getState().tryRowenVisit(), { ok: true, appeared: false })
    assert.deepEqual(store.getState().tryRowenVisit(), { ok: true, appeared: false })
    store.setState(state => ({ gameDay: { ...state.gameDay, date: addCalendarDays(state.gameDay.date, 1) } }))
    const sequence = [0.3999, 0.9, 0.5]
    Math.random = () => sequence.shift() ?? 0
    assert.deepEqual(store.getState().tryRowenVisit(), { ok: true, appeared: true })
    assert.deepEqual(store.getState().rowen, {
      visits: { wind_canyon: 1 }, request: { regionId: 'wind_canyon', frame: 'rounded' },
      seenAffinity: 0,
    })
    assert.deepEqual(store.getState().tryRowenVisit(), { ok: true, appeared: false })
    const { store: restored } = await reload()
    assert.deepEqual(restored.getState().rowen, store.getState().rowen)
    restored.setState({ rowen: { visits: { wind_canyon: 3 }, request: null }, rowenVisitDay: null })
    const next = [0, 0.9, 0]
    Math.random = () => next.shift() ?? 0
    assert.deepEqual(restored.getState().tryRowenVisit(), { ok: true, appeared: true })
    assert.equal(restored.getState().rowen.visits.wind_canyon, 4)
    assert.equal((await reload()).store.getState().rowen.visits.wind_canyon, 4)
  })
})

test('new requests choose only craftable frames', async () => {
  await withStore(async ({ store, vite }) => {
    const { SELECTABLE_STONE_FRAMES } = await vite.ssrLoadModule('/src/data/itemCrafting.ts')
    const frames = []
    for (const roll of [0, 0.499, 0.5, 0.999]) {
      store.setState({ rowen: { visits: {}, request: null }, rowenVisitDay: null })
      const sequence = [0, 0.9, roll]
      Math.random = () => sequence.shift() ?? 0
      assert.equal(store.getState().tryRowenVisit().appeared, true)
      frames.push(store.getState().rowen.request.frame)
    }
    assert.deepEqual(frames, ['classic', 'classic', 'rounded', 'rounded'])
    assert.ok(frames.every(frame => SELECTABLE_STONE_FRAMES.includes(frame)))
  })
})

test('material requests select common materials in the current unlocked region', async () => {
  await withStore(async ({ store }) => {
    const materials = []
    for (const roll of [0, 0.249, 0.25, 0.5, 0.999]) {
      store.setState({ rowen: { visits: {}, request: null }, rowenVisitDay: null })
      const sequence = [0, 0, roll]
      Math.random = () => sequence.shift() ?? 0
      assert.equal(store.getState().tryRowenVisit().appeared, true)
      const request = store.getState().rowen.request
      assert.equal(request.regionId, 'wind_canyon')
      assert.equal(request.amount, 3)
      materials.push(request.materialId)
    }
    assert.deepEqual(materials, ['wind', 'wind', 'water', 'leaf', 'star'])
  })
})

test('a passing visit can gift one regional material without affinity and survives retries and reloads', async () => {
  await withStore(async ({ store, reload, fail, saved }) => {
    const sequence = [0, 0.5, 0.5]
    Math.random = () => sequence.shift() ?? 0
    assert.equal(store.getState().appraiserRelationships.rowen.affinity, 0)
    assert.equal(store.getState().tryRowenVisit().appeared, true)
    const gift = { kind: 'material', materialId: 'leaf', amount: 1 }
    assert.deepEqual(store.getState().rowen.gift, gift)
    assert.equal(store.getState().rowen.request, null)
    assert.equal(store.getState().rowenNoticePending, true)
    const restored = (await reload()).store
    assert.deepEqual(restored.getState().rowen.gift, gift)
    const before = saved.get(key)
    const count = restored.getState().inventory.leaf ?? 0
    fail(true)
    assert.deepEqual(restored.getState().claimRowenGift(), { ok: false, reason: 'storage' })
    assert.equal(saved.get(key), before)
    assert.equal(restored.getState().inventory.leaf ?? 0, count)
    fail(false)
    assert.deepEqual(restored.getState().claimRowenGift(), { ok: true })
    assert.deepEqual(restored.getState().claimRowenGift(), { ok: false, reason: 'noGift' })
    assert.equal((await reload()).store.getState().inventory.leaf, count + 1)
  })
})

test('material delivery persists the request and atomically exchanges three items for 50 gold', async () => {
  await withStore(async ({ store, reload, fail, saved, vite }) => {
    const sequence = [0, 0, 0]
    Math.random = () => sequence.shift() ?? 0
    store.setState(state => ({ inventory: { ...state.inventory, wind: 2, water: 3 } }))
    assert.equal(store.getState().tryRowenVisit().appeared, true)
    assert.deepEqual(store.getState().rowen.request, { regionId: 'wind_canyon', materialId: 'wind', amount: 3 })
    assert.deepEqual((await reload()).store.getState().rowen.request, store.getState().rowen.request)
    assert.equal(store.getState().advanceGameDay(store.getState().gameDay.day).ok, true)
    assert.deepEqual(store.getState().rowen.request, { regionId: 'wind_canyon', materialId: 'wind', amount: 3 })
    assert.equal(store.getState().rowen.visits.wind_canyon, 1)
    assert.equal(store.getState().completeRowenRequest('water').reason, 'invalidItem')
    assert.equal(store.getState().completeRowenRequest('wind').reason, 'invalidItem')
    store.setState(state => ({ inventory: { ...state.inventory, wind: 5 } }))
    const before = saved.get(key)
    fail(true)
    assert.equal(store.getState().completeRowenRequest('wind').reason, 'storage')
    assert.equal(saved.get(key), before)
    assert.equal(store.getState().inventory.wind, 5)
    assert.equal(store.getState().coins, 50)
    assert.equal(store.getState().appraiserRelationships.rowen.affinity, 0)
    fail(false)
    assert.deepEqual(store.getState().completeRowenRequest('wind'), { ok: true })
    assert.equal(store.getState().inventory.wind, 2)
    assert.equal(store.getState().coins, 100)
    assert.equal(store.getState().appraiserRelationships.rowen.affinity, 0.1)
    assert.equal(store.getState().completeRowenRequest('wind').reason, 'invalidItem')
    assert.equal(store.getState().tryRowenVisit().appeared, false)
    const restored = (await reload()).store.getState()
    assert.equal(restored.inventory.wind, 2)
    assert.equal(restored.coins, 100)
    assert.equal(restored.rowen.request, null)
    assert.equal(restored.appraiserRelationships.rowen.affinity, 0.1)
    const { addCalendarDays } = await vite.ssrLoadModule('/src/data/mail.ts')
    store.setState(state => ({ gameDay: { ...state.gameDay, date: addCalendarDays(state.gameDay.date, 1) } }))
    assert.equal(store.getState().tryRowenVisit().appeared, true)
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
      seenAffinity: 0,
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
    let values = [0.1, 0.9, 0.5]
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
    assert.equal(store.getState().appraiserRelationships.rowen.affinity, 0)
    fail(false)
    assert.deepEqual(store.getState().completeRowenRequest(itemId), { ok: true })
    assert.deepEqual(store.getState().completeRowenRequest(itemId), { ok: false, reason: 'invalidItem' })
    const { store: restored } = await reload()
    assert.equal(restored.getState().inventory[itemId], 0)
    assert.equal(restored.getState().coins, 150)
    assert.equal(restored.getState().appraiserRelationships.rowen.affinity, 0.1)
    assert.equal(restored.getState().rowen.request, null)
    assert.equal(restored.getState().rowen.visits.wind_canyon, 1)
  })
})

  test('one full heart unlocks occasional gifts without replacing pending requests', async () => {
    await withStore(async ({ store, reload, vite }) => {
      const { getAppraiserHeartCount } = await vite.ssrLoadModule('/src/data/appraiserRelationships.ts')
      const setAffinity = affinity => store.setState(state => ({
        appraiserRelationships: { ...state.appraiserRelationships, rowen: { ...state.appraiserRelationships.rowen, affinity } },
        rowen: { visits: {}, request: null }, rowenVisitDay: null,
      }))
      const roll = values => { Math.random = () => values.shift() ?? 0 }
      assert.equal(getAppraiserHeartCount(33.33), 0)
      setAffinity(33.33)
      roll([0, 0, 0])
      assert.equal(store.getState().tryRowenVisit().appeared, true)
      assert.equal(store.getState().rowen.gift, undefined)
      assert.equal(store.getState().rowen.request.materialId, 'wind')

      setAffinity(33.34)
      roll([0, 0, 0])
      assert.equal(store.getState().tryRowenVisit().appeared, true)
      assert.deepEqual(store.getState().rowen.gift, { kind: 'auctionTicket', amount: 1 })
      assert.deepEqual((await reload()).store.getState().rowen.gift, store.getState().rowen.gift)
      store.setState({ rowenVisitDay: null })
      assert.equal(store.getState().tryRowenVisit().appeared, false)
      assert.deepEqual(store.getState().rowen.gift, { kind: 'auctionTicket', amount: 1 })

      setAffinity(33.34)
      roll([0, 0.25, 0, 0])
      assert.equal(store.getState().tryRowenVisit().appeared, true)
      assert.equal(store.getState().rowen.gift, undefined)
      assert.equal(store.getState().rowen.request.materialId, 'wind')
      store.setState({ rowenVisitDay: null })
      assert.equal(store.getState().tryRowenVisit().appeared, false)
      assert.equal(store.getState().rowen.request.materialId, 'wind')

      setAffinity(33.34)
      Math.random = () => 0
      assert.equal(store.getState().advanceGameDay(store.getState().gameDay.day).ok, true)
      assert.ok(store.getState().dayNews.some(entry => entry.label === '로웬' && entry.value === '선물 도착'))
      assert.equal(store.getState().rowenNoticePending, true)
    })
  })

  test('gift claims persist atomically and cannot be claimed twice', async () => {
    await withStore(async ({ store, reload, fail, saved }) => {
      store.setState(state => ({
        appraiserRelationships: { ...state.appraiserRelationships, rowen: { ...state.appraiserRelationships.rowen, affinity: 34 } },
      }))
      for (const [sequence, expected] of [
        [[0, 0, 0], { kind: 'auctionTicket', amount: 1 }],
        [[0, 0, 0.9, 0.5], { kind: 'material', materialId: 'leaf', amount: 3 }],
      ]) {
        store.setState({ rowen: { visits: {}, request: null }, rowenVisitDay: null })
        Math.random = () => sequence.shift() ?? 0
        assert.equal(store.getState().tryRowenVisit().appeared, true)
        assert.deepEqual(store.getState().rowen.gift, expected)
        const before = saved.get(key)
        const tickets = store.getState().auction.tickets
        const materialCount = store.getState().inventory.leaf ?? 0
        fail(true)
        assert.deepEqual(store.getState().claimRowenGift(), { ok: false, reason: 'storage' })
        assert.equal(saved.get(key), before)
        assert.deepEqual(store.getState().rowen.gift, expected)
        assert.equal(store.getState().auction.tickets, tickets)
        assert.equal(store.getState().inventory.leaf ?? 0, materialCount)
        fail(false)
        assert.deepEqual(store.getState().claimRowenGift(), { ok: true })
        assert.equal(store.getState().rowenNoticePending, false)
        assert.deepEqual(store.getState().claimRowenGift(), { ok: false, reason: 'noGift' })
        const restored = (await reload()).store.getState()
        assert.equal(restored.rowen.gift, undefined)
        assert.equal(restored.auction.tickets, tickets + (expected.kind === 'auctionTicket' ? 1 : 0))
        assert.equal(restored.inventory.leaf ?? 0, materialCount + (expected.kind === 'material' ? 3 : 0))
      }
    })
  })

test('Rowen codex notification appears for new affection and clears when acknowledged', async () => {
  await withStore(async ({ store, reload }) => {
    store.setState(state => ({
      appraiserRelationships: {
        ...state.appraiserRelationships,
        rowen: { ...state.appraiserRelationships.rowen, affinity: 0.1 },
      },
    }))
    const hasUnreadAffinity = state => state.appraiserRelationships.rowen.affinity > state.rowen.seenAffinity
    assert.equal(hasUnreadAffinity(store.getState()), true)
    assert.equal(store.getState().acknowledgeAppraiserPreferences('rowen').ok, true)
    assert.equal(hasUnreadAffinity(store.getState()), false)
    const restored = (await reload()).store.getState()
    assert.equal(restored.rowen.seenAffinity, restored.appraiserRelationships.rowen.affinity)
    assert.equal(hasUnreadAffinity(restored), false)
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

test('Rowen is no longer marked unmet after meeting, including older visit records', async () => {
  await withStore(async ({ store, reload, vite, saved }) => {
    const renderDetail = async server => {
      const { AppraiserDetailScreen } = await server.ssrLoadModule('/src/components/SpiritDetailScreen.tsx')
      return renderToStaticMarkup(React.createElement(AppraiserDetailScreen, { buyer: 'rowen' }))
    }
    assert.match(await renderDetail(vite), /관계 단계: 잘 모름/)
    const legacy = JSON.parse(saved.get(key))
    legacy.rowen = { visits: { wind_canyon: 1 }, request: null }
    saved.set(key, JSON.stringify(legacy))
    const old = await reload()
    assert.match(await renderDetail(old.vite), /관계 단계: 어색함/)
    store.setState({ rowen: { visits: {}, request: null } })
    assert.equal(store.getState().markRowenMet().ok, true)
    const restored = await reload()
    assert.match(await renderDetail(restored.vite), /관계 단계: 어색함/)
    assert.equal(restored.store.getState().rowen.met, true)
    assert.equal(restored.store.getState().appraiserRelationships.rowen.affinity, 0)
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

test('a reset game grants gold and the first request material only once', async () => {
  await withStore(async ({ store }) => {
    store.getState().resetGameData()
    assert.equal(store.getState().coins, 0)
    assert.deepEqual(store.getState().completeTutorial(), { ok: true, reward: 100 })
    assert.equal(store.getState().coins, 100)
    assert.equal(store.getState().inventory.flower, 1)
    assert.deepEqual(store.getState().completeTutorial(), { ok: true, reward: 0 })
    assert.equal(store.getState().coins, 100)
    assert.equal(store.getState().inventory.flower, 1)
  })
})

test('tutorial reward remains claimed after reload and tutorial reset', async () => {
  await withStore(async ({ store, reload }) => {
    store.setState(state => ({ inventory: { ...state.inventory, flower: 3 } }))
    assert.deepEqual(store.getState().completeTutorial(), { ok: true, reward: 100 })
    const restored = (await reload()).store
    assert.equal(restored.getState().coins, 150)
    assert.equal(restored.getState().tutorialCompleted, true)
    assert.equal(restored.getState().tutorialRewardClaimed, true)
    assert.equal(restored.getState().inventory.flower, 4)
    assert.equal(restored.getState().inventory[itemId], 1)
    restored.getState().resetTutorial()
    assert.deepEqual(restored.getState().completeTutorial(), { ok: true, reward: 0 })
    assert.equal(restored.getState().coins, 150)
    assert.equal(restored.getState().inventory.flower, 4)
  })
})

test('tutorial completion does not award gold or material when saving fails', async () => {
  await withStore(async ({ store, fail }) => {
    store.setState(state => ({ inventory: { ...state.inventory, flower: 2 } }))
    fail(true)
    assert.deepEqual(store.getState().completeTutorial(), { ok: false, reason: 'storage' })
    assert.equal(store.getState().coins, 50)
    assert.equal(store.getState().inventory.flower, 2)
    assert.equal(store.getState().tutorialCompleted, false)
    fail(false)
    assert.deepEqual(store.getState().completeTutorial(), { ok: true, reward: 100 })
    assert.equal(store.getState().coins, 150)
    assert.equal(store.getState().inventory.flower, 3)
  })
})

test('legacy completed tutorials do not retroactively grant rewards', async () => {
  await withStore(async ({ saved, reload }) => {
    const data = JSON.parse(saved.get(key))
    data.tutorialCompleted = true
    delete data.tutorialRewardClaimed
    saved.set(key, JSON.stringify(data))
    const { store } = await reload()
    const flowers = store.getState().inventory.flower
    store.getState().resetTutorial()
    assert.deepEqual(store.getState().completeTutorial(), { ok: true, reward: 0 })
    assert.equal(store.getState().coins, 50)
    assert.equal(store.getState().inventory.flower, flowers)
    assert.equal(store.getState().inventory[itemId], 1)
  })
})

test('dialogue formatting preserves existing breaks and joins sentence endings with newlines', async () => {
  await withStore(async ({ vite }) => {
    const { formatDialogue } = await vite.ssrLoadModule('/src/lib/dialogueText.ts')
    assert.equal(formatDialogue('안녕하세요! 반가워요. 잘 지내셨나요? 네.'), '안녕하세요!\n반가워요.\n잘 지내셨나요?\n네.')
    assert.equal(formatDialogue('“좋아요.” 다음이에요.\n\n기존 줄이에요.'), '“좋아요.”\n다음이에요.\n\n기존 줄이에요.')
    assert.equal(formatDialogue('3.14입니다... 정말요?'), '3.14입니다...\n정말요?')
  })
})
