import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const image = 'data:image/png;base64,aGVsbG8='
const stone = (id, overrides = {}) => ({
  id, name: '같은 이름', category: '기타',
  craftedMaterialIds: ['soil', 'star', 'wind'], modifierMaterialId: 'soil',
  liquidSnapshot: image, frame: 'rounded', ...overrides,
})

test('sale bag prioritizes stones and names', async () => {
  const first = 'crafted_soil_star_wind_soil_1'
  const second = 'crafted_soil_star_wind_soil_2'
  const third = 'crafted_soil_star_wind_soil_3'
  const fourth = 'crafted_soil_star_wind_soil_4'
  const saved = new Map([['spiria.game-state.v1', JSON.stringify({
    buyerId: 'serena', inventory: { [first]: 1, [second]: 1, [third]: 1, [fourth]: 1 },
    craftedItems: {
      [first]: stone(first, { rarity: 'epic', mixTenths: 300, targetMixTenths: 300, connectionScore: 2 }),
      [second]: stone(second, { rarity: 'common', mixTenths: 300, targetMixTenths: 300 }),
      [third]: stone(third, { name: '세 번째' }),
      [fourth]: stone(fourth, { name: '네 번째' }),
    },
  })]])
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: SaleScreen } = await vite.ssrLoadModule('/src/components/SaleScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(SaleScreen))
    assert.match(html, /sell_back\.png/)
    assert.match(html, /마법석 감정/)
    assert.match(html, /appraiser_idle\.png/)
    assert.match(html, /광채 각인을 좋아해요\./)
    assert.match(html, />세레나<\/strong>/)
    assert.match(html, /class="sale-rune-icon" data-effect="glow"/)
    assert.doesNotMatch(html, /180코인/)
    assert.doesNotMatch(html, /80코인/)
    assert.match(html, /세 번째/)
    assert.doesNotMatch(html, /네 번째/)
    assert.match(html, /aria-label="이전 마법석" disabled/)
    assert.match(html, /aria-label="다음 마법석"/)
    assert.doesNotMatch(html, /crafted_soil_star_wind/)
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})

test('a single sale stone is centered without pagination', async () => {
  const id = 'crafted_soil_star_wind_soil_1'
  const saved = new Map([['spiria.game-state.v1', JSON.stringify({
    buyerId: 'edwin', inventory: { [id]: 1 }, craftedItems: { [id]: stone(id) },
  })]])
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: SaleScreen } = await vite.ssrLoadModule('/src/components/SaleScreen.tsx')
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    store.getInitialState().tradeItemId = id
    const html = renderToStaticMarkup(React.createElement(SaleScreen))
    assert.match(html, /sale-bag-items is-single/)
    assert.match(html, /<span>제안가<\/span><span class="sale-coin" aria-label="80코인"/)
    assert.match(html, /aria-label="제안 금액" aria-valuetext="80코인"/)
    assert.doesNotMatch(html, /제시가/)
    assert.match(html, />애드윈<\/strong>/)
    assert.match(html, /appraiser2_idle\.png/)
    assert.doesNotMatch(html, /aria-label="이전 마법석"/)
    assert.doesNotMatch(html, /sale-page-number/)
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})

test('test economy calculates appraisals, minimums and deterministic bidding', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getAppraisal, auctionMinimums, resolveAuction, TRADE_SETTINGS } = await vite.ssrLoadModule('/src/data/trade.ts')
    const item = stone('one', { rarity: 'common', connectionScore: 2 })
    assert.equal(getAppraisal(item), 90)
    assert.deepEqual(auctionMinimums(90).map(option => option.amount), [77, 90, 108])
    assert.equal(getAppraisal(stone('old')), 80)
    const originalParticipants = TRADE_SETTINGS.participants.slice(0, 3)
    const noPreference = resolveAuction(item, 90, 90, originalParticipants)
    assert.equal(noPreference.winnerId, null)
    assert.ok(noPreference.price < 90)
    const preferred = stone('two', { rarity: 'epic' })
    const outcome = resolveAuction(preferred, 170, 204, originalParticipants)
    assert.equal(outcome.winnerId, 'epic')
    assert.equal(outcome.price, 204)
    assert.deepEqual(resolveAuction(preferred, 170, 204, originalParticipants), outcome)
    assert.deepEqual(resolveAuction(preferred, 170, 204, []), { winnerId: null, price: 0 })
  } finally {
    await vite.close()
  }
})

test('buyer preferences change the offer but price previews do not roll acceptance', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getBuyerProposal, getBuyerInterest, getBuyerBaseOffer } = await vite.ssrLoadModule('/src/data/trade.ts')
    const preferred = stone('one', { frame: 'rounded', runeBoard: { effects: ['glow'] } })
    const ordinary = stone('two', { frame: 'classic', runeBoard: { effects: ['ward'] } })
    assert.equal(getBuyerInterest(preferred, null), 'interested')
    assert.equal(getBuyerInterest(ordinary, null), 'hesitant')
    assert.equal(getBuyerInterest(preferred, 'engraving'), 'favorable')
    assert.equal(getBuyerInterest(ordinary, 'engraving'), 'hesitant')
    assert.deepEqual(getBuyerProposal(preferred, 'engraving'), {
      matched: true, currentOffer: 100, proposedOffer: 110, interest: 'favorable',
    })

    assert.deepEqual(getBuyerProposal(ordinary, 'frame'), {
      matched: false, currentOffer: 80, proposedOffer: 90, interest: 'hesitant',
    })
    assert.deepEqual(getBuyerProposal(ordinary, null, 20), {
      matched: false, currentOffer: 80, proposedOffer: 100, interest: 'hesitant',
    })
    assert.equal(getBuyerProposal(ordinary, null, 100).proposedOffer, 180)
    const edwinItem = stone('three', { frame: 'classic', connectionScore: 2 })
    assert.equal(getBuyerBaseOffer(edwinItem, 'edwin'), 100)
    assert.deepEqual(getBuyerProposal(edwinItem, 'frame', 10, 'edwin'), {
      matched: true, currentOffer: 120, proposedOffer: 130, interest: 'favorable',
    })
    assert.equal(getBuyerProposal(preferred, 'engraving', 10, 'edwin').matched, false)
  } finally {
    await vite.close()
  }
})

test('sale proposals have a 50 percent chance at every valid price and accepted prices can be sold', async () => {
  const id = 'crafted_soil_star_wind_soil_1'
  const saved = new Map()
  const originalRandom = Math.random
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store, getTodayLocalKey } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { getBuyerProposal } = await vite.ssrLoadModule('/src/data/trade.ts')
    const item = stone(id, { frame: 'classic', runeBoard: { effects: ['glow'] } })
    for (const buyer of ['serena', 'edwin']) {
      for (const feature of [null, buyer === 'serena' ? 'engraving' : 'frame']) {
        for (let increment = -50; increment <= 100; increment += 10) {
          for (const roll of [0, 0.499999, 0.5, 0.999999]) {
            store.setState({
              buyerId: buyer, coins: 0, craftedItems: { [id]: item }, inventory: { [id]: 1 },
              saleRejections: { dayKey: getTodayLocalKey(), itemIds: [], buyerId: buyer },
            })
            let rolls = 0
            Math.random = () => { rolls += 1; return roll }
            const preview = getBuyerProposal(item, feature, increment, buyer)
            assert.equal(rolls, 0)
            const accepted = roll < 0.5
            assert.deepEqual(store.getState().submitSaleProposal(id, feature, increment), { ok: true, accepted })
            assert.equal(rolls, 1)
            if (accepted) {
              assert.deepEqual(store.getState().sellMagicStone(id, preview.proposedOffer), { ok: true, price: preview.proposedOffer })
              assert.equal(store.getState().coins, preview.proposedOffer)
              assert.equal(store.getState().inventory[id], 0)
              assert.equal(JSON.parse(saved.get('spiria.game-state.v1')).coins, preview.proposedOffer)
              assert.equal(store.getState().sellMagicStone(id, preview.proposedOffer).reason, 'notOwned')
            } else {
              assert.equal(store.getState().submitSaleProposal(id, feature, increment).reason, 'locked')
              assert.equal(rolls, 1)
              assert.equal(store.getState().sellMagicStone(id, preview.proposedOffer).reason, 'locked')
              assert.equal(store.getState().inventory[id], 1)
              assert.equal(store.getState().coins, 0)
            }
          }
        }
      }
    }
  } finally {
    Math.random = originalRandom
    await vite.close()
    delete globalThis.localStorage
  }
})

test('Edwin accepts quality-adjusted base and valid negotiated prices only', async () => {
  const first = 'crafted_soil_star_wind_soil_1'
  const second = 'crafted_soil_star_wind_soil_2'
  const third = 'crafted_soil_star_wind_soil_3'
  const saved = new Map([['spiria.game-state.v1', JSON.stringify({
    buyerId: 'edwin', coins: 0, inventory: { [first]: 1, [second]: 1, [third]: 1 },
    craftedItems: {
      [first]: stone(first, { frame: 'rounded', connectionScore: 2 }),
      [second]: stone(second, { frame: 'rounded', connectionScore: 2 }),
      [third]: stone(third, { frame: 'classic', connectionScore: 2 }),
    },
  })]])
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    assert.equal(store.getState().sellMagicStone(first, 210).reason, 'invalidPrice')
    assert.deepEqual(store.getState().sellMagicStone(first, 100), { ok: true, price: 100 })
    assert.deepEqual(store.getState().sellMagicStone(second, 120), { ok: true, price: 120 })
    assert.deepEqual(store.getState().sellMagicStone(third, 120), { ok: true, price: 120 })
    assert.equal(store.getState().coins, 340)
    assert.equal(store.getState().sellMagicStone(third, 120).reason, 'notOwned')
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})

test('rejected offers lock only that stone until the next local day and survive reload', async () => {
  const originalRandom = Math.random
  const first = 'crafted_soil_star_wind_soil_1'
  const second = 'crafted_soil_star_wind_soil_2'
  const saved = new Map([['spiria.game-state.v1', JSON.stringify({
    buyerId: 'serena', coins: 0, inventory: { [first]: 1, [second]: 1 },
    craftedItems: { [first]: stone(first), [second]: stone(second) },
  })]])
  let fail = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw new Error('Storage unavailable'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  let reload
  try {
    const { default: store, getTodayLocalKey } = await vite.ssrLoadModule('/src/lib/store.ts')
    Math.random = () => 0.49
    assert.deepEqual(store.getState().submitSaleProposal(first, null, -50), { ok: true, accepted: true })
    assert.equal(store.getState().submitSaleProposal(first, null, -60).reason, 'invalidPrice')
    assert.equal(store.getState().submitSaleProposal(first, null, 15).reason, 'invalidPrice')
    fail = true
    Math.random = () => 0.5
    assert.equal(store.getState().submitSaleProposal(first, null, 100).reason, 'storage')
    assert.equal(store.getState().saleRejections.itemIds.includes(first), false)
    fail = false
    assert.deepEqual(store.getState().submitSaleProposal(first, null, 100), { ok: true, accepted: false })
    assert.equal(store.getState().submitSaleProposal(first, null, -50).reason, 'locked')
    assert.equal(store.getState().sellMagicStone(first).reason, 'locked')
    Math.random = () => 0.49
    assert.deepEqual(store.getState().submitSaleProposal(second, null, -50), { ok: true, accepted: true })
    assert.deepEqual(store.getState().sellMagicStone(second, 30), { ok: true, price: 30 })
    assert.equal(JSON.parse(saved.get('spiria.game-state.v1')).saleRejections.dayKey, getTodayLocalKey())
    reload = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    const { default: reloaded } = await reload.ssrLoadModule('/src/lib/store.ts')
    assert.equal(reloaded.getState().sellMagicStone(first).reason, 'locked')
    const RealDate = globalThis.Date
    const tomorrow = new RealDate()
    tomorrow.setDate(tomorrow.getDate() + 1)
    globalThis.Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : [tomorrow.getTime()])) }
      static now() { return tomorrow.getTime() }
    }
    try {
      assert.deepEqual(reloaded.getState().submitSaleProposal(first, null, -10), { ok: true, accepted: true })
      assert.deepEqual(reloaded.getState().sellMagicStone(first, 70), { ok: true, price: 70 })
    } finally {
      Math.random = originalRandom
      globalThis.Date = RealDate
    }
  } finally {
    if (reload) await reload.close()
    await vite.close()
    delete globalThis.localStorage
  }
})

test('a successful buyer change clears rejected stones atomically and persists across reload', async () => {
  const originalRandom = Math.random
  const id = 'crafted_soil_star_wind_soil_1'
  const saved = new Map([['spiria.game-state.v1', JSON.stringify({
    buyerId: 'serena', inventory: { [id]: 1, soil: 2, star: 2, wind: 2 },
    craftedItems: { [id]: stone(id) },
  })]])
  let fail = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw new Error('Storage unavailable'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  let reload
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    Math.random = () => 0.5
    assert.deepEqual(store.getState().submitSaleProposal(id, null, 100), { ok: true, accepted: false })
    const board = {
      version: 3, size: 3, leaderId: 'soil', mark: { effect: 'glow', position: [0, 0] },
      placements: [
        { materialId: 'soil', anchor: [0, 0], turns: 0 },
        { materialId: 'star', anchor: [2, 0], turns: 0 },
        { materialId: 'wind', anchor: [2, 1], turns: 0 },
      ], effects: [], paths: [],
    }
    const craft = () => store.getState().craftItemFromMaterials(['soil', 'star', 'wind'], [40, 30, 30], image, 'soil', 300, board, 344)
    fail = true
    assert.equal(craft().reason, 'storage')
    assert.equal(store.getState().buyerId, 'serena')
    assert.equal(store.getState().sellMagicStone(id).reason, 'locked')
    fail = false
    assert.equal(craft().ok, true)
    assert.equal(store.getState().buyerId, 'edwin')
    Math.random = () => 0.49
    assert.deepEqual(store.getState().submitSaleProposal(id, null, -50), { ok: true, accepted: true })
    assert.deepEqual(store.getState().saleRejections.itemIds, [])
    reload = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    const { default: reloaded } = await reload.ssrLoadModule('/src/lib/store.ts')
    assert.equal(reloaded.getState().buyerId, 'edwin')
    assert.deepEqual(reloaded.getState().saleRejections.itemIds, [])
    assert.equal(craft().ok, true)
    assert.equal(store.getState().buyerId, 'serena')
    assert.deepEqual(store.getState().saleRejections.itemIds, [])
  } finally {
    Math.random = originalRandom
    if (reload) await reload.close()
    await vite.close()
    delete globalThis.localStorage
  }
})

test('legacy rejection records without a buyer do not retain an ambiguous lock', async () => {
  const id = 'crafted_soil_star_wind_soil_1'
  const saved = new Map([['spiria.game-state.v1', JSON.stringify({
    buyerId: 'edwin', inventory: { [id]: 1 }, craftedItems: { [id]: stone(id) },
    saleRejections: { dayKey: '2026-12-22', itemIds: [id] },
  })]])
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    assert.deepEqual(store.getState().saleRejections.itemIds, [])
    assert.equal(store.getState().inventory[id], 1)
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})

test('a buyer whose initial save failed is persisted on market retry', async () => {
  const saved = new Map([['spiria.game-state.v1', JSON.stringify({
    auction: { tickets: 2, experienceGranted: true, visitedMarketIds: ['starlight'], active: null },
  })]])
  let fail = true
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw new Error('Storage unavailable'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const buyer = store.getState().buyerId
    assert.equal(store.getState().buyerPersisted, false)
    assert.equal(store.getState().visitMarket().ok, false)
    fail = false
    assert.equal(store.getState().visitMarket().ok, true)
    assert.equal(JSON.parse(saved.get('spiria.game-state.v1')).buyerId, buyer)
    assert.equal(store.getState().buyerPersisted, true)
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})

test('Mira prefers existing hexagonal frames, including in an ongoing saved auction', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { TRADE_SETTINGS, participantMatches, upgradeAuctionState } = await vite.ssrLoadModule('/src/data/trade.ts')
    const mira = TRADE_SETTINGS.participants.find(participant => participant.id === 'heart')
    assert.equal(participantMatches(stone('one', { frame: 'classic' }), mira), true)
    assert.equal(participantMatches(stone('one', { frame: undefined }), mira), true)
    assert.equal(participantMatches(stone('one', { frame: 'rounded' }), mira), false)
    const auction = { tickets: 1, experienceGranted: true, visitedMarketIds: [], active: {
      version: 2, participants: [{ ...mira, value: 'heart', preference: '하트 틀 수집', line: '하트 틀' }],
      bids: [{ participantId: 'heart', amount: 70 }], result: { winnerId: null, price: 0 }, status: 'pending',
    } }
    const upgraded = upgradeAuctionState(auction)
    assert.equal(upgraded.active.participants[0].value, 'classic')
    assert.match(upgraded.active.participants[0].preference, /육각형/)
    assert.match(upgraded.active.participants[0].line, /육각형/)
    assert.deepEqual(upgraded.active.bids, auction.active.bids)
    assert.equal(upgraded.tickets, 1)
  } finally { await vite.close() }
})

test('auction reserves the individual stone, survives reload and settles once atomically', async () => {
  const saved = new Map()
  let fail = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw new Error('Storage unavailable'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  const first = 'crafted_soil_star_wind_soil_1'
  const second = 'crafted_soil_star_wind_soil_2'
  const initial = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  let recorded
  try {
    const { default: store } = await initial.ssrLoadModule('/src/lib/store.ts')
    store.setState({ coins: 50, inventory: { soil: 3, [first]: 1, [second]: 1 }, craftedItems: {
      [first]: stone(first, { rarity: 'epic', connectionScore: 2 }),
      [second]: stone(second, { frame: 'classic' }),
    } })
    assert.equal(store.getState().startAuction(first, 180).reason, 'noTicket')
    fail = true
    assert.equal(store.getState().visitMarket().reason, 'storage')
    assert.equal(store.getState().auction.tickets, 0)
    fail = false
    assert.equal(store.getState().visitMarket().ok, true)
    assert.equal(store.getState().auction.tickets, 2)
    store.getState().visitMarket()
    assert.equal(store.getState().auction.tickets, 2)
    assert.equal(store.getState().startAuction(first, 1).reason, 'invalidMinimum')
    fail = true
    assert.equal(store.getState().startAuction(first, 180).reason, 'storage')
    assert.equal(store.getState().auction.tickets, 2)
    fail = false
    assert.equal(store.getState().startAuction(first, 180).ok, true)
    assert.equal(store.getState().settleAuction().reason, 'invalidPhase')
    fail = true
    assert.equal(store.getState().advanceAuction().reason, 'storage')
    assert.equal(store.getState().auction.active.bids.length, 0)
    fail = false
    while ((store.getState().auction.active.bids.at(-1)?.amount ?? 0) < 180) {
      assert.equal(store.getState().advanceAuction().ok, true)
    }
    recorded = store.getState().auction.active
    assert.equal(store.getState().auction.tickets, 1)
    assert.equal(store.getState().sellMagicStone(first).reason, 'locked')
    assert.equal(store.getState().inventory[first], 1)
    assert.equal(store.getState().inventory[second], 1)
    store.getState().openTrade('auction', 'bag', second)
    assert.equal(store.getState().tradeItemId, second)
    store.getState().returnFromTrade()
    assert.equal(store.getState().bagSelectedItemId, second)
    store.getState().openTrade('sale', 'main')
    assert.equal(store.getState().tradeItemId, null)
    store.getState().returnFromTrade()
    assert.equal(store.getState().screen, 'main')
  } finally { await initial.close() }

  const reload = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await reload.ssrLoadModule('/src/lib/store.ts')
    assert.deepEqual(store.getState().auction.active, recorded)
    assert.equal(store.getState().inventory.soil, 3)
    assert.equal(store.getState().craftedItems[second].frame, 'classic')
    fail = true
    assert.equal(store.getState().settleAuction().reason, 'storage')
    assert.equal(store.getState().coins, 50)
    assert.equal(store.getState().inventory[first], 1)
    fail = false
    assert.equal(store.getState().settleAuction().ok, true)
    const total = 50 + recorded.bids.at(-1).amount
    assert.equal(store.getState().coins, total)
    assert.equal(store.getState().inventory[first], 0)
    assert.equal(store.getState().inventory[second], 1)
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().coins, total)
    assert.equal(store.getState().dismissAuction().ok, true)
  } finally {
    await reload.close()
    delete globalThis.localStorage
  }
})

test('legacy saves keep stones and unsold auctions retain the stone while consuming a ticket', async () => {
  const id = 'crafted_soil_star_wind_soil_1'
  const legacy = stone(id, { frame: 'circle' })
  const saved = new Map([['spiria.game-state.v1', JSON.stringify({
    level: 8, expInLevel: 12, coins: 321, mana: 5, manaUpdatedAt: null,
    inventory: { soil: 4, [id]: 1 }, craftedItems: { [id]: legacy },
    scheduleMarket: { phase: 'selling' }, preparedScheduleTradeIds: [id],
  })]])
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { getAppraisal } = await vite.ssrLoadModule('/src/data/trade.ts')
    assert.equal(store.getState().coins, 321)
    assert.equal(store.getState().inventory.soil, 4)
    assert.equal(store.getState().craftedItems[id].liquidSnapshot, image)
    assert.equal(store.getState().craftedItems[id].frame, 'circle')
    assert.equal(getAppraisal(store.getState().craftedItems[id]), 80)
    store.getState().visitMarket()
    assert.equal(store.getState().startAuction(id, 96).ok, true)
    assert.equal(store.getState().advanceAuction().ok, true)
    assert.ok(store.getState().auction.active.bids.at(-1).amount < 96)
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().coins, 321)
    assert.equal(store.getState().inventory[id], 1)
    assert.equal(store.getState().auction.tickets, 1)
    store.getState().dismissAuction()
    assert.equal(store.getState().startAuction(id, 96).ok, true)
    store.getState().advanceAuction()
    store.getState().settleAuction()
    store.getState().dismissAuction()
    assert.equal(store.getState().auction.tickets, 0)
    assert.equal(store.getState().startAuction(id, 80).reason, 'noTicket')
    store.getState().visitMarket()
    assert.equal(store.getState().auction.tickets, 0)
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})

test('extra bids settle at the exact minimum or preserve the stone when nobody responds', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const id = 'crafted_soil_star_wind_soil_1'
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    store.setState({ coins: 20, inventory: { [id]: 1 }, craftedItems: { [id]: stone(id) } })
    store.getState().visitMarket()
    store.getState().startAuction(id, 80)
    const auction = store.getState().auction
    store.setState({ auction: { ...auction, active: { ...auction.active, phase: 'waiting',
      participants: [{ id: 'test', name: '입찰자', preference: '', kind: 'frame', value: 'rounded', baseMultiplier: 2, bonusMultiplier: 0 }] } } })
    assert.equal(store.getState().callAuctionBid().ok, true)
    assert.equal(store.getState().auction.active.extraBidOutcome, 'accepted')
    assert.equal(store.getState().auction.active.bids.at(-1).amount, 80)
    assert.equal(store.getState().callAuctionBid().reason, 'invalidPhase')
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().coins, 100)
    assert.equal(store.getState().inventory[id], 0)
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().coins, 100)
    store.getState().dismissAuction()
    store.setState({ inventory: { [id]: 1 } })
    store.getState().startAuction(id, 80)
    const next = store.getState().auction
    store.setState({ auction: { ...next, active: { ...next.active, phase: 'waiting', participants: [] } } })
    assert.equal(store.getState().callAuctionBid().ok, true)
    assert.equal(store.getState().auction.active.extraBidOutcome, 'none')
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().inventory[id], 1)
    assert.equal(store.getState().coins, 100)
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})

test('pending legacy auction retains its predetermined result after reload', async () => {
  const id = 'crafted_soil_star_wind_soil_1'
  const saved = new Map([['spiria.game-state.v1', JSON.stringify({
    coins: 30, inventory: { [id]: 1 }, craftedItems: { [id]: stone(id) },
    auction: { tickets: 1, experienceGranted: true, visitedMarketIds: ['starlight'], active: {
      itemId: id, minimum: 80, appraisal: 80,
      participants: [{ id: 'epic', name: '기존 참가자', preference: '에픽', kind: 'rarity', value: 'epic', baseMultiplier: .9, bonusMultiplier: .4 }],
      result: { winnerId: 'epic', price: 83 }, status: 'pending', ticketUsed: true,
    } },
  })]])
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { upgradeAuctionState } = await vite.ssrLoadModule('/src/data/trade.ts')
    assert.equal(store.getState().auction.active.version, 2)
    assert.equal(store.getState().auction.active.phase, 'waiting')
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().coins, 113)
    assert.equal(store.getState().inventory[id], 0)
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().coins, 113)
    const legacy = JSON.parse(saved.get('spiria.game-state.v1')).auction
    store.setState({
      inventory: { [id]: 1 },
      auction: upgradeAuctionState({ ...legacy, active: { ...legacy.active, version: undefined,
        status: 'pending', result: { winnerId: null, price: 79 } } }),
    })
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().auction.active.result.price, 79)
    assert.equal(store.getState().inventory[id], 1)
    assert.equal(store.getState().coins, 113)
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})
