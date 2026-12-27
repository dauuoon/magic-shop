import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const key = 'spiria.game-state.v1'
const image = 'data:image/png;base64,aGVsbG8='
const id = index => `crafted_soil_star_wind_soil_${index}`
const stone = (itemId, overrides = {}) => ({
  id: itemId, name: '같은 이름', category: '기타', craftedMaterialIds: ['soil', 'star', 'wind'],
  modifierMaterialId: 'soil', liquidSnapshot: image, frame: 'rounded', ...overrides,
})
const auctionState = tickets => ({ tickets, experienceGranted: true, visitedMarketIds: ['starlight'], active: null })
const completed = (price = 80) => ({
  status: 'completed', buyerId: 'edwin', basePrice: price, finalPrice: price,
  bonusFeature: null, bonusAmount: 0, outcome: 'different',
})
const board = {
  version: 3, size: 3, leaderId: 'soil', mark: { effect: 'glow', position: [0, 0] },
  placements: [
    { materialId: 'soil', anchor: [0, 0], turns: 0 }, { materialId: 'star', anchor: [2, 0], turns: 0 },
    { materialId: 'wind', anchor: [2, 1], turns: 0 },
  ], effects: [], paths: [],
}

async function withStore(seed, run, legacyExchange) {
  const saved = new Map([[key, JSON.stringify({ buyerId: 'edwin', auction: auctionState(0), appraiserRelationshipsVersion: 2, ...seed })]])
  if (legacyExchange) saved.set('spiria.exchange.v1', JSON.stringify(legacyExchange))
  let fail = false
  const servers = []
  globalThis.localStorage = {
    getItem: name => saved.get(name) ?? null,
    setItem: (name, value) => { if (fail) throw new Error('Storage unavailable'); saved.set(name, String(value)) },
    removeItem: name => saved.delete(name),
  }
  const load = async () => {
    const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    servers.push(vite)
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    return { store, vite }
  }
  try {
    await run({ ...await load(), reload: load, saved, fail: value => { fail = value } })
  } finally {
    for (const server of servers) await server.close()
    delete globalThis.localStorage
  }
}

test('ticket reward displays its quantity without the former sentence', async () => {
  await withStore({}, async ({ vite }) => {
    const { default: Popup } = await vite.ssrLoadModule('/src/components/TicketRewardPopup.tsx')
    const html = renderToStaticMarkup(React.createElement(Popup, { count: 2, onClose() {} }))
    assert.match(html, /×2/)
    assert.match(html, /경매권 2개/)
    assert.match(html, /aria-describedby="ticket-reward-description"/)
    assert.doesNotMatch(html, /획득하였습니다/)
  })
})

test('auction notification acknowledgement persists available stones, handles failures, and detects newly owned stones', async () => {
  await withStore({
    inventory: { [id(1)]: 1, [id(2)]: 0, [id(3)]: 1 },
    craftedItems: { [id(1)]: stone(id(1)), [id(2)]: stone(id(2)), [id(3)]: stone(id(3), { liquidSnapshot: undefined }) },
  }, async ({ store, vite, reload, fail, saved }) => {
    const { getOwnedTradeStones } = await vite.ssrLoadModule('/src/data/trade.ts')
    const unseen = () => getOwnedTradeStones(store.getState().craftedItems, store.getState().inventory)
      .filter(([itemId]) => !store.getState().seenAuctionItemIds.includes(itemId)).map(([itemId]) => itemId)
    assert.deepEqual(unseen(), [id(1)])
    const before = saved.get(key)
    fail(true)
    assert.deepEqual(store.getState().acknowledgeAuctionNotifications(), { ok: false, reason: 'storage' })
    assert.deepEqual(store.getState().seenAuctionItemIds, [])
    assert.equal(saved.get(key), before)
    fail(false)
    assert.deepEqual(store.getState().acknowledgeAuctionNotifications(), { ok: true })
    assert.deepEqual(unseen(), [])
    const restored = (await reload()).store
    assert.deepEqual(restored.getState().seenAuctionItemIds, [id(1)])
    assert.equal(restored.getState().inventory[id(1)], 1)
    store.setState(state => ({ inventory: { ...state.inventory, [id(2)]: 1 } }))
    assert.deepEqual(unseen(), [id(2)])
    assert.deepEqual(store.getState().acknowledgeAuctionNotifications(), { ok: true })
    assert.deepEqual(unseen(), [])
    store.getState().resetGameData()
    assert.deepEqual(store.getState().seenAuctionItemIds, [])
    assert.deepEqual((await reload()).store.getState().seenAuctionItemIds, [])
  })
})

test('appraisal shows rarity prefixes, the base price and no direct sale or haggling', async () => {
  await withStore({
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1), {
      rarity: 'legendary', mixTenths: 300, targetMixTenths: 300, connectionScore: 1, frame: 'classic',
    }) },
  }, async ({ store, vite }) => {
    store.getInitialState().tradeItemId = id(1)
    const { default: Screen } = await vite.ssrLoadModule('/src/components/SaleScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(Screen))
    assert.match(html, /\[전설\] 같은 이름/)
    assert.match(html, /기본가 255코인/)
    assert.match(html, /호감도 0 \/ 3/)
    assert.match(html, /호감도 0 \/ 3, 0%/)
    assert.doesNotMatch(html, /기본 감정가/)
    assert.match(html, /돋보기로 감정 시작/)
    assert.match(html, /미감정/)
    assert.doesNotMatch(html, /현재 매입가|에 판매|가격 흥정|수락 확률|type="range"|sale-hotspot-/)
    assert.doesNotMatch(html, /sale-page-arrow|sale-page-number/)
  })
})

test('switching appraisers preserves appraisal ownership and survives reload or storage failure', async () => {
  await withStore({
    inventory: { [id(1)]: 1, [id(2)]: 1, [id(3)]: 1 },
    craftedItems: { [id(1)]: stone(id(1)), [id(2)]: stone(id(2)), [id(3)]: stone(id(3)) },
    stoneAppraisals: {
      [id(1)]: { status: 'pending', buyerId: 'edwin', durationMs: 10000, deadline: null },
      [id(3)]: completed(),
    },
  }, async ({ store, reload, fail }) => {
    store.getState().setTradeItemId(id(1))
    assert.deepEqual(store.getState().selectAppraiser('serena'), { ok: false, reason: 'locked' })
    assert.equal(store.getState().buyerId, 'edwin')
    assert.equal(store.getState().tradeItemId, id(1))

    store.getState().setTradeItemId(id(2))
    fail(true)
    assert.deepEqual(store.getState().selectAppraiser('serena'), { ok: false, reason: 'storage' })
    assert.equal(store.getState().buyerId, 'edwin')
    assert.equal(store.getState().tradeItemId, id(2))
    fail(false)
    assert.deepEqual(store.getState().selectAppraiser('serena'), { ok: true })
    assert.equal(store.getState().tradeItemId, id(2))
    assert.equal((await reload()).store.getState().buyerId, 'serena')
    assert.deepEqual(store.getState().startStoneAppraisal(id(2)), { ok: true })
    assert.equal(store.getState().stoneAppraisals[id(2)].buyerId, 'serena')
    assert.deepEqual(store.getState().selectAppraiser('edwin'), { ok: false, reason: 'locked' })

    store.getState().setTradeItemId(id(3))
    assert.deepEqual(store.getState().selectAppraiser('edwin'), { ok: true })
    assert.equal(store.getState().tradeItemId, null)
    assert.equal(store.getState().stoneAppraisals[id(3)].buyerId, 'edwin')
    assert.equal(store.getState().stoneAppraisals[id(1)].buyerId, 'edwin')
    assert.equal((await reload()).store.getState().buyerId, 'edwin')
    store.setState(state => ({ tradeItemId: id(1), inventory: { ...state.inventory, [id(1)]: 0 } }))
    assert.deepEqual(store.getState().selectAppraiser('serena'), { ok: true })
    assert.equal(store.getState().buyerId, 'serena')
  })
})

test('the lens reveals only the feature under it and never invents an engraving', async () => {
  await withStore({}, async ({ vite }) => {
    const { getInspectedFeature } = await vite.ssrLoadModule('/src/components/SaleScreen.tsx')
    assert.equal(getInspectedFeature(.5, .5, true), 'engraving')
    assert.equal(getInspectedFeature(.5, .5, false), null)
    for (const [x, y] of [[.05, .5], [.95, .5], [.5, .05], [.5, .95]]) {
      assert.equal(getInspectedFeature(x, y, true), 'frame')
      assert.equal(getInspectedFeature(x, y, false), 'frame')
    }
    assert.equal(getInspectedFeature(1.15, 1.15, true), null)
    assert.equal(getInspectedFeature(-.15, .5, true), null)
    for (const ornament of [{ x: .5, y: .08 }, { x: .9, y: .45 }, { x: .81, y: .83 }, { x: .9, y: .6 }]) {
      assert.equal(getInspectedFeature(ornament.x, ornament.y, true, ornament), 'ornament')
      assert.equal(getInspectedFeature(ornament.x, ornament.y, false, ornament), 'ornament')
      assert.equal(getInspectedFeature(.5, .5, true, ornament), 'engraving')
      assert.notEqual(getInspectedFeature(ornament.x + .17, ornament.y, true, ornament), 'ornament')
    }
  })
})

test('only attached ornaments can be appraised and nonpreferred ornaments do not receive a bonus', async () => {
  const decorated = {
    ...board, version: 6, size: 4, leaderShape: 'corner',
    openCells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
    ornamentMark: { kind: 'shell', position: [1, 1] }, ornament: 'shell',
  }
  await withStore({
    inventory: { [id(1)]: 1, [id(2)]: 1 },
    craftedItems: { [id(1)]: stone(id(1), { runeBoard: decorated }), [id(2)]: stone(id(2), { runeBoard: board }) },
  }, async ({ store, reload, saved }) => {
    for (const itemId of [id(1), id(2)]) {
      assert.equal(store.getState().startStoneAppraisal(itemId).ok, true)
      assert.equal(store.getState().startStoneAppraisalClock(itemId).ok, true)
    }
    assert.deepEqual(store.getState().completeStoneAppraisal(id(2), 'ornament'), { ok: false, reason: 'invalidFeature' })
    assert.equal(store.getState().stoneAppraisals[id(2)].status, 'pending')
    assert.equal(store.getState().completeStoneAppraisal(id(1), 'ornament').ok, true)
    const result = store.getState().stoneAppraisals[id(1)]
    assert.equal(result.outcome, 'different')
    assert.equal(result.finalPrice, result.basePrice)
    assert.equal(result.bonusFeature, null)
    assert.equal(result.bonusAmount, 0)
    assert.deepEqual(JSON.parse(saved.get(key)).stoneAppraisals[id(1)], result)
    const { store: restored } = await reload()
    assert.deepEqual(restored.getState().stoneAppraisals[id(1)], result)
    assert.equal(restored.getState().craftedItems[id(1)].runeBoard.ornament, 'shell')
  })
})

test('individual material appeals validate the selected material and persist only its discovery and bonus', async () => {
  await withStore({
    inventory: { [id(1)]: 1, [id(2)]: 1, [id(3)]: 1 },
    craftedItems: { [id(1)]: stone(id(1), { craftedMaterialIds: ['soil', 'ether', 'star'] }),
      [id(2)]: stone(id(2)), [id(3)]: stone(id(3)) },
  }, async ({ store, reload, fail, saved, vite }) => {
    for (const itemId of [id(1), id(2), id(3)]) {
      assert.equal(store.getState().startStoneAppraisal(itemId).ok, true)
      assert.equal(store.getState().startStoneAppraisalClock(itemId).ok, true)
    }
    const soil = { feature: 'material', materialId: 'soil' }
    assert.equal(store.getState().completeStoneAppraisal(id(1), { feature: 'material', materialId: 'water' }).reason, 'invalidFeature')
    const before = saved.get(key)
    fail(true)
    assert.equal(store.getState().completeStoneAppraisal(id(1), soil).reason, 'storage')
    assert.equal(saved.get(key), before)
    assert.equal(store.getState().stoneAppraisals[id(1)].status, 'pending')
    assert.deepEqual(store.getState().appraiserRelationships.edwin.discoveredPreferenceIds, [])
    fail(false)
    const result = store.getState().completeStoneAppraisal(id(1), soil)
    assert.deepEqual(result.discoveries.map(entry => entry.preferenceId), ['material:soil'])
    const appraisal = store.getState().stoneAppraisals[id(1)]
    assert.equal(appraisal.bonusFeature, 'material')
    assert.equal(appraisal.bonusMaterialId, 'soil')
    assert.equal(appraisal.bonusAmount, 15)
    assert.equal(appraisal.finalPrice, appraisal.basePrice + 15)
    assert.equal(store.getState().appraiserRelationships.edwin.affinity, 5)
    assert.equal(store.getState().completeStoneAppraisal(id(2), { feature: 'material', materialId: 'star' }).ok, true)
    assert.equal(store.getState().stoneAppraisals[id(2)].outcome, 'different')
    assert.deepEqual(store.getState().appraiserRelationships.edwin.discoveredPreferenceIds, ['material:soil'])
    const now = Date.now
    try {
      Date.now = () => now() + 9000
      assert.equal(store.getState().completeStoneAppraisal(id(3), soil).ok, true)
      assert.equal(store.getState().stoneAppraisals[id(3)].outcome, 'timeout')
      assert.deepEqual(store.getState().appraiserRelationships.edwin.discoveredPreferenceIds, ['material:soil'])
    } finally { Date.now = now }
    const restored = (await reload()).store
    assert.deepEqual(restored.getState().stoneAppraisals[id(1)], appraisal)
    const { getAppraisalBonusLabel } = await vite.ssrLoadModule('/src/data/trade.ts')
    assert.equal(getAppraisalBonusLabel(restored.getState().craftedItems[id(1)], appraisal), '흙 재료 감정 보너스')
    const malformed = JSON.parse(saved.get(key))
    malformed.stoneAppraisals[id(1)].bonusMaterialId = 'water'
    saved.set(key, JSON.stringify(malformed))
    assert.equal((await reload()).store.getState().stoneAppraisals[id(1)], undefined)
  })
})

test('all spoken feature mentions get their icon and bold text, including clues and rejection lines', async () => {
  await withStore({}, async ({ vite }) => {
    const { AppraiserSpeech } = await vite.ssrLoadModule('/src/components/SaleScreen.tsx')
    for (const [speech, expected] of [
      ['광채 각인을 좋아해요.', ['광채 각인']],
      ['이 돌의 광채 각인을 가까이서 보고 싶어요. 돋보기로 가운데를 보여주시겠어요?', ['광채 각인']],
      ['제가 찾던 육각 틀이 아니군요. 기본가로 마칠게요.', ['육각 틀']],
      ['이 돌은 육각형 틀이고 광채 각인도 있네요. 육각 틀을 다시 볼까요?', ['육각형 틀', '광채 각인', '육각 틀']],
    ]) {
      const html = renderToStaticMarkup(React.createElement(AppraiserSpeech, { speech }))
      const emphasized = [...html.matchAll(/<strong class="sale-speech-preference">([\s\S]*?)<\/strong>/g)]
      assert.deepEqual(emphasized.map(match => match[1].replace(/<[^>]*>/g, '')), expected)
      assert.equal((html.match(/class="sale-speech-icon sale-speech-character"/g) ?? []).length, expected.length)
      if (expected.includes('광채 각인')) assert.match(html, /data-effect="glow"/)
      if (expected.some(text => text.startsWith('육각'))) assert.match(html, /class="sale-frame-icon"/)
      if (speech.includes('. ')) assert.match(html, /<br\/>/)
      assert.equal(html.replace(/<[^>]*>/g, ''), speech.replace(/([.!?])\s+/g, '$1'))
    }
  })
})

test('appraisal and auction share the same base-price card and plain parenthesized bonus', async () => {
  const record = {
    status: 'completed', buyerId: 'edwin', basePrice: 245, finalPrice: 260,
    bonusFeature: 'frame', bonusAmount: 15, outcome: 'matched',
  }
  await withStore({
    inventory: { [id(1)]: 1 },
    craftedItems: { [id(1)]: stone(id(1), { frame: 'classic', rarity: 'legendary', connectionScore: 1 }) },
    stoneAppraisals: { [id(1)]: record },
  }, async ({ store, vite }) => {
    const initial = store.getInitialState()
    initial.tradeItemId = id(1)
    const { default: Card } = await vite.ssrLoadModule('/src/components/StoneAppraisalCard.tsx')
    const props = { item: initial.craftedItems[id(1)], appraisal: initial.stoneAppraisals[id(1)] }
    const card = renderToStaticMarkup(React.createElement(Card, props))
    assert.match(card, /기본가 245코인/)
    assert.match(card, /class="sale-price-breakdown">.*class="sale-base-price".*class="sale-price-bonus"/)
    assert.match(card, /class="sale-price-bonus">\(보너스 \+15\)<\/span>/)
    assert.doesNotMatch(card, /sale-bonus-icon|sale-frame-icon|sale-rune-icon/)
    assert.match(card, /class="sale-offer-price"><span class="sale-coin"[\s\S]*class="sale-offer-label">감정가<\/span>/)
    assert.doesNotMatch(card.match(/class="sale-stone-heading">([\s\S]*?)<\/div>/)[1], /sale-frame-icon|sale-rune-icon/)
    assert.doesNotMatch(card.replace(/<[^>]*>/g, ''), /육각형 틀|기본 감정가/)
    for (const file of ['SaleScreen', 'AuctionScreen']) {
      const { default: Screen } = await vite.ssrLoadModule(`/src/components/${file}.tsx`)
      assert.ok(renderToStaticMarkup(React.createElement(Screen)).includes(card))
    }
    const { default: Sale } = await vite.ssrLoadModule('/src/components/SaleScreen.tsx')
    assert.match(renderToStaticMarkup(React.createElement(Sale)), /class="trade-auction-button"><span>경매장으로<\/span>/)
    const unrevealed = renderToStaticMarkup(React.createElement(Card, { ...props, revealed: false }))
    assert.doesNotMatch(unrevealed, /보너스|\+15코인|260코인|확정 감정가/)
    assert.match(unrevealed, /기본가 245코인/)
    const engraved = { ...props.item, runeBoard: { ...board, effects: ['glow'] } }
    const noBonus = renderToStaticMarkup(React.createElement(Card, { item: engraved, appraisal: completed(245) }))
    assert.doesNotMatch(noBonus, /보너스|sale-rune-icon|sale-frame-icon|확정 감정가/)
    assert.match(noBonus, /기본가 245코인/)
    const compact = renderToStaticMarkup(React.createElement(Card, { ...props, compact: true }))
    assert.match(compact, /같은 이름/)
    assert.match(compact, /aria-label="260코인"/)
    assert.doesNotMatch(compact, /기본가|보너스|감정가|sale-price-breakdown|sale-offer-label/)
  })
})

test('exploration tickets use a 10 percent chance', async () => {
  await withStore({}, async ({ vite }) => {
    const { rollExplorationAuctionTickets } = await vite.ssrLoadModule('/src/data/drops.ts')
    assert.equal(rollExplorationAuctionTickets(0), 1)
    assert.equal(rollExplorationAuctionTickets(.099999), 1)
    assert.equal(rollExplorationAuctionTickets(.1), 0)
    assert.equal(rollExplorationAuctionTickets(.999999), 0)
    const rewards = Array.from({ length: 2000 }, (_, index) => rollExplorationAuctionTickets((index + .5) / 2000))
    assert.equal(rewards.reduce((sum, count) => sum + count, 0), 200)
  })
})

test('auction dialogue reflects actual matching features and each bidder voice', async () => {
  await withStore({}, async ({ vite }) => {
    const { getAuctionBidderSpeech } = await vite.ssrLoadModule('/src/data/trade.ts')
    const matched = stone(id(1), {
      craftedMaterialIds: ['flower', 'star', 'wind'], frame: 'classic',
      runeBoard: { ...board, effects: ['glow'], ornament: 'butterfly' }, glowType: 'starlight',
    })
    const expected = ['꽃 재료', '별 재료', '육각형 틀', '광채 각인', '나비 장식', '오로라 가루']
    expected.forEach((detail, index) => assert.ok(getAuctionBidderSpeech(matched, 'heart', index).includes(detail)))
    assert.notEqual(getAuctionBidderSpeech(matched, 'heart', 0), getAuctionBidderSpeech(matched, 'heart', 6))
    assert.notEqual(getAuctionBidderSpeech(matched, 'heart', 0), getAuctionBidderSpeech(matched, 'magic', 0))
    const unmatched = stone(id(2), { craftedMaterialIds: ['flower', 'leaf', 'water'], frame: 'rounded' })
    assert.match(getAuctionBidderSpeech(unmatched, 'epic', 0), /사각형 틀/)
    assert.match(getAuctionBidderSpeech(unmatched, 'epic', 1), /꽃 재료/)
    assert.doesNotMatch(getAuctionBidderSpeech(unmatched, 'epic', 0), /육각형|보호|보석/)
  })
})

test('barter proposals match selected value and exclude offered materials', async () => {
  await withStore({}, async ({ vite }) => {
    const { BARTER_OFFERS, getBarterProposal, getBarterProposals } = await vite.ssrLoadModule('/src/data/barter.ts')
    const ticket = BARTER_OFFERS.find(offer => offer.kind === 'auctionTicket')
    assert.deepEqual(getBarterProposals(10, { soil: 1 }), [])
    for (let total = 10; total <= 250; total++) {
      for (const offer of getBarterProposals(total, { soil: 1 })) {
        const bundleException = offer.kind === 'auctionTicket' && total >= 240 && total <= 270
        assert.ok(bundleException || (total - offer.value >= 5 && total - offer.value <= 10))
        assert.notEqual(offer.itemId, 'soil')
        assert.notEqual(offer.kind, 'refreshTicket')
      }
    }
    for (const total of [84, 85, 86, 87, 88, 89, 90, 91]) {
      assert.equal(getBarterProposals(total, { soil: 1 }).some(offer => offer.kind === 'auctionTicket'), total >= 85 && total <= 90)
    }
    for (const seed of BARTER_OFFERS) {
      assert.equal(getBarterProposal(seed, 85, { soil: 7, star: 1 }).kind, 'auctionTicket')
      assert.equal(getBarterProposal(seed, 90, { soil: 9 }).kind, 'auctionTicket')
    }
    assert.deepEqual(getBarterProposal(ticket, 90, { soil: 8, flower: 1 }),
      getBarterProposal(ticket, 90, { flower: 1, soil: 8 }))
  })
})

test('chapter crafting barter choices validate current payment and persist atomically', async () => {
  for (const itemId of ['star', 'wind']) {
    await withStore({ inventory: { soil: 50 } }, async ({ store, vite, fail, reload, saved }) => {
      const { BARTER_OFFERS, getBarterChoiceProposals, getBarterProposal } = await vite.ssrLoadModule('/src/data/barter.ts')
      const offer = BARTER_OFFERS[0]
      const day = store.getState().gameDay.date
      const example = Array.from({ length: 50 }, (_, index) => {
        const selection = { soil: index + 1 }
        const total = selection.soil * 10
        const random = getBarterProposal(offer, total, selection)
        const choice = getBarterChoiceProposals(total, selection).find(proposal => proposal.itemId === itemId && proposal.id !== random?.id)
        return { selection, choice }
      }).find(entry => entry.choice)
      assert.ok(example, `expected a non-random ${itemId} choice`)
      const { selection, choice } = example
      const chapterOne = { ...store.getState().chapterOne, phase: 'craft' }
      store.setState({ chapterOne, barter: { day, offer, completed: false, refreshTickets: 0 } })
      const before = saved.get(key)

      store.setState({ chapterOne: { ...chapterOne, phase: 'delivery' } })
      assert.equal(store.getState().completeBarter(choice.id, selection, day).reason, 'changed')
      store.setState({ chapterOne })
      assert.equal(store.getState().completeBarter(choice.id, selection, '2000-01-01').reason, 'changed')
      assert.equal(store.getState().completeBarter(choice.id, { soil: 51 }, day).reason, 'invalid')
      fail(true)
      assert.equal(store.getState().completeBarter(choice.id, selection, day).reason, 'storage')
      assert.equal(saved.get(key), before)
      assert.equal(store.getState().inventory.soil, 50)
      assert.equal(store.getState().barter.completed, false)

      fail(false)
      const previousReward = store.getState().inventory[itemId] ?? 0
      assert.equal(store.getState().completeBarter(choice.id, selection, day).ok, true)
      assert.equal(store.getState().completeBarter(choice.id, selection, day).reason, 'completed')
      const restored = (await reload()).store.getState()
      assert.equal(restored.inventory.soil, 50 - selection.soil)
      assert.equal(restored.inventory[itemId], previousReward + choice.amount)
      assert.equal(restored.barter.completed, true)
    })
  }
})

test('chapter material choices guarantee paid star and wind offers when the value is sufficient', async () => {
  await withStore({}, async ({ vite }) => {
    const { getBarterChoiceProposals } = await vite.ssrLoadModule('/src/data/barter.ts')
    assert.deepEqual(getBarterChoiceProposals(100, {}), [])
    for (const total of [0, -1, NaN, Infinity, 15.5]) {
      assert.deepEqual(getBarterChoiceProposals(total, { soil: 1 }), [])
    }
    assert.deepEqual(getBarterChoiceProposals(50, { soil: 0 }), [])
    assert.deepEqual(getBarterChoiceProposals(10, { soil: 1 }), [])
    for (const selection of [{ soil: 5 }, { star: 1, wind: 1 }, { star: 1 }, { wind: 1 }]) {
      for (let total = 10; total <= 300; total++) {
        const choices = getBarterChoiceProposals(total, selection)
        assert.equal(choices.some(choice => choice.itemId === 'star'), total >= 20 && !selection.star)
        assert.equal(choices.some(choice => choice.itemId === 'wind'), total >= 17 && !selection.wind)
        for (const choice of choices) {
          assert.ok(choice.amount > 0)
          assert.ok(total - choice.value >= 5 && total - choice.value < 5 + (choice.itemId === 'star' ? 15 : 12))
          assert.equal(selection[choice.itemId], undefined)
        }
      }
    }
    assert.deepEqual(getBarterChoiceProposals(50, { soil: 5 }).map(choice => [choice.itemId, choice.amount, choice.value]),
      [['star', 3, 45], ['wind', 3, 36]])
    assert.deepEqual(getBarterChoiceProposals(30, { soil: 3 }).map(choice => [choice.itemId, choice.amount, choice.value]),
      [['star', 1, 15], ['wind', 2, 24]])
  })
})

test('chapter craft shows material choices without changing the empty or completed scale', async () => {
  const barter = {
    day: '2026-01-01',
    offer: { id: 'auction-ticket', kind: 'auctionTicket', amount: 1, requiredValue: 80, weight: 2 },
    completed: false,
    refreshTickets: 0,
  }
  const chapterOne = { phase: 'craft', serenaClue: true, edwinClue: true, craftedItemId: null, waitUntilDay: null }
  for (const [phase, completed] of [['craft', false], ['craft', true], ['clues', false]]) {
    await withStore({ barter: { ...barter, completed }, chapterOne: { ...chapterOne, phase } }, async ({ vite }) => {
      const { default: Screen } = await vite.ssrLoadModule('/src/components/ExchangeScreen.tsx')
      const html = renderToStaticMarkup(React.createElement(Screen))
      if (phase === 'craft' && !completed) {
        assert.match(html, /aria-label="제1장 재료 선택"/)
        assert.match(html, /aria-pressed="true"[^>]*>기존 제안/)
        assert.match(html, /disabled="" aria-pressed="false"[^>]*>별 제안 없음/)
        assert.match(html, /disabled="" aria-pressed="false"[^>]*>바람 제안 없음/)
      } else {
        assert.doesNotMatch(html, /aria-label="제1장 재료 선택"/)
      }
    })
  }
})

test('auction ticket exception covers every value from 240 through 270', async () => {
  await withStore({}, async ({ vite }) => {
    const { BARTER_OFFERS, getBarterProposal } = await vite.ssrLoadModule('/src/data/barter.ts')
    for (let total = 239; total <= 271; total++) {
      for (const seed of BARTER_OFFERS) {
        const offer = getBarterProposal(seed, total, { soil: 1 })
        if (total >= 240 && total <= 270) {
          assert.deepEqual(offer, { id: 'auction-ticket:3', kind: 'auctionTicket', amount: 3, value: 210 })
        } else {
          assert.notEqual(offer?.kind, 'auctionTicket')
        }
      }
    }
  })
})

test('empty barter scale starts level', async () => {
  await withStore({
    barter: {
      day: '2026-01-01',
      offer: { id: 'auction-ticket', kind: 'auctionTicket', amount: 1, requiredValue: 160, weight: 2 },
      completed: false,
      refreshTickets: 0,
    },
  }, async ({ vite }) => {
    const { default: Screen } = await vite.ssrLoadModule('/src/components/ExchangeScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(Screen))
    assert.match(html, /class="exchange-beam-wrap" style="transform:none"/)
    assert.match(html, /가방에서 교환할 물건을 올려 주세요/)
    assert.match(html, /disabled="" aria-label="올린 물건 초기화"/)
    assert.doesNotMatch(html, /가방에서 물건을 탭하거나|새로고침권/)
  })
})

test('auction ticket bundles use discounted values and take priority at each boundary', async () => {
  await withStore({}, async ({ vite }) => {
    const { BARTER_OFFERS, getBarterProposal, getBarterProposals } = await vite.ssrLoadModule('/src/data/barter.ts')
    for (const [amount, value] of [[2, 140], [3, 210], [4, 280]]) {
      for (const total of [value + 4, value + 5, value + 10, value + 11]) {
        const proposal = getBarterProposals(total, { soil: 1 }).find(offer => offer.kind === 'auctionTicket')
        if (total - value >= 5 && total - value <= 10) {
          assert.deepEqual(proposal, { id: `auction-ticket:${amount}`, kind: 'auctionTicket', amount, value })
          for (const seed of BARTER_OFFERS) {
            assert.deepEqual(getBarterProposal(seed, total, { soil: 1 }), proposal)
          }
        } else {
          assert.equal(proposal, undefined)
        }
      }
    }
  })
})

test('auction ticket bundles are paid and persisted atomically', async () => {
  for (const [amount, soil] of [[2, 15], [3, 22]]) {
    await withStore({ inventory: { soil } }, async ({ store, vite, fail, reload, saved }) => {
      const { BARTER_OFFERS } = await vite.ssrLoadModule('/src/data/barter.ts')
      const offer = BARTER_OFFERS.find(entry => entry.kind === 'auctionTicket')
      const day = store.getState().gameDay.date
      store.setState({ barter: { day, offer, completed: false, refreshTickets: 0 } })
      const selection = { soil }
      const before = saved.get(key)
      fail(true)
      assert.equal(store.getState().completeBarter(`auction-ticket:${amount}`, selection, day).reason, 'storage')
      assert.equal(saved.get(key), before)
      assert.equal(store.getState().inventory.soil, soil)
      assert.equal(store.getState().auction.tickets, 0)
      assert.equal(store.getState().ticketRewardQueue.length, 0)
      fail(false)
      assert.equal(store.getState().completeBarter(`auction-ticket:${amount}`, selection, day).ok, true)
      assert.equal(store.getState().auction.tickets, amount)
      assert.equal(store.getState().inventory.soil, 0)
      assert.equal(store.getState().ticketRewardQueue[0].count, amount)
      assert.equal(store.getState().completeBarter(`auction-ticket:${amount}`, selection, day).reason, 'completed')
      const restored = (await reload()).store.getState()
      assert.equal(restored.auction.tickets, amount)
      assert.equal(restored.inventory.soil, 0)
      assert.equal(restored.barter.completed, true)
    })
  }
})

  test('barter commits mixed items and the prize once, or changes nothing when saving fails', async () => {
    const day = new Date()
    const localDay = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
    const offer = { id: 'auction-ticket', kind: 'auctionTicket', amount: 3, requiredValue: 160, weight: 1 }
    await withStore({
      coins: 777, inventory: { soil: 8, [id(1)]: 1 },
      craftedItems: { [id(1)]: stone(id(1)) }, stoneAppraisals: { [id(1)]: completed(10) },
      barter: { day: localDay, offer, completed: false, refreshTickets: 0 },
    }, async ({ store, reload, fail, saved }) => {
      const before = saved.get(key)
      fail(true)
      assert.deepEqual(store.getState().completeBarter('auction-ticket:1', { soil: 8, [id(1)]: 1 }), { ok: false, reason: 'storage' })
      assert.equal(saved.get(key), before)
      assert.equal(store.getState().inventory.soil, 8)
      assert.equal(store.getState().auction.tickets, 0)
      assert.deepEqual(store.getState().ticketRewardQueue, [])
      fail(false)
      assert.deepEqual(store.getState().completeBarter('auction-ticket:1', { soil: 8, [id(1)]: 1 }), { ok: true })
      assert.deepEqual(store.getState().completeBarter('auction-ticket:1', { soil: 8, [id(1)]: 1 }), { ok: false, reason: 'completed' })
      assert.deepEqual(store.getState().ticketRewardQueue.map(reward => reward.count), [1])
      store.getState().dismissTicketReward()
      assert.deepEqual(store.getState().ticketRewardQueue, [])
      assert.equal(store.getState().auction.tickets, 1)
      const restored = (await reload()).store.getState()
      assert.equal(restored.inventory.soil, 0)
      assert.equal(restored.inventory[id(1)], 0)
      assert.equal(restored.auction.tickets, 1)
      assert.deepEqual(restored.ticketRewardQueue, [])
      assert.equal(restored.coins, 777)
      assert.equal(restored.barter.completed, true)
    })
  })

  test('barter accepts materials or stones, values appraisals, and rejects reserved stones', async () => {
    await withStore({
      inventory: { soil: 30, [id(1)]: 1, [id(2)]: 1 },
      craftedItems: { [id(1)]: stone(id(1)), [id(2)]: stone(id(2)) },
      stoneAppraisals: { [id(2)]: { status: 'pending', buyerId: 'edwin', durationMs: 10000, deadline: null } },
    }, async ({ store, vite }) => {
      const { getBarterItemValue, BARTER_OFFERS } = await vite.ssrLoadModule('/src/data/barter.ts')
      const { localDay } = await vite.ssrLoadModule('/src/data/mail.ts')
      const state = store.getState()
      assert.equal(getBarterItemValue(id(1), state.craftedItems, state.stoneAppraisals, state.auction), 80)
      assert.equal(getBarterItemValue(id(2), state.craftedItems, state.stoneAppraisals, state.auction), null)
      assert.equal(getBarterItemValue(id(1), state.craftedItems, { [id(1)]: completed(125) }, state.auction), 125)
      assert.equal(getBarterItemValue(id(1), state.craftedItems, {}, { ...state.auction, active: { status: 'pending', itemId: id(1) } }), null)
      const offer = BARTER_OFFERS.find(entry => entry.id === 'auction-ticket')
      store.setState({ barter: { day: localDay(), offer, completed: false, refreshTickets: 0 } })
      assert.equal(store.getState().completeBarter('auction-ticket:1', { [id(2)]: 1 }).reason, 'invalid')
      assert.equal(store.getState().completeBarter('auction-ticket:1', { [id(1)]: 1, soil: 1 }).ok, true)
      store.setState({ barter: { day: localDay(), offer, completed: false, refreshTickets: 2 } })
      const flowersBefore = store.getState().inventory.flower ?? 0
      assert.equal(store.getState().completeBarter('material-flower:4', { soil: 5 }).ok, true)
      assert.equal(store.getState().inventory.flower, flowersBefore + 4)
    })
  })

test('legacy refresh tickets remain saved but cannot be offered or spent', async () => {
  const date = new Date()
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const offer = { id: 'refresh-ticket', kind: 'refreshTicket', amount: 1, requiredValue: 80, weight: 2 }
  await withStore({
    inventory: { soil: 10 },
    barter: { day, offer, completed: false, refreshTickets: 3, refreshedSelection: 'legacy' },
  }, async ({ store, reload, vite }) => {
    const { getBarterProposal, pickBarterOffer } = await vite.ssrLoadModule('/src/data/barter.ts')
    assert.equal(store.getState().barter.refreshTickets, 3)
    assert.equal(getBarterProposal(store.getState().barter.offer, 90, { soil: 9 }).id, 'auction-ticket:1')
    for (let i = 0; i < 100; i++) assert.notEqual(pickBarterOffer(undefined, () => i / 100).kind, 'refreshTicket')
    assert.equal(store.getState().completeBarter('refresh-ticket:1', { soil: 9 }, day).reason, 'changed')
    assert.equal(store.getState().inventory.soil, 10)
    assert.equal(store.getState().completeBarter('auction-ticket:1', { soil: 9 }, day).ok, true)
    const restored = (await reload()).store.getState()
    assert.equal(restored.barter.refreshTickets, 3)
    assert.equal(restored.barter.refreshedSelection, 'legacy')
    assert.equal(restored.auction.tickets, 1)
  })
})

test('ticket rewards persist without altering an active auction and failed saves can be retried', async () => {
  await withStore({
    coins: 77, inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
    stoneAppraisals: { [id(1)]: completed() }, auction: auctionState(1),
  }, async ({ store, fail, saved, reload }) => {
    assert.equal(store.getState().startAuction(id(1)).ok, true)
    const active = store.getState().auction.active
    const before = saved.get(key)
    fail(true)
    assert.equal(store.getState().grantAuctionTicket().reason, 'storage')
    assert.equal(store.getState().auction.tickets, 0)
    assert.equal(saved.get(key), before)
    fail(false)
    assert.equal(store.getState().grantAuctionTicket().ok, true)
    assert.equal(store.getState().auction.tickets, 1)
    assert.deepEqual(store.getState().auction.active, active)
    const { store: restored } = await reload()
    assert.equal(restored.getState().auction.tickets, 1)
    assert.deepEqual(restored.getState().auction.active, active)
    assert.equal(restored.getState().coins, 77)
    assert.equal(restored.getState().inventory[id(1)], 1)
  })
})

test('Max refills exactly ten tickets atomically without replacing an active auction or its inventory', async () => {
  await withStore({
    coins: 77, inventory: { [id(1)]: 2 }, craftedItems: { [id(1)]: stone(id(1)) },
    stoneAppraisals: { [id(1)]: completed() }, auction: auctionState(3),
  }, async ({ store, fail, saved, reload }) => {
    assert.equal(store.getState().startAuction(id(1)).ok, true)
    const active = store.getState().auction.active
    const before = saved.get(key)
    fail(true)
    assert.equal(store.getState().refillAuctionTickets().reason, 'storage')
    assert.equal(store.getState().auction.tickets, 2)
    assert.equal(saved.get(key), before)
    fail(false)
    assert.equal(store.getState().refillAuctionTickets().ok, true)
    assert.equal(store.getState().refillAuctionTickets().ok, true)
    const { store: restored } = await reload()
    assert.equal(restored.getState().auction.tickets, 10)
    assert.deepEqual(restored.getState().auction.active, active)
    assert.equal(restored.getState().coins, 77)
    assert.equal(restored.getState().inventory[id(1)], 2)
    store.setState({ auction: { ...store.getState().auction, tickets: 17 } })
    assert.equal(store.getState().refillAuctionTickets().ok, true)
    assert.equal(store.getState().auction.tickets, 10)
  })
})

test('gauge display places the reserve at 14 percent and shares one bounded scale', async () => {
  await withStore({}, async ({ vite }) => {
    const { auctionGaugePosition } = await vite.ssrLoadModule('/src/data/trade.ts')
    for (const [minimum, maximum] of [[100, 162], [260, 422], [120, 240]]) {
      for (const [amount, expected] of [[0, 0], [minimum / 2, 7], [minimum, 14],
        [(minimum + maximum) / 2, 57], [maximum, 100], [maximum + 100, 100]]) {
        assert.ok(Math.abs(auctionGaugePosition(amount, minimum, maximum) - expected) < 1e-10)
      }
    }
    assert.equal(auctionGaugePosition(500, 1000, 1000), 50)
    assert.equal(auctionGaugePosition(1000, 1000, 1000), 100)
    assert.equal(auctionGaugePosition(1000, 1200, 1000), 100)
    assert.equal(auctionGaugePosition(1001, 1200, 1000), 100)
    assert.equal(auctionGaugePosition(500, 0, 1000), 50)
  })
})

test('Kian and Silas join new auctions, prefer wind and star, and retain their portraits after reload', async () => {
  await withStore({
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
    stoneAppraisals: { [id(1)]: completed() }, auction: auctionState(1),
  }, async ({ store, vite, reload }) => {
    const { getAuctionParticipants, participantMatches, resolveAuction } = await vite.ssrLoadModule('/src/data/trade.ts')
    const participants = getAuctionParticipants()
    for (const [participantId, material] of [['kian', 'wind'], ['silas', 'star']]) {
      const participant = participants.find(p => p.id === participantId)
      assert.equal(participantMatches(stone(id(1)), participant), true)
      assert.deepEqual(resolveAuction(stone(id(1)), 80, [participant]), { winnerId: participantId, price: 80 })
      const other = stone(id(1), { craftedMaterialIds: ['soil', 'flower', 'fire'] })
      assert.equal(participantMatches(other, participant), false)
      assert.equal(resolveAuction(other, 80, [participant]).winnerId, null)
      assert.equal(participant.value, material)
    }
    assert.equal(store.getState().startAuction(id(1)).ok, true)
    const { store: restored } = await reload()
    assert.deepEqual(restored.getState().auction.active.participants.map(({ excitable, guaranteedBid, ...participant }) => participant), participants)
  })
})

test('saved auctions with legacy portraits display the current bidder sprites', async () => {
  await withStore({
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
    stoneAppraisals: { [id(1)]: completed() }, auction: auctionState(1),
  }, async ({ store, reload, saved }) => {
    assert.equal(store.getState().startAuction(id(1)).ok, true)
    store.getState().advanceAuction()
    const persisted = JSON.parse(saved.get(key))
    for (const participant of persisted.auction.active.participants) {
      participant.portrait = participant.portrait.replace(/\.png$/, '.webp')
    }
    saved.set(key, JSON.stringify(persisted))
    const { store: restored, vite } = await reload()
    assert.ok(restored.getState().auction.active.participants.every(person => person.portrait.endsWith('.webp')))
    const { default: Screen } = await vite.ssrLoadModule('/src/components/AuctionScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(Screen))
    for (const participant of persisted.auction.active.participants) {
      assert.ok(html.includes(`data-bidder-id="${participant.id}"`))
      assert.ok(html.includes(participant.portrait.replace(/\.webp$/, '.png')))
    }
    assert.doesNotMatch(html, /\.webp/)
    assert.match(html, /auction-leader[^]*bidder-idle-sprite/)
  })
})

test('both trade bags center one-page items and paginate only when needed', async () => {
  for (const count of [1, 2, 3, 4, 7]) {
    const items = Object.fromEntries(Array.from({ length: count }, (_, index) => [id(index + 1), stone(id(index + 1), { name: `${index + 1}번째 돌` })]))
    await withStore({
      inventory: Object.fromEntries(Object.keys(items).map(itemId => [itemId, 1])), craftedItems: items,
      stoneAppraisals: { [id(1)]: completed(95) },
    }, async ({ vite }) => {
      for (const file of ['SaleScreen', 'AuctionScreen']) {
        const { default: Screen } = await vite.ssrLoadModule(`/src/components/${file}.tsx`)
        const html = renderToStaticMarkup(React.createElement(Screen))
        if (file === 'SaleScreen') assert.match(html, /class="sale-bag-background"/)
        else assert.doesNotMatch(html, /sell_back\.png|class="sale-bag-background"/)
        assert.match(html, /class="trade-tag-price">감정가 <img[^>]+alt="골드"[^>]*\/> 95<\/span>/)
        assert.equal((html.match(/class="sale-bag-item /g) ?? []).length, Math.min(count, 6))
        assert.equal((html.match(/data-stone-id="[^"]+" tabindex="0"/g) ?? []).length, Math.min(count, 3))
        assert.doesNotMatch(html, /class="sale-bag-name"/)
        assert.doesNotMatch(html, /role="dialog"|돌 바꾸기/)
        if (count > 3) {
          assert.match(html, /aria-label="이전 마법석" disabled/)
          assert.match(html, /aria-label="다음 마법석"/)
          assert.match(html, /aria-label="2번째 마법석 페이지" aria-hidden="true"/)
          assert.ok(html.includes(`data-stone-id="${id(4)}" tabindex="-1"`))
          if (count > 6) assert.doesNotMatch(html, /7번째 돌/)
        } else assert.doesNotMatch(html, /sale-page-arrow|sale-page-number/)
      }
    })
  }
})

test('the chapter letter uses the same selectable bag item as a stone', async () => {
  await withStore({}, async ({ vite }) => {
    const { default: Bag, CHAPTER_ONE_LETTER_ID } = await vite.ssrLoadModule('/src/components/TradeStoneBag.tsx')
    for (const selectedId of [null, CHAPTER_ONE_LETTER_ID]) {
      const html = renderToStaticMarkup(React.createElement(Bag, {
        items: [], selectedId, appraisals: {}, targetRef: { current: null }, onSelect() {},
        storyLetter: true, onSelectStoryLetter() {},
      }))
      assert.match(html, new RegExp(`data-stone-id="${CHAPTER_ONE_LETTER_ID}" aria-pressed="${selectedId !== null}"`))
      assert.match(html, /class="sale-bag-item is-story-letter /)
      assert.doesNotMatch(html, /is-selected|data-story-letter/)
    }
  })
})

test('completed appraisal tags show the correct rarity sprite without hiding the one-line price', async () => {
  for (const [rarity, label] of [['common', '일반'], ['rare', '레어'], ['epic', '에픽'], ['legendary', '전설']]) {
    await withStore({
      inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1), { rarity, mixTenths: 300, targetMixTenths: 300 }) },
      stoneAppraisals: { [id(1)]: completed(260) },
    }, async ({ store, vite }) => {
      store.getInitialState().tradeItemId = id(1)
      const { default: Screen } = await vite.ssrLoadModule('/src/components/SaleScreen.tsx')
      const html = renderToStaticMarkup(React.createElement(Screen))
      assert.match(html, new RegExp(`data-rarity="${rarity}" role="img" aria-label="${label} 등급 택"`))
      assert.match(html, /grade-tag\.png/)
      assert.match(html, /class="trade-tag-cord"/)
      assert.match(html, /class="trade-tag-price">감정가 <img[^>]+alt="골드"[^>]*\/> 260<\/span>/)
      assert.doesNotMatch(html, /260G|95G/)
      assert.match(html, /aria-hidden="true">260<\/span>/)
      assert.doesNotMatch(html, /aria-hidden="true">260G<\/span>/)
      const { default: Auction } = await vite.ssrLoadModule('/src/components/AuctionScreen.tsx')
      const auctionHtml = renderToStaticMarkup(React.createElement(Auction))
      assert.match(auctionHtml, /<img class="auction-ticket-icon"[^>]+ticket\.png" alt="경매권"[^>]*\/>0/)
      assert.match(auctionHtml, new RegExp(`aria-label="${label} 등급 택"`))
      assert.match(auctionHtml, /class="trade-tag-cord"/)
      assert.match(auctionHtml, /aria-hidden="true">260<\/span>/)
      assert.doesNotMatch(auctionHtml, /aria-hidden="true">260G<\/span>/)
    })
  }
})

test('appraisal preferences and auctions starting at the appraised price remain consistent', async () => {
  await withStore({}, async ({ vite }) => {
    const { getAppraisal, resolveAuction, buyerFeatureMatches, createCompletedAppraisal, TRADE_SETTINGS } =
      await vite.ssrLoadModule('/src/data/trade.ts')
    const item = stone('one', { connectionScore: 2 })
    assert.equal(getAppraisal(item), 110)
    assert.equal(buyerFeatureMatches(stone('two', { frame: 'classic' }), 'frame', 'edwin'), true)
    const engraved = stone('three', { runeBoard: { effects: ['glow'] } })
    assert.equal(createCompletedAppraisal(engraved, 'serena', 'engraving').finalPrice, 95)
    assert.equal(createCompletedAppraisal(engraved, 'edwin', 'engraving').finalPrice, 80)
    const participants = TRADE_SETTINGS.participants.slice(0, 3)
    assert.equal(resolveAuction(item, 110, participants).winnerId, null)
    const preferred = stone('four', { rarity: 'epic' })
    assert.deepEqual(resolveAuction(preferred, 170, participants), { winnerId: 'epic', price: 170 })
    assert.deepEqual(resolveAuction(preferred, 170, []), { winnerId: null, price: 0 })
  })
})

test('appraisal includes connections, attached ornaments and applied powder', async () => {
  await withStore({}, async ({ vite }) => {
    const { getAppraisal, createCompletedAppraisal } = await vite.ssrLoadModule('/src/data/trade.ts')
    const plain = stone('plain', { connectionScore: 2, runeBoard: { ...board, ornamentMark: 'butterfly' } })
    assert.equal(getAppraisal({ ...plain, connectionScore: 0 }), 80)
    assert.equal(getAppraisal({ ...plain, connectionScore: 1 }), 95)
    assert.equal(getAppraisal(plain), 110)
    assert.equal(getAppraisal({ ...plain, runeBoard: { ...plain.runeBoard, ornament: 'butterfly' } }), 120)
    assert.equal(getAppraisal({ ...plain, glowType: 'ember' }), 120)
    const decorated = { ...plain, runeBoard: { ...plain.runeBoard, ornament: 'butterfly' }, glowType: 'ember' }
    assert.equal(getAppraisal(decorated), 130)
    assert.equal(createCompletedAppraisal(decorated, 'serena', null).finalPrice, 130)
  })
})

test('powder appraisal discovers the preference, gives its bonus and survives reload', async () => {
  const powdered = stone(id(1), { glowType: 'starlight', glowPoints: [[500, 500]] })
  await withStore({
    buyerId: 'serena',
    inventory: { [id(1)]: 1, [id(2)]: 1, [id(3)]: 1 },
    craftedItems: { [id(1)]: powdered, [id(2)]: stone(id(2), { glowType: 'ripple', glowPoints: [[500, 500]] }), [id(3)]: stone(id(3)) },
  }, async ({ store, vite, reload }) => {
    const { getAppraisalBonusLabel } = await vite.ssrLoadModule('/src/data/trade.ts')
    for (const index of [1, 2, 3]) {
      assert.equal(store.getState().startStoneAppraisal(id(index)).ok, true)
      assert.equal(store.getState().startStoneAppraisalClock(id(index)).ok, true)
    }
    assert.equal(store.getState().completeStoneAppraisal(id(3), 'powder').reason, 'invalidFeature')
    assert.equal(store.getState().completeStoneAppraisal(id(2), 'powder').ok, true)
    assert.equal(store.getState().stoneAppraisals[id(2)].outcome, 'different')
    const result = store.getState().completeStoneAppraisal(id(1), 'powder')
    assert.ok(result.discoveries.some(entry => entry.preferenceId === 'powder:starlight'))
    const appraisal = store.getState().stoneAppraisals[id(1)]
    assert.equal(appraisal.bonusFeature, 'powder')
    assert.equal(appraisal.bonusAmount, 15)
    assert.equal(getAppraisalBonusLabel(powdered, appraisal), '오로라 가루 감정 보너스')
    const restored = (await reload()).store.getState()
    assert.deepEqual(restored.stoneAppraisals[id(1)], appraisal)
    assert.ok(restored.appraiserRelationships.serena.discoveredPreferenceIds.includes('powder:starlight'))
  })
})

test('each matching bidder gets one bid, including powder-only matches, before settlement', async () => {
  await withStore({
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1), { frame: 'classic', glowType: 'ripple', glowPoints: [[500, 500]] }) },
    stoneAppraisals: { [id(1)]: completed(100) }, auction: auctionState(1),
  }, async ({ store, vite, reload }) => {
    const { getBidderPreferenceMatchCount, hasPendingGuaranteedBidders } = await vite.ssrLoadModule('/src/data/trade.ts')
    const { createAppraiserRelationships, discoverBidderPreferences, parseAppraiserRelationships } =
      await vite.ssrLoadModule('/src/data/appraiserRelationships.ts')
    assert.equal(getBidderPreferenceMatchCount(store.getState().craftedItems[id(1)], 'ward'), 1)
    const discovery = discoverBidderPreferences(createAppraiserRelationships(), 'ward', store.getState().craftedItems[id(1)], () => 0)
    assert.deepEqual(discovery.discoveries.map(preference => preference.id), ['powder:ripple'])
    assert.deepEqual(parseAppraiserRelationships(discovery.records).ward.discoveredPreferenceIds, ['powder:ripple'])
    assert.equal(store.getState().startAuction(id(1)).ok, true)
    const initial = store.getState().auction.active
    for (const participant of initial.participants) {
      assert.equal(Boolean(participant.guaranteedBid), getBidderPreferenceMatchCount(store.getState().craftedItems[id(1)], participant.id) > 0)
    }
    assert.equal(store.getState().settleAuction().reason, 'invalidPhase')
    assert.equal(store.getState().advanceAuction().ok, true)
    const restored = (await reload()).store
    while (hasPendingGuaranteedBidders(restored.getState().auction.active)) assert.equal(restored.getState().advanceAuction().ok, true)
    const active = restored.getState().auction.active
    for (const participant of active.participants.filter(person => person.guaranteedBid)) {
      assert.ok(active.bids.some(bid => bid.participantId === participant.id))
    }
    assert.ok(active.bids.every(bid => bid.amount <= active.gaugeMaximum))
    assert.equal(restored.getState().settleAuction().ok, true)
  })
})
test('excitable bids require two preference categories and a random draw below 15 percent', async () => {
  await withStore({}, async ({ vite }) => {
    const { getBidderPreferenceMatchCount, getAuctionParticipants, nextAuctionBid, auctionGaugeMaximum, resolveAuction } =
      await vite.ssrLoadModule('/src/data/trade.ts')
    const materialsOnly = stone('materials', { craftedMaterialIds: ['soil', 'fire', 'gem'], frame: 'classic' })
    assert.equal(getBidderPreferenceMatchCount(materialsOnly, 'square'), 1)
    assert.equal(getAuctionParticipants(materialsOnly, () => 0).find(person => person.id === 'square').excitable, undefined)
    const item = { ...materialsOnly, frame: 'rounded' }
    assert.equal(getBidderPreferenceMatchCount(item, 'square'), 2)
    assert.equal(getBidderPreferenceMatchCount({ ...item, runeBoard: { ...board, effects: ['stable'], ornament: 'vine' } }, 'square'), 4)
    assert.equal(getAuctionParticipants(item, () => .15).find(person => person.id === 'square').excitable, undefined)
    const bidder = getAuctionParticipants(item, () => .149999).find(person => person.id === 'square')
    assert.equal(bidder.excitable, true)
    const auction = { appraisal: 101, participants: [bidder], bids: [] }
    const first = nextAuctionBid(item, auction, 101)
    assert.deepEqual(first, { participantId: 'square', amount: 131 })
    assert.ok(auctionGaugeMaximum(101, 101, [bidder]) >= first.amount)
    auction.bids = [first, { participantId: 'another', amount: 136 }]
    assert.deepEqual(nextAuctionBid(item, auction, 141), { participantId: 'square', amount: 141 })
    assert.deepEqual(resolveAuction(item, 101, [bidder]), { winnerId: 'square', price: 131 })
    assert.deepEqual(nextAuctionBid(item, { ...auction, bids: [], participants: [{ ...bidder, excitable: undefined }] }, 101),
      { participantId: 'square', amount: 101 })
  })
})

test('auction gauge hides its fixed maximum and displays the saved personal best', async () => {
    await withStore({
      inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
      stoneAppraisals: { [id(1)]: completed(100) }, auction: { ...auctionState(1), highestSalePrice: 740 },
    }, async ({ store, vite }) => {
      const { default: Screen } = await vite.ssrLoadModule('/src/components/AuctionScreen.tsx')
      assert.match(renderToStaticMarkup(React.createElement(Screen)), /내 최고 낙찰가/)
      assert.equal(store.getState().startAuction(id(1)).ok, true)
      const initial = store.getState().auction
      const bidder = initial.active.participants[0].id
      for (const [amount, isMaximum] of [[999, false], [1000, true], [1250, true]]) {
        store.getInitialState().auction = { ...initial, active: { ...initial.active, bids: [{ participantId: bidder, amount }] } }
        const html = renderToStaticMarkup(React.createElement(Screen))
        assert.match(html, /내 최고 낙찰가/)
        assert.match(html, /aria-label="740코인"/)
        assert.equal(html.includes('<strong>최고가</strong>'), false)
        assert.match(html, new RegExp(`aria-label="${amount.toLocaleString()}코인"`))
        if (amount !== 1000) assert.doesNotMatch(html, /aria-label="1,000코인"/)
        if (isMaximum) assert.match(html, /class="auction-track"><span style="width:100%"/)
      }
      assert.equal(store.getState().auction.active.bids.length, 0)
    })
})

test('personal auction record changes only on a saved successful sale and survives reload', async () => {
  const ids = [1, 2, 3, 4, 5].map(id)
  await withStore({
    inventory: Object.fromEntries(ids.map(itemId => [itemId, 1])),
    craftedItems: Object.fromEntries(ids.map(itemId => [itemId, stone(itemId)])),
    stoneAppraisals: Object.fromEntries(ids.map(itemId => [itemId, completed(100)])),
    auction: auctionState(5),
  }, async ({ store, reload, fail, saved }) => {
    assert.equal(store.getState().auction.highestSalePrice, null)
    const prepare = (itemId, amount) => {
      assert.equal(store.getState().startAuction(itemId).ok, true)
      store.setState(state => ({
        auction: { ...state.auction, active: { ...state.auction.active, participants: [], phase: 'waiting',
          bids: amount === null ? [] : [{ participantId: 'square', amount }] } },
      }))
    }
    prepare(ids[0], 150)
    const ticketsAfterEntry = store.getState().auction.tickets
    const before = saved.get(key)
    fail(true)
    assert.equal(store.getState().settleAuction().reason, 'storage')
    assert.equal(store.getState().auction.highestSalePrice, null)
    assert.equal(store.getState().auction.tickets, ticketsAfterEntry)
    assert.deepEqual(store.getState().ticketRewardQueue, [])
    assert.equal(saved.get(key), before)
    fail(false)
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().auction.highestSalePrice, 150)
    assert.equal(store.getState().auction.tickets, ticketsAfterEntry + 1)
    assert.deepEqual(store.getState().ticketRewardQueue.map(reward => reward.count), [1])
    assert.equal(store.getState().ticketRewardQueue[0].title, '최고 낙찰가 갱신 보상')
    const coins = store.getState().coins
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().coins, coins)
    assert.equal(store.getState().auction.tickets, ticketsAfterEntry + 1)
    assert.equal(store.getState().ticketRewardQueue.length, 1)
    store.getState().dismissTicketReward()
    assert.equal(store.getState().dismissAuction().ok, true)
    const restored = (await reload()).store.getState()
    assert.equal(restored.auction.highestSalePrice, 150)
    assert.equal(restored.auction.tickets, ticketsAfterEntry + 1)
    assert.deepEqual(restored.ticketRewardQueue, [])
    for (const [itemId, amount, expected] of [[ids[1], 120, 150], [ids[2], 150, 150], [ids[3], 200, 200], [ids[4], null, 200]]) {
      prepare(itemId, amount)
      const ticketsBeforeSettlement = store.getState().auction.tickets
      if (amount === 200) {
        const savedBeforeFailure = saved.get(key)
        fail(true)
        assert.equal(store.getState().settleAuction().reason, 'storage')
        assert.equal(store.getState().auction.highestSalePrice, 150)
        assert.equal(saved.get(key), savedBeforeFailure)
        fail(false)
      }
      assert.equal(store.getState().settleAuction().ok, true)
      assert.equal(store.getState().auction.highestSalePrice, expected)
      assert.equal(store.getState().auction.tickets, ticketsBeforeSettlement + (amount === 200 ? 1 : 0))
      assert.deepEqual(store.getState().ticketRewardQueue.map(reward => reward.count), amount === 200 ? [1] : [])
      if (amount === 200) store.getState().dismissTicketReward()
      assert.equal(store.getState().dismissAuction().ok, true)
    }
    assert.equal((await reload()).store.getState().auction.highestSalePrice, 200)
  })
})

test('legacy auction records restore only a valid still-saved settled sale', async () => {
  await withStore({
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
    stoneAppraisals: { [id(1)]: completed(100) }, auction: auctionState(1),
  }, async ({ store, vite, saved, reload }) => {
    const { upgradeAuctionState } = await vite.ssrLoadModule('/src/data/trade.ts')
    assert.equal(upgradeAuctionState(auctionState(0)).highestSalePrice, null)
    assert.equal(store.getState().startAuction(id(1)).ok, true)
    const state = store.getState().auction
    const settled = { ...state.active, status: 'settled', result: { winnerId: 'square', price: 180 } }
    assert.equal(upgradeAuctionState({ ...state, highestSalePrice: undefined, active: settled }).highestSalePrice, 180)
    assert.equal(upgradeAuctionState({ ...state, highestSalePrice: 250, active: settled }).highestSalePrice, 250)
    assert.equal(upgradeAuctionState({ ...state, highestSalePrice: null, active: { ...settled, status: 'pending' } }).highestSalePrice, null)
    assert.equal(upgradeAuctionState({ ...state, highestSalePrice: null, active: { ...settled, result: { winnerId: null, price: 180 } } }).highestSalePrice, null)
    assert.equal(upgradeAuctionState({ ...state, highestSalePrice: null, active: { ...settled, result: { winnerId: 'square', price: -1 } } }).highestSalePrice, null)
    const snapshot = JSON.parse(saved.get(key))
    snapshot.auction = { ...state, highestSalePrice: undefined, active: settled }
    saved.set(key, JSON.stringify(snapshot))
    const restored = (await reload()).store
    assert.equal(restored.getState().auction.highestSalePrice, 180)
    assert.equal(restored.getState().dismissAuction().ok, true)
    assert.equal((await reload()).store.getState().auction.highestSalePrice, 180)
  })
})

test('excitable participants and used jumps survive reload and failed saves', async () => {
  await withStore({
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
    stoneAppraisals: { [id(1)]: completed(100) }, auction: auctionState(1),
  }, async ({ store, reload, fail }) => {
    const random = Math.random
    try {
      Math.random = () => 0
      assert.equal(store.getState().startAuction(id(1)).ok, true)
    } finally { Math.random = random }
    const started = store.getState().auction.active
    assert.equal(started.participants.find(person => person.id === 'square').excitable, true)
    fail(true)
    assert.equal(store.getState().advanceAuction().reason, 'storage')
    assert.deepEqual(store.getState().auction.active, started)
    fail(false)
    for (let i = 0; i < 4; i++) assert.equal(store.getState().advanceAuction().ok, true)
    assert.deepEqual(store.getState().auction.active.bids[3], { participantId: 'square', amount: 140 })
    const { store: restored } = await reload()
    assert.deepEqual(restored.getState().auction.active, store.getState().auction.active)
    assert.ok(restored.getState().auction.active.gaugeMaximum >= 140)
  })
})

test('every appraisal-relative jump or last-call leader change gets a dramatic preview', async () => {
  await withStore({}, async ({ vite }) => {
    const { isDramaticAuctionBid, TRADE_SETTINGS } = await vite.ssrLoadModule('/src/data/trade.ts')
    const auction = { appraisal: 200, opening: 140, bids: [{ participantId: 'heart', amount: 200 }] }
    assert.equal(TRADE_SETTINGS.dramaticBidAppraisalRatio, .2)
    assert.equal(isDramaticAuctionBid(auction, { participantId: 'glow', amount: 239 }, 'automatic'), false)
    assert.equal(isDramaticAuctionBid(auction, { participantId: 'glow', amount: 240 }, 'automatic'), true)
    assert.equal(isDramaticAuctionBid(auction, { participantId: 'glow', amount: 205 }, 'extra'), true)
    assert.equal(isDramaticAuctionBid(auction, { participantId: 'heart', amount: 205 }, 'extra'), false)
    assert.equal(isDramaticAuctionBid({ ...auction, bids: [] }, { participantId: 'glow', amount: 180 }, 'automatic'), true)
    assert.equal(isDramaticAuctionBid({ ...auction, bids: [] }, { participantId: 'glow', amount: 140 }, 'automatic'), false)
    assert.equal(isDramaticAuctionBid({ ...auction, dramaticBidIndex: 0 }, { participantId: 'glow', amount: 240 }, 'extra'), true)
  })
})

test('dramatic bids save atomically and reject stale predictions', async () => {
  await withStore({
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
    stoneAppraisals: { [id(1)]: completed(100) }, auction: auctionState(1),
  }, async ({ store, vite, reload, fail }) => {
    const { getUpcomingAuctionBid, isDramaticAuctionBid } = await vite.ssrLoadModule('/src/data/trade.ts')
    const random = Math.random
    try { Math.random = () => 0; assert.equal(store.getState().startAuction(id(1)).ok, true) }
    finally { Math.random = random }
    for (let i = 0; i < 3; i++) assert.equal(store.getState().advanceAuction().ok, true)
    const active = store.getState().auction.active
    const bid = getUpcomingAuctionBid(store.getState().craftedItems[id(1)], active, 'automatic')
    assert.equal(isDramaticAuctionBid(active, bid, 'automatic'), true)
    assert.equal(store.getState().advanceAuction({ ...bid, amount: bid.amount + 1 }).reason, 'invalidPhase')
    fail(true)
    assert.equal(store.getState().advanceAuction(bid).reason, 'storage')
    assert.deepEqual(store.getState().auction.active, active)
    fail(false)
    assert.equal(store.getState().advanceAuction(bid).ok, true)
    assert.equal(store.getState().auction.active.dramaticBidIndex, 3)
    assert.deepEqual(store.getState().auction.active.bids[3], bid)
    const restored = (await reload()).store.getState().auction.active
    assert.equal(restored.dramaticBidIndex, 3)
    assert.equal(isDramaticAuctionBid(restored, { participantId: 'heart', amount: bid.amount + 100 }, 'extra'), true)
  })
})

test('a last-call leader change saves before settlement and preserves the winning price', async () => {
  await withStore({
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
    stoneAppraisals: { [id(1)]: completed(100) }, auction: auctionState(1),
  }, async ({ store, vite, reload }) => {
    const { getUpcomingAuctionBid, isDramaticAuctionBid, rollAuctionFinalCall } = await vite.ssrLoadModule('/src/data/trade.ts')
    assert.equal(store.getState().startAuction(id(1)).ok, true)
    const auction = store.getState().auction
    store.setState({ auction: { ...auction, active: { ...auction.active, phase: 'waiting',
      bids: [{ participantId: 'heart', amount: 100 }],
      participants: [{ id: 'glow', name: '룬', preference: '', kind: 'frame', value: 'rounded', baseMultiplier: 0.9, bonusMultiplier: 0 }],
    } } })
    const active = store.getState().auction.active
    const bid = getUpcomingAuctionBid(store.getState().craftedItems[id(1)], active, 'extra')
    assert.equal(bid, null)
    const values = [0, 0]
    const finalCall = rollAuctionFinalCall(store.getState().craftedItems[id(1)], active, () => values.shift() ?? 0)
    assert.equal(finalCall.outcome, 'greatSuccess')
    assert.deepEqual(finalCall.bid, { participantId: 'glow', amount: 180 })
    assert.equal(isDramaticAuctionBid(active, finalCall.bid, 'extra'), true)
    const originalRandom = Math.random
    const randomValues = [0, 0]
    Math.random = () => randomValues.shift() ?? 0
    try {
      assert.equal(store.getState().callAuctionBid('reassure').ok, true)
    } finally {
      Math.random = originalRandom
    }
    assert.equal(store.getState().auction.active.extraBidOutcome, 'greatSuccess')
    assert.equal(store.getState().auction.active.extraBidChoice, 'reassure')
    assert.equal(store.getState().auction.active.extraBidAccepted, true)
    assert.equal(store.getState().auction.active.dramaticBidIndex, 1)
    const restored = (await reload()).store
    assert.equal(restored.getState().settleAuction().ok, true)
    assert.deepEqual(restored.getState().auction.active.result, { winnerId: 'glow', price: 180 })
  })
})

test('multiple large bidders in one auction each receive a dramatic preview', async () => {
  await withStore({
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
    stoneAppraisals: { [id(1)]: completed(100) }, auction: auctionState(1),
  }, async ({ store, vite, reload }) => {
    const { getUpcomingAuctionBid, isDramaticAuctionBid } = await vite.ssrLoadModule('/src/data/trade.ts')
    assert.equal(store.getState().startAuction(id(1)).ok, true)
    const auction = store.getState().auction
    store.setState({ auction: { ...auction, active: { ...auction.active,
      bids: [{ participantId: 'seed', amount: 100 }],
      participants: ['heart', 'glow'].map(id => ({ id, name: id, preference: '', kind: 'frame', value: 'rounded',
        baseMultiplier: 2, bonusMultiplier: 0, guaranteedBid: true, excitable: true })),
    } } })
    for (const [index, participantId] of [[1, 'heart'], [2, 'glow']]) {
      const active = store.getState().auction.active
      const bid = getUpcomingAuctionBid(store.getState().craftedItems[id(1)], active, 'automatic')
      assert.equal(bid.participantId, participantId)
      assert.equal(isDramaticAuctionBid(active, bid, 'automatic'), true)
      assert.equal(store.getState().advanceAuction(bid).ok, true)
      assert.equal(store.getState().auction.active.dramaticBidIndex, index)
    }
    const restored = (await reload()).store.getState().auction.active
    assert.deepEqual(restored.bids.map(bid => bid.amount), [100, 130, 160])
  })
})

test('matching, different and deadline-boundary choices finalize independent immutable price tags', async () => {
  const originalNow = Date.now
  let now = originalNow()
  Date.now = () => now
  try {
    await withStore({
      coins: 321, inventory: { soil: 4, [id(1)]: 1, [id(2)]: 1, [id(3)]: 1 },
      craftedItems: Object.fromEntries([1, 2, 3].map(index => [id(index), stone(id(index), {
        frame: index === 2 ? 'rounded' : 'classic', rarity: 'legendary', mixTenths: 300, targetMixTenths: 300, connectionScore: 1,
      })])),
    }, async ({ store, reload, saved }) => {
      const inventoryBefore = { ...store.getState().inventory }
      for (const index of [1, 2, 3]) {
        assert.equal(store.getState().startStoneAppraisal(id(index)).ok, true)
        assert.equal(store.getState().stoneAppraisals[id(index)].deadline, null)
        assert.equal(store.getState().completeStoneAppraisal(id(index), 'frame').reason, 'invalidPhase')
        assert.equal(store.getState().startStoneAppraisalClock(id(index)).ok, true)
        assert.equal(store.getState().completeStoneAppraisal(id(index), null).reason, 'invalidPhase')
        if (index === 3) now = store.getState().stoneAppraisals[id(index)].deadline
        assert.equal(store.getState().completeStoneAppraisal(id(index), 'frame').ok, true)
      }
      const records = store.getState().stoneAppraisals
      assert.deepEqual([records[id(1)].outcome, records[id(2)].outcome, records[id(3)].outcome], ['matched', 'different', 'timeout'])
      assert.deepEqual([records[id(1)].finalPrice, records[id(2)].finalPrice, records[id(3)].finalPrice], [270, 255, 255])
      assert.equal(records[id(1)].bonusFeature, 'frame')
      assert.equal(records[id(1)].bonusAmount, 15)
      assert.equal(records[id(2)].bonusFeature, null)
      assert.equal(store.getState().startStoneAppraisal(id(1)).reason, 'alreadyAppraised')
      assert.equal(store.getState().completeStoneAppraisal(id(1), null).reason, 'alreadyAppraised')
      assert.equal(store.getState().coins, 321)
      assert.deepEqual(store.getState().inventory, inventoryBefore)
      assert.deepEqual(JSON.parse(saved.get(key)).stoneAppraisals, records)
      const { store: restored } = await reload()
      assert.deepEqual(restored.getState().stoneAppraisals, records)
    })
  } finally { Date.now = originalNow }
})

test('new preferences are recorded once per appraiser, survive other saves and keep appraisal prices unchanged', async () => {
  const legacy = { ...completed(80), finalPrice: 95, bonusFeature: 'frame', bonusAmount: 15, outcome: 'matched' }
  await withStore({
    inventory: { [id(1)]: 1, [id(2)]: 1, [id(3)]: 1, [id(4)]: 1 },
    craftedItems: Object.fromEntries([1, 2, 3, 4].map(index => [id(index), stone(id(index), { frame: 'classic', runeBoard: board })])),
    stoneAppraisals: { [id(4)]: legacy },
  }, async ({ store, reload, saved, vite }) => {
    const { createAppraiserRelationships, hasUnreadPreferences } =
      await vite.ssrLoadModule('/src/data/appraiserRelationships.ts')
    assert.deepEqual(store.getState().appraiserRelationships, createAppraiserRelationships())
    assert.equal(store.getState().stoneAppraisals[id(4)].outcome, 'matched')
    assert.equal(store.getState().startStoneAppraisal(id(1)).ok, true)
    assert.equal(store.getState().startStoneAppraisalClock(id(1)).ok, true)
    store.setState({ buyerId: 'serena' })
    const first = store.getState().completeStoneAppraisal(id(1), 'frame')
    assert.deepEqual(first.discoveries.map(entry => entry.preferenceId), ['material:soil', 'frame:classic'])
    const gain = 10
    assert.equal(store.getState().appraiserRelationships.edwin.affinity, gain)
    assert.equal(store.getState().appraiserRelationships.serena.affinity, 0)
    assert.equal(hasUnreadPreferences(store.getState().appraiserRelationships.edwin), true)
    assert.equal(store.getState().completeStoneAppraisal(id(1), 'frame').reason, 'alreadyAppraised')
    store.setState({ buyerId: 'edwin' })
    store.getState().startStoneAppraisal(id(2))
    store.getState().startStoneAppraisalClock(id(2))
    assert.equal(store.getState().completeStoneAppraisal(id(2), 'frame').discoveries, undefined)
    assert.equal(store.getState().appraiserRelationships.edwin.affinity, gain)
    assert.equal(store.getState().stoneAppraisals[id(1)].finalPrice, 95)
    assert.equal(store.getState().stoneAppraisals[id(2)].finalPrice, 95)
    store.setState({ buyerId: 'serena' })
    store.getState().startStoneAppraisal(id(3))
    store.getState().startStoneAppraisalClock(id(3))
    store.setState({ buyerId: 'edwin' })
    const serena = store.getState().completeStoneAppraisal(id(3), 'engraving')
    assert.deepEqual(serena.discoveries.map(entry => entry.preferenceId), ['material:star', 'engraving:glow'])
    assert.deepEqual(store.getState().appraiserRelationships.serena.discoveredPreferenceIds, ['material:star', 'engraving:glow'])
    assert.equal(store.getState().appraiserRelationships.serena.affinity, gain)
    assert.equal(store.getState().acknowledgeAppraiserPreferences('edwin').ok, true)
    assert.equal(hasUnreadPreferences(store.getState().appraiserRelationships.edwin), false)
    assert.equal(hasUnreadPreferences(store.getState().appraiserRelationships.serena), true)
    store.getState().addCoins(1)
    store.getState().refillAuctionTickets()
    const profiles = store.getState().appraiserRelationships
    assert.deepEqual(JSON.parse(saved.get(key)).appraiserRelationships, profiles)
    const { store: restored } = await reload()
    assert.deepEqual(restored.getState().appraiserRelationships, profiles)
    assert.deepEqual(restored.getState().stoneAppraisals, store.getState().stoneAppraisals)
    assert.deepEqual(restored.getState().craftedItems, store.getState().craftedItems)
  })
})

test('preference update resets old relationships once without changing existing items or appraisals', async () => {
  const oldRelationship = { affinity: 12, stage: 'awkward', discoveredPreferenceIds: ['engraving:glow'], seenPreferenceIds: [] }
  const oldStone = stone(id(1), { frame: 'classic' })
  await withStore({
    appraiserRelationshipsVersion: 1,
    appraiserRelationships: { serena: oldRelationship, edwin: oldRelationship },
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: oldStone },
    stoneAppraisals: { [id(1)]: completed() }, coins: 321,
  }, async ({ store, reload, saved }) => {
    assert.equal(store.getState().appraiserRelationships.serena.affinity, 0)
    assert.deepEqual(store.getState().appraiserRelationships.edwin.discoveredPreferenceIds, [])
    assert.equal(store.getState().coins, 321)
    assert.equal(store.getState().inventory[id(1)], 1)
    assert.deepEqual(store.getState().craftedItems[id(1)], { ...oldStone, glowType: null })
    assert.deepEqual(store.getState().stoneAppraisals[id(1)], completed())
    assert.equal(JSON.parse(saved.get(key)).appraiserRelationshipsVersion, 2)
    assert.equal(store.getState().talkToAppraiser('serena').ok, true)
    const restored = (await reload()).store
    assert.equal(restored.getState().appraiserRelationships.serena.affinity, 0.1)
    assert.deepEqual(restored.getState().stoneAppraisals[id(1)], completed())
  })
})

test('matched ornaments reveal themselves and matching materials, with bonus saved on reload', async () => {
  const decorated = {
    ...board, version: 6, size: 4, leaderShape: 'corner',
    openCells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
    ornamentMark: { kind: 'shell', position: [1, 1] }, ornament: 'shell',
  }
  await withStore({
    buyerId: 'serena', inventory: { [id(1)]: 1 },
    craftedItems: { [id(1)]: stone(id(1), { runeBoard: decorated }) },
  }, async ({ store, reload, vite }) => {
    store.getState().startStoneAppraisal(id(1))
    store.getState().startStoneAppraisalClock(id(1))
    const result = store.getState().completeStoneAppraisal(id(1), 'ornament')
    assert.deepEqual(result.discoveries.map(entry => entry.preferenceId), ['material:star', 'ornament:shell'])
    assert.equal(store.getState().appraiserRelationships.serena.affinity, 10)
    assert.equal(store.getState().stoneAppraisals[id(1)].bonusFeature, 'ornament')
    const restored = (await reload()).store
    assert.deepEqual(restored.getState().appraiserRelationships, store.getState().appraiserRelationships)
    assert.deepEqual(restored.getState().stoneAppraisals[id(1)], store.getState().stoneAppraisals[id(1)])
    const { getAppraisalBonusLabel } = await vite.ssrLoadModule('/src/data/trade.ts')
    assert.equal(getAppraisalBonusLabel(restored.getState().craftedItems[id(1)], restored.getState().stoneAppraisals[id(1)]), '자개 조개 장식 감정 보너스')
  })
})

test('multiple matching materials unlock once, and unselected features remain hidden', async () => {
  await withStore({}, async ({ vite }) => {
    const { createAppraiserRelationships, discoverAppraiserPreference, getAppraiserPreferences } =
      await vite.ssrLoadModule('/src/data/appraiserRelationships.ts')
    for (const buyer of ['serena', 'edwin']) {
      const entries = getAppraiserPreferences(buyer)
      assert.deepEqual(['material', 'frame', 'engraving', 'ornament'].map(feature => entries.filter(entry => entry.feature === feature).length), [3, 1, 2, 2])
    }
    const item = stone('example', {
      craftedMaterialIds: ['soil', 'ether', 'gem'], frame: 'classic',
      runeBoard: { ...board, effects: ['ward'], ornament: 'feather' },
    })
    const first = discoverAppraiserPreference(createAppraiserRelationships(), 'edwin', item, 'frame')
    assert.deepEqual(first.discoveries.map(entry => entry.preferenceId), ['material:soil', 'material:ether', 'material:gem', 'frame:classic'])
    assert.equal(first.records.edwin.affinity, 20)
    assert.deepEqual(first.records.serena, createAppraiserRelationships().serena)
    assert.deepEqual(discoverAppraiserPreference(first.records, 'edwin', item, 'frame').discoveries, [])
    const second = discoverAppraiserPreference(first.records, 'edwin', item, 'ornament')
    assert.deepEqual(second.discoveries.map(entry => entry.preferenceId), ['ornament:feather'])
    assert.equal(second.records.edwin.affinity, 25)
    assert.ok(!second.records.edwin.discoveredPreferenceIds.includes('engraving:ward'))
  })
})

test('preference and affinity updates roll back with failed appraisal or acknowledgement saves', async () => {
  await withStore({
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1), { frame: 'classic' }) },
  }, async ({ store, fail, saved, reload }) => {
    store.getState().startStoneAppraisal(id(1))
    store.getState().startStoneAppraisalClock(id(1))
    const previous = saved.get(key)
    const relationships = structuredClone(store.getState().appraiserRelationships)
    fail(true)
    assert.equal(store.getState().completeStoneAppraisal(id(1), 'frame').reason, 'storage')
    assert.equal(store.getState().stoneAppraisals[id(1)].status, 'pending')
    assert.deepEqual(store.getState().appraiserRelationships, relationships)
    assert.equal(saved.get(key), previous)
    fail(false)
    assert.equal(store.getState().completeStoneAppraisal(id(1), 'frame').discoveries.length, 2)
    const unread = structuredClone(store.getState().appraiserRelationships)
    fail(true)
    assert.equal(store.getState().acknowledgeAppraiserPreferences('edwin').reason, 'storage')
    assert.deepEqual(store.getState().appraiserRelationships, unread)
    fail(false)
    assert.equal(store.getState().acknowledgeAppraiserPreferences('edwin').ok, true)
    assert.equal(store.getState().appraiserRelationships.edwin.affinity, unread.edwin.affinity)
    assert.deepEqual(store.getState().appraiserRelationships.edwin.seenPreferenceIds, ['material:soil', 'frame:classic'])
    const { store: restored } = await reload()
    assert.deepEqual(restored.getState().appraiserRelationships, store.getState().appraiserRelationships)
  })
})

test('placing stones, wrong features and expired choices never discover preferences', async () => {
  await withStore({
    inventory: Object.fromEntries([1, 2, 3].map(index => [id(index), 1])),
    craftedItems: Object.fromEntries([1, 2, 3].map(index => [id(index), stone(id(index), {
      frame: index === 1 ? 'rounded' : 'classic', runeBoard: board,
    })])),
  }, async ({ store, vite }) => {
    const { createAppraiserRelationships } = await vite.ssrLoadModule('/src/data/appraiserRelationships.ts')
    store.getState().setTradeItemId(id(1))
    assert.deepEqual(store.getState().appraiserRelationships, createAppraiserRelationships())
    for (const index of [1, 2, 3]) {
      store.getState().startStoneAppraisal(id(index))
      store.getState().startStoneAppraisalClock(id(index))
    }
    assert.equal(store.getState().completeStoneAppraisal(id(1), 'frame').ok, true)
    assert.equal(store.getState().completeStoneAppraisal(id(2), 'engraving').ok, true)
    const now = Date.now
    try {
      Date.now = () => store.getState().stoneAppraisals[id(3)].deadline
      assert.equal(store.getState().completeStoneAppraisal(id(3), 'frame').ok, true)
    } finally { Date.now = now }
    assert.equal(store.getState().stoneAppraisals[id(3)].outcome, 'timeout')
    assert.deepEqual(store.getState().appraiserRelationships, createAppraiserRelationships())
  })
})

test('relationship clues reveal only discovered preferences and reflect the actual stone', async () => {
  await withStore({}, async ({ vite }) => {
    const { createAppraiserRelationships, getAppraiserClue, getAppraiserHeartCount, getRelationshipStage, APPRAISER_RELATIONSHIP_SETTINGS, parseAppraiserRelationships } =
      await vite.ssrLoadModule('/src/data/appraiserRelationships.ts')
    const fresh = createAppraiserRelationships()
    assert.equal(getAppraiserHeartCount(0), 0)
    assert.equal(getAppraiserHeartCount(33.25), 0)
    assert.equal(getAppraiserHeartCount(100 / 3), 1)
    assert.equal(getAppraiserHeartCount(50), 1)
    assert.equal(getAppraiserHeartCount(200 / 3), 2)
    assert.equal(getAppraiserHeartCount(100), 3)
    const square = stone('square', { frame: 'rounded' })
    const hex = stone('hex', { frame: 'classic' })
    assert.match(getAppraiserClue('edwin', fresh.edwin, hex), /틀의 마감/)
    for (const stage of APPRAISER_RELATIONSHIP_SETTINGS.stages.slice(1)) {
      const record = { ...fresh.edwin, affinity: stage.minimum, stage: stage.id }
      assert.equal(getRelationshipStage(stage.minimum).id, stage.id)
      assert.notEqual(getRelationshipStage(stage.minimum - 1).id, stage.id)
      assert.doesNotMatch(getAppraiserClue('edwin', record, hex), /육각형|좋아|찾던/)
      assert.doesNotMatch(getAppraiserClue('serena', record, { ...square, runeBoard: { effects: ['glow', 'stable'] } }), /광채|안정|좋아|찾던/)
      const edwinKnown = { ...record, discoveredPreferenceIds: ['frame:classic'] }
      assert.match(getAppraiserClue('edwin', edwinKnown, hex), /육각형 틀이군요/)
      assert.match(getAppraiserClue('edwin', edwinKnown, square), /이 마법석의 사각형 틀/)
      assert.doesNotMatch(getAppraiserClue('edwin', edwinKnown, square), /육각형 틀이군요/)
      const glowKnown = { ...record, discoveredPreferenceIds: ['engraving:glow'] }
      assert.match(getAppraiserClue('serena', glowKnown, square), /광채 각인이 없네요/)
      assert.match(getAppraiserClue('serena', glowKnown, { ...square, runeBoard: { effects: ['glow'] } }), /광채 각인이 있군요/)
      assert.doesNotMatch(getAppraiserClue('serena', glowKnown, { ...square, runeBoard: { effects: ['stable'] } }), /안정/)
      const stableKnown = { ...record, discoveredPreferenceIds: ['engraving:stable'] }
      assert.match(getAppraiserClue('serena', stableKnown, { ...square, runeBoard: { effects: ['glow', 'stable'] } }), /안정 각인이 있군요/)
      assert.doesNotMatch(getAppraiserClue('serena', stableKnown, { ...square, runeBoard: { effects: ['glow'] } }), /광채/)
    }
    assert.doesNotMatch(getAppraiserClue('serena', fresh.serena, square), /광채 각인이 있/)
    const sanitized = parseAppraiserRelationships({ edwin: {
      affinity: 10, stage: 'regular', discoveredPreferenceIds: ['frame:classic', 'frame:classic', 'fake'],
      seenPreferenceIds: ['fake', 'frame:classic'],
    } })
    assert.equal(sanitized.edwin.stage, getRelationshipStage(10).id)
    assert.deepEqual(sanitized.edwin.discoveredPreferenceIds, ['frame:classic'])
    assert.deepEqual(sanitized.edwin.seenPreferenceIds, ['frame:classic'])
    assert.deepEqual(sanitized.serena, fresh.serena)
    const fractional = parseAppraiserRelationships({ serena: {
      affinity: 10.25, stage: 'firstMeeting', discoveredPreferenceIds: ['engraving:glow'], seenPreferenceIds: ['engraving:glow'],
    } })
    assert.equal(fractional.serena.affinity, 10.25)
    assert.equal(fractional.serena.stage, 'awkward')
    assert.deepEqual(fractional.serena.discoveredPreferenceIds, ['engraving:glow'])
    assert.deepEqual(fractional.serena.seenPreferenceIds, ['engraving:glow'])
  })
})

test('people codex lists appraisers and flags only their unread records', async () => {
  await withStore({ appraiserRelationships: {
    serena: { affinity: 10, stage: 'familiar', discoveredPreferenceIds: ['engraving:glow'], seenPreferenceIds: [] },
    edwin: { affinity: 10, stage: 'familiar', discoveredPreferenceIds: ['frame:classic'], seenPreferenceIds: ['frame:classic'] },
  } }, async ({ store, vite }) => {
    store.getState().setBookTab('감정사')
    store.getState().openAppraiserDetail('edwin')
    assert.equal(store.getState().screen, 'spiritDetail')
    assert.equal(store.getState().bookTab, '감정사')
    assert.equal(store.getState().selectedAppraiserId, 'edwin')
    store.getInitialState().bookTab = '감정사'
    const { default: PeopleCodex } = await vite.ssrLoadModule('/src/components/PeopleCodex.tsx')
    const html = renderToStaticMarkup(React.createElement(PeopleCodex))
    assert.match(html, /세레나 상세 · 새 기록/)
    assert.match(html, /에드윈 상세"/)
    assert.doesNotMatch(html, /에드윈 상세 · 새 기록/)
    assert.match(html, /grid-cols-3/)
    assert.equal((html.match(/assets\/codex\/card_common\.png/g) ?? []).length, 2)
    assert.doesNotMatch(html, /card_common_auction\.png/)
    assert.equal((html.match(/aria-label="호감도 0 \/ 3, 10%"/g) ?? []).length, 2)
    assert.doesNotMatch(html, /appraiser-affinity-percent/)
    assert.match(html, /appraiser-idle-sprite is-serena/)
    assert.match(html, /appraiser-idle-sprite is-edwin/)
    assert.equal((html.match(/aria-label="새 기록"/g) ?? []).length, 1)
    assert.match(html, /appraiser_idle.png/)
    assert.match(html, /appraiser2_idle.png/)
  })
})

test('people codex opens on all people and retains its filter when returning from a detail', async () => {
  await withStore({}, async ({ store, vite }) => {
    const { default: BookScreen } = await vite.ssrLoadModule('/src/components/BookScreen.tsx')
    store.getState().setScreen('main')
    store.getState().setScreen('book')
    const html = renderToStaticMarkup(React.createElement(BookScreen))
    assert.match(html, /aria-pressed="true"[^>]*>전체\(11\)/)
    assert.match(html, /aria-pressed="false"[^>]*>감정사\(2\)/)
    assert.match(html, /aria-pressed="false"[^>]*>입찰자\(8\)/)
    assert.equal((html.match(/assets\/codex\/card_common\.png/g) ?? []).length, 2)
    assert.equal((html.match(/assets\/codex\/card_common_auction\.png/g) ?? []).length, 8)
    assert.equal((html.match(/assets\/codex\/card_common_etc\.png/g) ?? []).length, 1)
    assert.match(html, /세레나 상세/)
    assert.match(html, /에드윈 상세/)
    assert.match(html, /미라 상세/)
    assert.match(html, /사일러스 상세/)
    assert.doesNotMatch(html, /정령 도감|미발견 슬롯/)

    store.getState().setBookTab('감정사')
    store.getState().openAppraiserDetail('edwin')
    store.getState().setScreen('book')
    assert.equal(store.getState().bookTab, '감정사')
    store.getState().setScreen('main')
    store.getState().setScreen('book')
    assert.equal(store.getState().bookTab, '전체')
  })
})

test('bidder profiles have independent preferences and render in the people codex', async () => {
await withStore({}, async ({ store, vite }) => {
  const { BIDDER_IDS, BIDDER_PROFILES } = await vite.ssrLoadModule('/src/data/bidderProfiles.ts')
  const { getPersonPreferences, discoverBidderPreferences, createAppraiserRelationships } =
    await vite.ssrLoadModule('/src/data/appraiserRelationships.ts')
  const { TRADE_SETTINGS } = await vite.ssrLoadModule('/src/data/trade.ts')
  assert.deepEqual([...BIDDER_IDS].sort(), TRADE_SETTINGS.participants.map(person => person.id).sort())
  for (const bidder of BIDDER_IDS) {
    const entries = getPersonPreferences(bidder)
    assert.deepEqual(['material', 'frame', 'engraving', 'ornament', 'powder'].map(feature => entries.filter(entry => entry.feature === feature).length), [3, 1, 2, 2, 1])
    assert.equal(new Set(entries.map(entry => entry.id)).size, 9)
    assert.ok(BIDDER_PROFILES[bidder].introduction)
  }
  const item = stone(id(1), { craftedMaterialIds: ['soil', 'star', 'wind'], frame: 'rounded',
    runeBoard: { ...board, effects: ['stable'], ornament: 'vine' } })
  const fresh = createAppraiserRelationships()
  assert.deepEqual(discoverBidderPreferences(fresh, 'square', item, () => .999).records.square.discoveredPreferenceIds, ['ornament:vine'])
  let result = discoverBidderPreferences(fresh, 'square', item, () => 0)
  assert.deepEqual(result.records.square.discoveredPreferenceIds, ['material:soil'])
  assert.equal(result.records.square.affinity, 5)
  for (const preference of ['frame:rounded', 'engraving:stable', 'ornament:vine']) {
    result = discoverBidderPreferences(result.records, 'square', item, () => 0)
    assert.deepEqual(result.discoveries.map(entry => entry.id), [preference])
  }
  assert.equal(result.records.square.affinity, 20)
  assert.deepEqual(discoverBidderPreferences(result.records, 'square', item).discoveries, [])
  assert.equal(result.records.heart.affinity, 0)

  store.getInitialState().bookTab = '입찰자'
  const { default: PeopleCodex } = await vite.ssrLoadModule('/src/components/PeopleCodex.tsx')
  const list = renderToStaticMarkup(React.createElement(PeopleCodex))
  assert.match(list, /미라 상세/)
  assert.match(list, /class="people-codex-bidder"><span aria-hidden="true" data-bidder-id="heart" class="bidder-idle-sprite bidder-profile-sprite"/)
  assert.match(list, /mira\.png/)
  assert.equal((list.match(/assets\/codex\/card_common_auction\.png/g) ?? []).length, 8)
  assert.doesNotMatch(list, /assets\/codex\/card_common\.png/)
  assert.doesNotMatch(list, /세레나 상세/)
  const { AppraiserDetailScreen } = await vite.ssrLoadModule('/src/components/SpiritDetailScreen.tsx')
  const detail = renderToStaticMarkup(React.createElement(AppraiserDetailScreen, { buyer: 'heart' }))
  assert.match(detail, /data-bidder-id="heart" class="bidder-idle-sprite h-full w-full"/)
  assert.match(detail, /mira\.png/)
  assert.match(detail, /직업: 입찰자/)
  assert.equal((detail.match(/aria-label="아직 발견하지 못한 취향"/g) ?? []).length, 9)
  })
})

test('bidder conversations have separate daily limits and preserve existing appraiser records', async () => {
const serena = { affinity: 10, stage: 'awkward', discoveredPreferenceIds: ['engraving:glow'], seenPreferenceIds: [] }
await withStore({ coins: 100, appraiserRelationships: { serena } }, async ({ store, reload, fail }) => {
  for (let i = 0; i < 3; i++) assert.equal(store.getState().talkToAppraiser('heart').ok, true)
  assert.deepEqual(store.getState().talkToAppraiser('heart'), { ok: false, reason: 'limit' })
  assert.equal(store.getState().talkToAppraiser('glow').ok, true)
  const before = structuredClone(store.getState().appraiserRelationships)
  fail(true)
  assert.deepEqual(store.getState().talkToAppraiser('glow'), { ok: false, reason: 'storage' })
  assert.deepEqual(store.getState().appraiserRelationships, before)
  fail(false)
  const restored = (await reload()).store.getState()
  assert.deepEqual(restored.appraiserRelationships.serena, serena)
  assert.equal(restored.appraiserRelationships.heart.affinity, 0.3)
  assert.equal(restored.appraiserRelationships.glow.affinity, 0.1)
  assert.equal(restored.appraiserConversations.counts.heart, 3)
  assert.equal(restored.appraiserConversations.counts.glow, 1)
})
})

test('appraiser codex detail uses idle portrait and heart relationship status', async () => {
  await withStore({ appraiserRelationships: {
    serena: { affinity: 20, stage: 'familiar', discoveredPreferenceIds: ['engraving:glow'], seenPreferenceIds: ['engraving:glow'] },
    edwin: { affinity: 10, stage: 'awkward', discoveredPreferenceIds: [], seenPreferenceIds: [] },
  } }, async ({ store, vite }) => {
    store.getState().openAppraiserDetail('edwin')
    const { AppraiserDetailScreen } = await vite.ssrLoadModule('/src/components/SpiritDetailScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(AppraiserDetailScreen, { buyer: 'edwin' }))
    assert.match(html, /appraiser2_idle\.png/)
    assert.match(html, /appraiser-idle-sprite is-edwin/)
    assert.match(html, /호감도 0 \/ 3, 10%/)
    assert.match(html, /aria-label="직업: 감정사">감정사/)
    assert.match(html, /말풍선 소통 \(0\/3\)/)
    assert.match(html, /관계 단계: 어색함/)
    assert.ok(html.indexOf('관계 단계: 어색함') < html.indexOf('appraiser-idle-sprite is-edwin'))
    assert.doesNotMatch(html, /잘 모름|친숙함|단골/)
    assert.match(html, /마법석을 세심하게 살펴보는 감정사 에드윈입니다/)
    assert.match(html, /· 발견한 취향 ·/)
    assert.equal((html.match(/aria-label="아직 발견하지 못한 취향"/g) ?? []).length, 9)
    assert.match(html, /좋아하는 재료/)
    assert.match(html, /좋아하는 형태/)
    assert.match(html, /좋아하는 각인/)
    assert.match(html, /좋아하는 장식/)
    assert.match(html, /오늘 대화 \(0\/3\)/)
    assert.doesNotMatch(html, /오늘 남은 대화/)
    const serena = renderToStaticMarkup(React.createElement(AppraiserDetailScreen, { buyer: 'serena' }))
    assert.match(serena, /마법석을 차근차근 살펴보는 감정사 세레나예요/)
    assert.match(serena, /sale-rune-icon/)
    assert.equal((serena.match(/aria-label="아직 발견하지 못한 취향"/g) ?? []).length, 8)
  })
})

test('affinity percentage reflects the saved score and is capped at 100 for display', async () => {
  await withStore({}, async ({ vite }) => {
    const { default: AppraiserAffinityHearts } = await vite.ssrLoadModule('/src/components/AppraiserAffinityHearts.tsx')
    const html = renderToStaticMarkup(React.createElement(AppraiserAffinityHearts, { affinity: 7 }))
    assert.match(html, /호감도 0 \/ 3, 7%/)
    assert.match(html, />7%<\/span>/)
    const fractional = renderToStaticMarkup(React.createElement(AppraiserAffinityHearts, { affinity: 0.25 }))
    assert.match(fractional, /호감도 0 \/ 3, 0\.25%/)
    const maximum = renderToStaticMarkup(React.createElement(AppraiserAffinityHearts, { affinity: 105 }))
    assert.match(maximum, /호감도 3 \/ 3, 100%/)
    const partial = renderToStaticMarkup(React.createElement(AppraiserAffinityHearts, { affinity: 21 }))
    assert.match(partial, /호감도 0 \/ 3, 21%/)
    assert.match(partial, /clip-path:inset\(0 37% 0 0\)/)
    const half = renderToStaticMarkup(React.createElement(AppraiserAffinityHearts, { affinity: 50 }))
    assert.match(half, /호감도 1 \/ 3, 50%/)
    assert.match(half, /clip-path:inset\(0 50% 0 0\)/)
  })
})

test('codex reveals each preference with its icon while keeping the remaining slots hidden', async () => {
  const found = ['material:flower', 'frame:rounded', 'engraving:glow', 'ornament:shell']
  await withStore({ appraiserRelationships: {
    serena: { affinity: 20, stage: 'familiar', discoveredPreferenceIds: found, seenPreferenceIds: found },
  } }, async ({ vite }) => {
    const { AppraiserDetailScreen } = await vite.ssrLoadModule('/src/components/SpiritDetailScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(AppraiserDetailScreen, { buyer: 'serena' }))
    assert.equal((html.match(/aria-label="아직 발견하지 못한 취향"/g) ?? []).length, 5)
    assert.match(html, /it_flower\.png/)
    assert.match(html, /sale-frame-icon/)
    assert.match(html, /data-effect="glow"/)
    assert.match(html, /ornament_shell\.png/)
    assert.match(html, /자개 조개/)
    assert.doesNotMatch(html, /은빛 나비|사각형 틀 감정 보너스/)
  })
})

test('conversation uses each appraiser relationship stage without repeating today’s line index', async () => {
  await withStore({ coins: 100, appraiserRelationships: {
    serena: { affinity: 9.9, stage: 'firstMeeting', discoveredPreferenceIds: [], seenPreferenceIds: [] },
    edwin: { affinity: 20, stage: 'familiar', discoveredPreferenceIds: [], seenPreferenceIds: [] },
  } }, async ({ store, vite, reload }) => {
    const { APPRAISER_CONVERSATION_LINES } = await vite.ssrLoadModule('/src/data/appraiserConversations.ts')
    const originalRandom = Math.random
    Math.random = () => 0
    try {
      assert.equal(store.getState().talkToAppraiser('serena').line, APPRAISER_CONVERSATION_LINES.serena.firstMeeting[0])
      assert.equal(store.getState().talkToAppraiser('serena').line, APPRAISER_CONVERSATION_LINES.serena.awkward[1])
      assert.equal(store.getState().talkToAppraiser('edwin').line, APPRAISER_CONVERSATION_LINES.edwin.familiar[0])
    } finally { Math.random = originalRandom }
    const restored = (await reload()).store
    assert.deepEqual(restored.getState().appraiserConversations.usedLines.serena, [0, 1])
    assert.deepEqual(restored.getState().appraiserConversations.usedLines.edwin, [0])
    assert.equal(restored.getState().appraiserRelationships.serena.affinity, 10.1)
    assert.equal(restored.getState().appraiserRelationships.edwin.affinity, 20.1)
  })
})

test('person conversations cost 10 gold, keep separate daily limits, and persist atomically', async () => {
  await withStore({ coins: 100, mana: 2, manaUpdatedAt: 12345 }, async ({ store, reload, fail }) => {
    const originalRandom = Math.random
    const talk = buyer => {
      Math.random = () => 0
      try { return store.getState().talkToAppraiser(buyer) } finally { Math.random = originalRandom }
    }
    const first = talk('serena')
    const second = talk('serena')
    const third = talk('serena')
    assert.deepEqual([first.cost, second.cost, third.cost], [10, 10, 10])
    assert.equal(new Set([first.line, second.line, third.line]).size, 3)
    assert.deepEqual(talk('serena'), { ok: false, reason: 'limit' })
    assert.equal(talk('edwin').remaining, 2)
    assert.equal(store.getState().appraiserRelationships.serena.affinity, 0.3)
    assert.equal(store.getState().appraiserRelationships.edwin.affinity, 0.1)
    const beforeFailure = store.getState()
    fail(true)
    assert.deepEqual(talk('edwin'), { ok: false, reason: 'storage' })
    assert.equal(store.getState().coins, beforeFailure.coins)
    assert.deepEqual(store.getState().appraiserConversations, beforeFailure.appraiserConversations)
    assert.deepEqual(store.getState().appraiserRelationships, beforeFailure.appraiserRelationships)
    fail(false)

    const restored = (await reload()).store
    assert.equal(restored.getState().appraiserConversations.counts.serena, 3)
    assert.equal(restored.getState().appraiserConversations.counts.edwin, 1)
    assert.equal(restored.getState().appraiserRelationships.serena.affinity, 0.3)
    assert.equal(restored.getState().appraiserRelationships.edwin.affinity, 0.1)
    assert.deepEqual(restored.getState().talkToAppraiser('serena'), { ok: false, reason: 'limit' })
    assert.equal(restored.getState().coins, 60)
    assert.equal(restored.getState().mana, 2)
    assert.equal(restored.getState().expInLevel, 0)
    restored.setState({ appraiserConversations: { dayKey: '2000-01-01', counts: { serena: 3 }, usedLines: {} } })
    assert.equal(restored.getState().talkToAppraiser('serena').remaining, 2)
    assert.equal(restored.getState().appraiserConversations.counts.edwin, undefined)
  })
})

test('a conversation requires the full cost and does not change anything when funds are insufficient', async () => {
  await withStore({ coins: 10, mana: 2 }, async ({ store, reload, saved }) => {
    assert.equal(store.getState().talkToAppraiser('heart').cost, 10)
    assert.equal(store.getState().coins, 0)
    const before = structuredClone({
      relationships: store.getState().appraiserRelationships,
      conversations: store.getState().appraiserConversations,
      mana: store.getState().mana, exp: store.getState().expInLevel,
    })
    const savedBefore = saved.get(key)
    for (const coins of [0, 9]) {
      store.setState({ coins })
      assert.deepEqual(store.getState().talkToAppraiser('edwin'), { ok: false, reason: 'insufficientCoins' })
      assert.equal(store.getState().coins, coins)
      assert.deepEqual(store.getState().appraiserRelationships, before.relationships)
      assert.deepEqual(store.getState().appraiserConversations, before.conversations)
      assert.equal(store.getState().mana, before.mana)
      assert.equal(store.getState().expInLevel, before.exp)
      assert.equal(saved.get(key), savedBefore)
    }
    const restored = (await reload()).store.getState()
    assert.equal(restored.coins, 0)
    assert.deepEqual(restored.appraiserConversations, before.conversations)
  })
})

test('a conversation increases only that appraiser affinity and updates the relationship stage', async () => {
  await withStore({ coins: 100, appraiserRelationships: {
    serena: { affinity: 9.9, stage: 'firstMeeting', discoveredPreferenceIds: [], seenPreferenceIds: [] },
    edwin: { affinity: 20, stage: 'familiar', discoveredPreferenceIds: [], seenPreferenceIds: [] },
  } }, async ({ store, reload, fail }) => {
    const before = structuredClone(store.getState().appraiserRelationships)
    fail(true)
    assert.deepEqual(store.getState().talkToAppraiser('serena'), { ok: false, reason: 'storage' })
    assert.deepEqual(store.getState().appraiserRelationships, before)
    fail(false)
    assert.equal(store.getState().talkToAppraiser('serena').ok, true)
    assert.equal(store.getState().appraiserRelationships.serena.affinity, 10)
    assert.equal(store.getState().appraiserRelationships.serena.stage, 'awkward')
    assert.deepEqual(store.getState().appraiserRelationships.edwin, before.edwin)
    const restored = (await reload()).store
    assert.equal(restored.getState().appraiserRelationships.serena.affinity, 10)
    assert.equal(restored.getState().appraiserRelationships.serena.stage, 'awkward')
    assert.deepEqual(restored.getState().appraiserRelationships.edwin, before.edwin)
  })
})

test('person conversations preserve pending level-up rewards and legacy mana across reloads', async () => {
  await withStore({ level: 1, expInLevel: 0, mana: 2, coins: 100 }, async ({ store, vite, saved, reload, fail }) => {
    const { EXP_TO_NEXT } = await vite.ssrLoadModule('/src/data/levels.ts')
    saved.set('spiria.mana', JSON.stringify({ mana: 4, manaUpdatedAt: 12345 }))
    const legacy = (await reload()).store
    assert.equal(legacy.getState().mana, 4)
    legacy.setState({ level: 1, expInLevel: EXP_TO_NEXT[1] - 1 })
    legacy.getState().gainExp(10)
    assert.equal(legacy.getState().level, 2)
    assert.equal(legacy.getState().pendingLevelUp.newLevel, 2)
    assert.equal(legacy.getState().talkToAppraiser('edwin').cost, 10)
    const restored = (await reload()).store
    assert.equal(restored.getState().level, 2)
    assert.equal(restored.getState().mana, 4)
    assert.equal(restored.getState().pendingLevelUp.newLevel, 2)
    const coins = restored.getState().coins
    const reward = restored.getState().pendingLevelUp.rewards.gold
    fail(true)
    assert.equal(restored.getState().claimPendingLevelUpRewards().ok, false)
    assert.equal(restored.getState().coins, coins)
    assert.equal(restored.getState().pendingLevelUp.newLevel, 2)
    fail(false)
    assert.equal(restored.getState().claimPendingLevelUpRewards().ok, true)
    const claimed = (await reload()).store
    assert.equal(claimed.getState().coins, coins + reward)
    assert.equal(claimed.getState().pendingLevelUp, null)
    assert.equal(claimed.getState().claimPendingLevelUpRewards().ok, true)
    assert.equal(claimed.getState().coins, coins + reward)
    assert.notEqual(store, legacy)
  })
})

test('ordinary experience still accumulates and combines pending level-up rewards', async () => {
  await withStore({ level: 1, expInLevel: 0 }, async ({ store, vite }) => {
    const { EXP_TO_NEXT } = await vite.ssrLoadModule('/src/data/levels.ts')
    const { getLevelUpRewardsForLevel } = await vite.ssrLoadModule('/src/data/economy.ts')
    for (const level of [2, 19, 20, 49, 50, 79, 80, 99]) {
      assert.deepEqual(getLevelUpRewardsForLevel(level), { gold: 10, mana: level % 2 === 0 ? 1 : 0 })
    }
    store.getState().gainExp(EXP_TO_NEXT[1] - 1)
    assert.equal(store.getState().level, 1)
    assert.equal(store.getState().pendingLevelUp, null)
    store.getState().gainExp(2)
    assert.equal(store.getState().level, 2)
    assert.equal(store.getState().expInLevel, 1)
    store.getState().gainExp(EXP_TO_NEXT[2])
    const pending = store.getState().pendingLevelUp
    assert.equal(store.getState().level, 3)
    assert.equal(pending.previousLevel, 1)
    assert.equal(pending.newLevel, 3)
    assert.equal(pending.rewards.gold, getLevelUpRewardsForLevel(2).gold + getLevelUpRewardsForLevel(3).gold)
    assert.equal(pending.rewards.mana, getLevelUpRewardsForLevel(2).mana + getLevelUpRewardsForLevel(3).mana)
    assert.equal(pending.rewards.gold, 20)
    assert.equal(pending.rewards.mana, 1)
    store.setState({ level: 99, expInLevel: 0 })
    store.getState().gainExp(10)
    assert.equal(store.getState().level, 99)
    assert.equal(store.getState().expInLevel, 0)
  })

  test('already saved level-up rewards are not reduced retroactively', async () => {
    const pendingLevelUp = { previousLevel: 1, newLevel: 2, title: '초보', titleChanged: false,
      popupKey: '1-2', rewards: { gold: 100, mana: 2, unlockedRegions: [] } }
    await withStore({ level: 2, mana: 1, pendingLevelUp }, async ({ store, reload }) => {
      assert.deepEqual(store.getState().pendingLevelUp.rewards, { ...pendingLevelUp.rewards, newTitle: undefined })
      const coins = store.getState().coins
      assert.equal(store.getState().claimPendingLevelUpRewards().ok, true)
      assert.equal(store.getState().coins, coins + 100)
      assert.equal(store.getState().mana, 3)
      assert.equal((await reload()).store.getState().pendingLevelUp, null)
    })
  })
})

test('the clock starts after zoom completion and cannot restart on reselection or reload', async () => {
  const originalNow = Date.now
  let now = originalNow()
  Date.now = () => now
  try {
    await withStore({ inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1), { frame: 'classic' }) } },
      async ({ store, reload }) => {
        store.getState().startStoneAppraisal(id(1))
        now += 1000
        const { store: restored } = await reload()
        assert.equal(restored.getState().stoneAppraisals[id(1)].deadline, null)
        restored.getState().startStoneAppraisalClock(id(1))
        const deadline = restored.getState().stoneAppraisals[id(1)].deadline
        assert.equal(deadline, now + 8000)
        restored.setState({ buyerId: 'serena' })
        now += 5000
        restored.getState().startStoneAppraisal(id(1))
        restored.getState().startStoneAppraisalClock(id(1))
        assert.equal(restored.getState().stoneAppraisals[id(1)].deadline, deadline)
        assert.equal(restored.getState().stoneAppraisals[id(1)].buyerId, 'edwin')
        assert.equal(restored.getState().completeStoneAppraisal(id(1), null).reason, 'invalidPhase')
        now = deadline + 1
        const { store: expired } = await reload()
        assert.equal(expired.getState().completeStoneAppraisal(id(1), 'frame').ok, true)
        assert.equal(expired.getState().stoneAppraisals[id(1)].outcome, 'timeout')
        assert.equal(expired.getState().stoneAppraisals[id(1)].finalPrice, 80)
      })
  } finally { Date.now = originalNow }
})

test('unowned, reserved, unstarted and absent engraving targets cannot be appraised', async () => {
  await withStore({ inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) } }, async ({ store }) => {
    assert.equal(store.getState().startStoneAppraisal('missing').reason, 'notOwned')
    assert.equal(store.getState().completeStoneAppraisal(id(1), 'frame').reason, 'invalidPhase')
    store.getState().startStoneAppraisal(id(1))
    store.getState().startStoneAppraisalClock(id(1))
    assert.equal(store.getState().completeStoneAppraisal(id(1), 'engraving').reason, 'invalidFeature')
    assert.equal(store.getState().completeStoneAppraisal(id(1), 'unknown').reason, 'invalidFeature')
    store.setState({ auction: { ...auctionState(0), active: { itemId: id(1), status: 'pending' } } })
    assert.equal(store.getState().completeStoneAppraisal(id(1), 'frame').reason, 'locked')
    assert.equal(store.getState().startStoneAppraisal(id(1)).reason, 'locked')
  })
})

test('appraisal saves fail atomically and retry without consuming a stone or awarding gold', async () => {
  await withStore({ coins: 50, inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1), { frame: 'classic' }) } },
    async ({ store, fail, saved }) => {
      fail(true)
      assert.equal(store.getState().startStoneAppraisal(id(1)).reason, 'storage')
      assert.deepEqual(store.getState().stoneAppraisals, {})
      fail(false)
      store.getState().startStoneAppraisal(id(1))
      fail(true)
      assert.equal(store.getState().startStoneAppraisalClock(id(1)).reason, 'storage')
      assert.equal(store.getState().stoneAppraisals[id(1)].deadline, null)
      fail(false)
      store.getState().startStoneAppraisalClock(id(1))
      const before = saved.get(key)
      fail(true)
      assert.equal(store.getState().completeStoneAppraisal(id(1), 'frame').reason, 'storage')
      assert.equal(saved.get(key), before)
      assert.equal(store.getState().stoneAppraisals[id(1)].status, 'pending')
      fail(false)
      assert.equal(store.getState().completeStoneAppraisal(id(1), 'frame').ok, true)
      assert.equal(store.getState().stoneAppraisals[id(1)].finalPrice, 95)
      assert.equal(store.getState().inventory[id(1)], 1)
      assert.equal(store.getState().coins, 50)
    })
})

test('crafting switches the appraiser but preserves existing price tags and consumes one of each material', async () => {
  await withStore({
    buyerId: 'serena', inventory: { soil: 2, star: 2, wind: 2, [id(1)]: 1 },
    craftedItems: { [id(1)]: stone(id(1)) }, stoneAppraisals: { [id(1)]: completed() },
  }, async ({ store, reload }) => {
    const result = store.getState().craftItemFromMaterials(['soil', 'star', 'wind'], [40, 30, 30], image, 'soil', 300, board, 344)
    assert.equal(result.ok, true)
    assert.equal(store.getState().buyerId, 'edwin')
    assert.deepEqual(store.getState().stoneAppraisals[id(1)], completed())
    assert.equal(store.getState().stoneAppraisals[result.itemId], undefined)
    assert.deepEqual([store.getState().inventory.soil, store.getState().inventory.star, store.getState().inventory.wind], [1, 1, 1])
    const { store: restored } = await reload()
    assert.deepEqual(restored.getState().stoneAppraisals[id(1)], completed())
    assert.equal(restored.getState().inventory[result.itemId], 1)
  })
})

test('legacy items remain unappraised and retain assets, materials, frames, gold and tickets', async () => {
  await withStore({
    coins: 321, inventory: { soil: 4, [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1), { frame: 'circle', runeBoard: board }) },
    auction: auctionState(3), saleRejections: { dayKey: '2026-12-22', buyerId: 'edwin', itemIds: [id(1)] },
  }, async ({ store, saved }) => {
    assert.deepEqual(store.getState().stoneAppraisals, {})
    assert.equal(store.getState().startAuction(id(1)).reason, 'notAppraised')
    assert.equal(store.getState().startStoneAppraisal(id(1)).ok, true)
    assert.equal(store.getState().craftedItems[id(1)].liquidSnapshot, image)
    assert.equal(store.getState().craftedItems[id(1)].frame, 'circle')
    assert.equal(store.getState().craftedItems[id(1)].runeBoard.version, 3)
    assert.equal(store.getState().inventory.soil, 4)
    assert.equal(store.getState().coins, 321)
    assert.equal(JSON.parse(saved.get(key)).auction.tickets, 3)
  })
})

test('auction hides an empty price card and places the unappraised stone action in the lower controls', async () => {
  await withStore({}, async ({ vite }) => {
    const { default: Screen } = await vite.ssrLoadModule('/src/components/AuctionScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(Screen))
    assert.doesNotMatch(html, /auction-stage|가방에서 출품할 마법석을 골라 주세요|이 마법석 감정하기/)
    assert.match(html, /내 마법석 가방/)
  })
  await withStore({ inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) } }, async ({ store, vite }) => {
    store.getInitialState().tradeItemId = id(1)
    const { default: Screen } = await vite.ssrLoadModule('/src/components/AuctionScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(Screen))
    const card = html.match(/<section class="auction-stage[\s\S]*?<\/section>/)?.[0]
    const controls = html.match(/<section class="auction-controls"[\s\S]*?<\/section>/)?.[0]
    assert.ok(card)
    assert.doesNotMatch(card, /<button/)
    assert.ok(controls)
    assert.match(controls, /이 마법석 감정하기/)
    assert.doesNotMatch(html, /감정이 필요한 마법석이에요|aria-label="경매 시작, 경매권 1장 소모"/)
  })
})

test('each new bid plays one check and a random voice from the correct group, but unchanged or failed bids stay silent', async () => {
  await withStore({
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
    stoneAppraisals: { [id(1)]: completed(100) }, auction: auctionState(1),
  }, async ({ store, vite, fail }) => {
    const originalAudio = globalThis.Audio
    const originalRandom = Math.random
    const sounds = []
    globalThis.Audio = class {
      constructor(src) { this.src = src }
      play() { sounds.push(this.src.split('/').pop()); return Promise.resolve() }
    }
    try {
      const { playNewAuctionBidSounds } = await vite.ssrLoadModule('/src/components/AuctionScreen.tsx')
      playNewAuctionBidSounds(0)
      assert.deepEqual(sounds, [])
      assert.equal(store.getState().startAuction(id(1)).ok, true)
      const female = ['f-aha.mp3', 'f-huh.mp3', 'f-umm.mp3']
      const male = ['m-hmm.mp3', 'm-hmum.mp3', 'm-yep.mp3']
      const expected = [['heart', female], ['ward', female], ['square', female],
        ['magic', female], ['glow', male], ['epic', male], ['kian', male], ['silas', male]]
      for (const [participantId, voices] of expected) {
        for (const [random, index] of [[0, 0], [1 / 3 - Number.EPSILON, 0], [1 / 3, 1],
          [2 / 3 - Number.EPSILON, 1], [2 / 3, 2], [.999999, 2]]) {
          Math.random = () => random
          const auction = store.getState().auction
          store.setState({ auction: { ...auction, active: { ...auction.active,
            bids: [{ participantId, amount: 100 }],
          } } })
          playNewAuctionBidSounds(0)
          assert.deepEqual(sounds.splice(0), ['check.mp3', voices[index]])
          playNewAuctionBidSounds(1)
          assert.deepEqual(sounds, [])
        }
      }
      const count = store.getState().auction.active.bids.length
      fail(true)
      assert.equal(store.getState().advanceAuction().reason, 'storage')
      playNewAuctionBidSounds(count)
      assert.deepEqual(sounds, [])
    } finally {
      Math.random = originalRandom
      globalThis.Audio = originalAudio
    }
  })
})

test('unified auctions require one ticket and lock the opening and reserve to the final price tag', async () => {
  await withStore({
    coins: 10, inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
    stoneAppraisals: { [id(1)]: completed(100) },
  }, async ({ store, vite }) => {
    assert.equal(store.getState().startAuction(id(1)).reason, 'noTicket')
    assert.equal(store.getState().auction.active, null)
    store.getInitialState().tradeItemId = id(1)
    const { default: Screen } = await vite.ssrLoadModule('/src/components/AuctionScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(Screen))
    assert.match(html, /disabled="" aria-label="경매 시작, 경매권 1장 소모"/)
    assert.match(html, /class="auction-action auction-start trade-auction-button"[^>]*><span>경매 시작<\/span><img[^>]+ticket\.png"[^>]*\/><span>-1<\/span>/)
    assert.doesNotMatch(html, /aria-label="경매봉 치기"|role="tooltip"|auction-anvil|오른쪽 경매봉을 쳐서/)
    assert.doesNotMatch(html, /경매권이 부족합니다|경매권 1장이 필요해요/)
    assert.doesNotMatch(html, /기본 경매|특별 경매|낮게|높게|경매 종류|낙찰 기준가 설정/)
    store.setState({ auction: auctionState(1) })
    const random = Math.random
    try {
      Math.random = () => .99
      assert.equal(store.getState().startAuction(id(1)).ok, true)
    } finally { Math.random = random }
    assert.equal(store.getState().auction.active.appraisal, 100)
    assert.equal(store.getState().auction.active.opening, 100)
    assert.equal(store.getState().auction.active.minimum, 100)
    assert.equal(store.getState().auction.active.kind, undefined)
    assert.equal(store.getState().auction.active.ticketUsed, true)
    store.getInitialState().auction = store.getState().auction
    assert.match(renderToStaticMarkup(React.createElement(Screen)), /role="tooltip">입찰 중<\/span>/)
    store.getState().advanceAuction()
    assert.equal(store.getState().auction.active.bids[0].amount, 100)
    assert.equal(store.getState().settleAuction().reason, 'invalidPhase')
    const { hasPendingGuaranteedBidders } = await vite.ssrLoadModule('/src/data/trade.ts')
    while (hasPendingGuaranteedBidders(store.getState().auction.active)) store.getState().advanceAuction()
    assert.equal(store.getState().auction.tickets, 0)
    assert.equal(store.getState().coins, 10)
    assert.equal(store.getState().inventory[id(1)], 1)
    store.getInitialState().auction = store.getState().auction
    const live = renderToStaticMarkup(React.createElement(Screen))
    assert.match(live, /aria-label="경매봉 치기" aria-describedby="auction-hammer-tooltip"/)
    assert.match(live, /role="tooltip">낙찰<\/span>/)
    const leadingBidder = store.getState().auction.active.participants.find(p => p.id === store.getState().auction.active.bids.at(-1).participantId)
    const leaderMarkup = live.match(/class="auction-leader">([\s\S]*?)<\/strong>/)?.[1]
    assert.ok(leaderMarkup?.includes(`/assets/character/auction/${leadingBidder.portrait}`))
    assert.ok(leaderMarkup?.endsWith(`${leadingBidder.name}</span>`))
    assert.doesNotMatch(live, /auction-anvil|경매봉을 쳐서|낙찰 가능|auction-hammer-warning/)
    const currentPrice = store.getState().auction.active.bids.at(-1).amount
    for (const [minimum, outcome] of [[currentPrice - 1, '낙찰'], [currentPrice, '낙찰'], [currentPrice + 1, '유찰']]) {
      const current = store.getState().auction
      store.getInitialState().auction = { ...current, active: { ...current.active, minimum } }
      assert.ok(renderToStaticMarkup(React.createElement(Screen)).includes(`role="tooltip">${outcome}</span>`))
    }
    assert.doesNotMatch(live, /sale-price-breakdown|sale-offer-label|auction-gauge-labels|시작가/)
    assert.match(live, /입찰자별 호가와 낙찰 기준선/)
    assert.match(live, /낙찰 기준/)
    assert.match(live, /class="auction-threshold" style="left:14%"/)
    assert.equal(store.getState().settleAuction().ok, true)
    store.getInitialState().auction = store.getState().auction
    const settled = renderToStaticMarkup(React.createElement(Screen))
    assert.doesNotMatch(settled, /aria-label="경매봉 치기"|role="tooltip"|aria-describedby="auction-hammer-tooltip"|auction-result|>낙찰가|획득/)
    assert.match(settled, /내 최고 낙찰가/)
    assert.doesNotMatch(settled, /확인하고 새 경매 열기/)
  })
})

const legacyStock = (materials = ['flower', 'fire', 'star'], startedAt = Date.now()) => ({
  cycleStartedAt: startedAt, cycleEndsAt: startedAt + 20 * 60 * 1000, refreshUsedCount: 1,
  offers: materials.map((receiveItemId, i) => ({
    id: `material-${i + 1}`, kind: 'material', receiveItemId, receiveAmount: 5, costCoins: 45, purchased: i === 0,
  })),
})

test('exchange migrates legacy stock to two-item packs, six hours and a ticket without resetting purchases', async () => {
  for (const [materials, costs] of [[['flower', 'fire', 'star'], [60, 70, 80]], [['magic', 'leaf', 'water'], [90, 60, 70]]]) {
    const legacy = legacyStock(materials)
    await withStore({ coins: 777, auction: auctionState(3), inventory: { soil: 8 } }, async ({ store, reload, saved, vite }) => {
      const state = store.getState()
      assert.deepEqual(state.exchange.offers.filter(o => o.kind === 'material').map(o => [o.receiveAmount, o.costCoins]), costs.map(cost => [2, cost]))
      assert.equal(state.exchange.cycleEndsAt, legacy.cycleStartedAt + 6 * 60 * 60 * 1000)
      assert.equal(state.exchange.refreshUsedCount, 1)
      assert.equal(state.exchange.offers[0].purchased, true)
      assert.equal(state.ensureExchangeCycle().ok, true)
      assert.deepEqual(JSON.parse(saved.get(key)).exchange, store.getState().exchange)
      const { store: restored } = await reload()
      assert.deepEqual(restored.getState().exchange, store.getState().exchange)
      assert.equal(restored.getState().coins, 777)
      assert.equal(restored.getState().auction.tickets, 3)
      assert.equal(restored.getState().inventory.soil, 8)
      const { default: Screen } = await vite.ssrLoadModule('/src/components/ExchangeScreen.tsx')
      const html = renderToStaticMarkup(React.createElement(Screen))
      assert.match(html, /오늘의 물물 교환/)
      assert.match(html, /내 가방/)
      assert.doesNotMatch(html, /골드에 교환|다음 교체까지 \(6시간\)/)
    }, legacy)
  }
})

test('exchange purchases persist gold, materials, ticket count and sold stock together and restock at 100/200/300', async () => {
  await withStore({
    coins: 2000, auction: auctionState(2), inventory: { soil: 8, [id(1)]: 1 },
    craftedItems: { [id(1)]: stone(id(1)) }, stoneAppraisals: { [id(1)]: completed() },
  }, async ({ store, reload }) => {
    assert.equal(store.getState().ensureExchangeCycle().ok, true)
    const before = store.getState()
    assert.deepEqual((await reload()).store.getState().exchange, before.exchange)
    const material = before.exchange.offers.find(o => o.kind === 'material')
    assert.equal(before.buyExchangeOffer(material.id).ok, true)
    assert.equal(store.getState().inventory[material.receiveItemId], (before.inventory[material.receiveItemId] ?? 0) + 2)
    const ticket = store.getState().exchange.offers.find(o => o.kind === 'auctionTicket')
    assert.equal(store.getState().buyExchangeOffer(ticket.id).ok, true)
    assert.equal(store.getState().buyExchangeOffer(ticket.id).reason, 'alreadyPurchased')
    assert.equal(store.getState().auction.tickets, 3)
    assert.equal(store.getState().coins, 1900 - material.costCoins)
    assert.equal(store.getState().inventory.auction_ticket, undefined)
    let restored = (await reload()).store
    assert.equal(restored.getState().auction.tickets, 3)
    assert.equal(restored.getState().exchange.offers.find(o => o.kind === 'auctionTicket').purchased, true)
    assert.deepEqual(restored.getState().craftedItems, before.craftedItems)
    assert.deepEqual(restored.getState().stoneAppraisals, before.stoneAppraisals)
    for (const cost of [100, 200, 300]) {
      const coins = restored.getState().coins
      assert.deepEqual(restored.getState().refreshExchangeOffers(), { ok: true, cost })
      assert.equal(restored.getState().coins, coins - cost)
      assert.equal(restored.getState().exchange.offers.find(o => o.kind === 'auctionTicket').purchased, false)
      assert.equal(restored.getState().buyExchangeOffer(ticket.id).ok, true)
      restored = (await reload()).store
    }
    assert.equal(restored.getState().auction.tickets, 6)
    assert.equal(restored.getState().refreshExchangeOffers().reason, 'limitReached')
  })
})

test('exchange rejects unaffordable purchases and leaves all balances and stock intact on save failures', async () => {
  await withStore({ coins: 99, auction: auctionState(2) }, async ({ store, fail, saved, reload }) => {
    assert.equal(store.getState().ensureExchangeCycle().ok, true)
    const ticket = store.getState().exchange.offers.find(o => o.kind === 'auctionTicket')
    assert.equal(store.getState().buyExchangeOffer(ticket.id).reason, 'insufficientCoins')
    store.getState().addCoins(901)
    const before = store.getState(), snapshot = saved.get(key)
    const material = before.exchange.offers.find(o => o.kind === 'material')
    fail(true)
    for (const action of [() => store.getState().buyExchangeOffer(ticket.id), () => store.getState().buyExchangeOffer(material.id), () => store.getState().refreshExchangeOffers()]) {
      assert.deepEqual(action(), { ok: false, reason: 'storage' })
      assert.equal(store.getState().coins, before.coins)
      assert.deepEqual(store.getState().inventory, before.inventory)
      assert.deepEqual(store.getState().auction, before.auction)
      assert.deepEqual(store.getState().exchange, before.exchange)
      assert.equal(saved.get(key), snapshot)
    }
    fail(false)
    assert.equal(store.getState().buyExchangeOffer(ticket.id).ok, true)
    assert.equal(store.getState().buyExchangeOffer(ticket.id).reason, 'alreadyPurchased')
    const { store: restored } = await reload()
    assert.equal(restored.getState().coins, 900)
    assert.equal(restored.getState().auction.tickets, 3)
  })
})

test('exchange preserves stock before six hours and refreshes expired stock for free without buying a stale offer', async () => {
  const startedAt = Date.now(), now = Date.now
  await withStore({ coins: 1000, auction: auctionState(2), exchange: legacyStock(undefined, startedAt) }, async ({ store, fail }) => {
    try {
      Date.now = () => startedAt + 6 * 60 * 60 * 1000 - 1
      const before = store.getState().exchange
      assert.equal(store.getState().ensureExchangeCycle().ok, true)
      assert.equal(store.getState().exchange, before)
      Date.now = () => startedAt + 6 * 60 * 60 * 1000
      fail(true)
      assert.equal(store.getState().ensureExchangeCycle().reason, 'storage')
      assert.equal(store.getState().exchange, before)
      fail(false)
      assert.equal(store.getState().buyExchangeOffer('auction-ticket').reason, 'notFound')
      assert.equal(store.getState().exchange.refreshUsedCount, 0)
      assert.equal(store.getState().exchange.offers.every(o => !o.purchased), true)
      assert.equal(store.getState().coins, 1000)
      assert.equal(store.getState().auction.tickets, 2)
      assert.equal(store.getState().buyExchangeOffer('auction-ticket').ok, true)
      Date.now = () => startedAt + 12 * 60 * 60 * 1000
      assert.deepEqual(store.getState().refreshExchangeOffers(), { ok: true, cost: 0 })
      assert.equal(store.getState().exchange.refreshUsedCount, 0)
      assert.equal(store.getState().coins, 900)
      assert.equal(store.getState().exchange.offers.every(o => !o.purchased), true)
    } finally { Date.now = now }
  })
})

test('level thresholds are raised by 20 percent and total experience matches level 99', async () => {
  await withStore({}, async ({ vite }) => {
    const { EXP_TO_NEXT } = await vite.ssrLoadModule('/src/data/levels.ts')
    const { TOTAL_EXP_TO_MAX } = await vite.ssrLoadModule('/src/data/constants.ts')
    assert.deepEqual([1, 10, 20, 30, 40, 50, 60, 70, 80, 90].map(level => EXP_TO_NEXT[level]),
      [36, 66, 108, 174, 252, 366, 540, 780, 1080, 1500])
    assert.equal(Object.values(EXP_TO_NEXT).reduce((total, amount) => total + amount, 0), TOTAL_EXP_TO_MAX)
  })
})

test('codex tabs no longer show unread markers', async () => {
  await withStore({ appraiserRelationships: {
    edwin: { affinity: 0, stage: 'firstMeeting', discoveredPreferenceIds: ['material:soil'], seenPreferenceIds: [] },
  } }, async ({ store, vite }) => {
    store.setState({ bookTab: '전체' })
    const { hasUnreadPreferences } = await vite.ssrLoadModule('/src/data/appraiserRelationships.ts')
    assert.equal(hasUnreadPreferences(store.getState().appraiserRelationships.edwin), true)
    const { default: BookScreen } = await vite.ssrLoadModule('/src/components/BookScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(BookScreen))
    const tabs = html.match(/<div class="mx-auto mt-\[20px\] mb-2 grid w-\[94%\] grid-cols-4 gap-1">[\s\S]*?<\/div>/)?.[0]
    assert.ok(tabs)
    assert.doesNotMatch(tabs, />N<\/span>/)
  })
})

test('auction starts charge one ticket only after a successful save and keep a single participant budget', async () => {
  await withStore({
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) }, auction: auctionState(1),
    stoneAppraisals: { [id(1)]: completed() },
  }, async ({ store, vite, fail }) => {
    fail(true)
    assert.equal(store.getState().startAuction(id(1)).reason, 'storage')
    assert.equal(store.getState().auction.tickets, 1)
    assert.equal(store.getState().auction.active, null)
    fail(false)
    assert.equal(store.getState().startAuction(id(1)).ok, true)
    assert.equal(store.getState().auction.tickets, 0)
    assert.equal(store.getState().startAuction(id(1)).reason, 'locked')
    const { TRADE_SETTINGS } = await vite.ssrLoadModule('/src/data/trade.ts')
    assert.deepEqual(store.getState().auction.active.participants.map(({ excitable, guaranteedBid, ...participant }) => participant), TRADE_SETTINGS.participants)
    assert.equal(store.getState().auction.tickets, 0)
  })
})

test('a reserved stone resumes after reload and settlement remains atomic and one-time', async () => {
  await withStore({
    coins: 50, inventory: { soil: 3, [id(1)]: 1, [id(2)]: 1 },
    craftedItems: { [id(1)]: stone(id(1), { rarity: 'epic', mixTenths: 300, targetMixTenths: 300 }), [id(2)]: stone(id(2)) },
    stoneAppraisals: { [id(1)]: completed(170), [id(2)]: completed() },
    auction: auctionState(1),
  }, async ({ store, reload, fail }) => {
    assert.equal(store.getState().startAuction(id(1)).ok, true)
    assert.equal(store.getState().startAuction(id(2)).reason, 'locked')
    assert.equal(store.getState().startStoneAppraisal(id(1)).reason, 'locked')
    fail(true)
    assert.equal(store.getState().advanceAuction().reason, 'storage')
    assert.equal(store.getState().auction.active.bids.length, 0)
    fail(false)
    for (let round = 0; round < 30 && store.getState().auction.active.phase === 'live'; round++) store.getState().advanceAuction()
    if ((store.getState().auction.active.bids.at(-1)?.amount ?? 0) < 170) {
      const active = store.getState().auction.active
      store.setState({ auction: { ...store.getState().auction, active: { ...active, phase: 'waiting',
        participants: [{ id: 'test', name: '입찰자', preference: '', kind: 'frame', value: 'rounded', baseMultiplier: 10, bonusMultiplier: 0 }] } } })
      const originalRandom = Math.random
      const randomValues = [0, 0]
      Math.random = () => randomValues.shift() ?? 0
      try { store.getState().callAuctionBid('reassure') } finally { Math.random = originalRandom }
    }
    const recorded = store.getState().auction.active
    assert.ok(recorded.bids.at(-1).amount >= 170)
    const { store: restored } = await reload()
    assert.deepEqual(restored.getState().auction.active, recorded)
    assert.equal(restored.getState().auction.tickets, 0)
    fail(true)
    assert.equal(restored.getState().settleAuction().reason, 'storage')
    assert.equal(restored.getState().coins, 50)
    assert.equal(restored.getState().inventory[id(1)], 1)
    fail(false)
    const total = 50 + recorded.bids.at(-1).amount
    assert.equal(restored.getState().settleAuction().ok, true)
    assert.equal(restored.getState().settleAuction().ok, true)
    assert.equal(restored.getState().coins, total)
    assert.equal(restored.getState().inventory[id(1)], 0)
    assert.equal(restored.getState().inventory[id(2)], 1)
    assert.equal(restored.getState().inventory.soil, 3)
    const { store: settled } = await reload()
    assert.equal(settled.getState().settleAuction().ok, true)
    assert.equal(settled.getState().coins, total)
    assert.deepEqual(settled.getState().stoneAppraisals[id(2)], completed())
  })
})

test('auction settlement saves only the winning bidder discoveries atomically and never rewards them twice', async () => {
  const serena = { affinity: 10, stage: 'awkward', discoveredPreferenceIds: ['engraving:glow'], seenPreferenceIds: [] }
  await withStore({
    coins: 50, inventory: { [id(1)]: 1, [id(2)]: 1 },
    craftedItems: { [id(1)]: stone(id(1)), [id(2)]: stone(id(2)) },
    stoneAppraisals: { [id(1)]: completed(), [id(2)]: completed() }, auction: auctionState(2),
    appraiserRelationships: { serena },
  }, async ({ store, reload, fail, saved }) => {
    assert.equal(store.getState().startAuction(id(1)).ok, true)
    const auction = store.getState().auction
    store.setState({ auction: { ...auction, active: { ...auction.active,
      participants: auction.active.participants.map(({ guaranteedBid, ...person }) => person),
      bids: [{ participantId: 'square', amount: 80 }] } } })
    const before = structuredClone(store.getState().appraiserRelationships)
    const savedBefore = saved.get(key)
    fail(true)
    assert.equal(store.getState().settleAuction().reason, 'storage')
    assert.deepEqual(store.getState().appraiserRelationships, before)
    assert.equal(store.getState().coins, 50)
    assert.equal(store.getState().inventory[id(1)], 1)
    assert.equal(saved.get(key), savedBefore)
    fail(false)
    const result = store.getState().settleAuction()
    assert.equal(result.bidderDiscoveries.length, 1)
    assert.ok(['흙 재료', '사각형 틀'].includes(result.bidderDiscoveries[0]))
    assert.equal(store.getState().appraiserRelationships.square.affinity, 5)
    assert.equal(store.getState().appraiserRelationships.heart.affinity, 0)
    assert.deepEqual(store.getState().appraiserRelationships.serena, serena)
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().appraiserRelationships.square.affinity, 5)
    const restored = (await reload()).store
    assert.equal(restored.getState().appraiserRelationships.square.discoveredPreferenceIds.length, 1)
    assert.deepEqual(restored.getState().appraiserRelationships.serena, serena)
    assert.equal(restored.getState().settleAuction().ok, true)
    assert.equal(restored.getState().dismissAuction().ok, true)
    assert.equal(restored.getState().startAuction(id(2)).ok, true)
    const second = restored.getState().auction
    restored.setState({ auction: { ...second, active: { ...second.active,
      participants: second.active.participants.map(({ guaranteedBid, ...person }) => person),
      bids: [{ participantId: 'square', amount: 80 }] } } })
    const secondResult = restored.getState().settleAuction()
    assert.equal(secondResult.bidderDiscoveries.length, 1)
    assert.notEqual(secondResult.bidderDiscoveries[0], result.bidderDiscoveries[0])
    assert.equal(restored.getState().appraiserRelationships.square.affinity, 10)
  })
})

test('no-bid auctions return the tagged stone without gold and consume one ticket per start', async () => {
  await withStore({
    coins: 321, inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
    auction: auctionState(2), stoneAppraisals: { [id(1)]: completed() },
  }, async ({ store }) => {
    const relationships = structuredClone(store.getState().appraiserRelationships)
    assert.equal(store.getState().startAuction(id(1)).ok, true)
    store.setState({ auction: { ...store.getState().auction, active: { ...store.getState().auction.active, participants: [] } } })
    assert.equal(store.getState().settleAuction().ok, true)
    assert.deepEqual(store.getState().auction.active.result, { winnerId: null, price: 0 })
    store.getState().dismissAuction()
    assert.equal(store.getState().auction.tickets, 1)
    assert.equal(store.getState().startAuction(id(1)).ok, true)
    store.setState({ auction: { ...store.getState().auction, active: { ...store.getState().auction.active, participants: [] } } })
    store.getState().settleAuction()
    assert.equal(store.getState().coins, 321)
    assert.deepEqual(store.getState().appraiserRelationships, relationships)
    assert.equal(store.getState().inventory[id(1)], 1)
    assert.equal(store.getState().auction.tickets, 0)
    assert.deepEqual(store.getState().stoneAppraisals[id(1)], completed())
    store.getState().dismissAuction()
    assert.equal(store.getState().startAuction(id(1)).reason, 'noTicket')
  })
})

test('extra calls are limited to one and empty responses preserve the stone', async () => {
  await withStore({
    coins: 20, inventory: { [id(1)]: 1, [id(2)]: 1 }, craftedItems: { [id(1)]: stone(id(1)), [id(2)]: stone(id(2)) },
    stoneAppraisals: { [id(1)]: completed(), [id(2)]: completed() },
    auction: auctionState(2),
  }, async ({ store }) => {
    const originalRandom = Math.random
    try {
      store.getState().startAuction(id(1))
      const first = store.getState().auction
      store.setState({ auction: { ...first, active: { ...first.active, phase: 'waiting',
        participants: [{ id: 'test', name: '입찰자', preference: '', kind: 'frame', value: 'rounded', baseMultiplier: 2, bonusMultiplier: 0 }] } } })
      Math.random = () => 0
      assert.equal(store.getState().callAuctionBid().ok, true)
      assert.equal(store.getState().auction.active.bids.at(-1).amount, 160)
      assert.equal(store.getState().auction.active.extraBidOutcome, 'greatSuccess')
      assert.equal(store.getState().callAuctionBid().reason, 'invalidPhase')
      store.getState().settleAuction()
      assert.equal(store.getState().coins, 180)
      store.getState().dismissAuction()
      store.getState().startAuction(id(2))
      const second = store.getState().auction
      store.setState({ auction: { ...second, active: { ...second.active, phase: 'waiting', participants: [] } } })
      Math.random = () => 2 / 3
      store.getState().callAuctionBid()
      assert.equal(store.getState().auction.active.extraBidOutcome, 'none')
      store.getState().settleAuction()
      assert.equal(store.getState().inventory[id(2)], 1)
      assert.equal(store.getState().coins, 180)
    } finally {
      Math.random = originalRandom
    }
  })
})

test('successful final calls always create a bid even above bidder limits', async () => {
  await withStore({}, async ({ vite }) => {
    const { rollAuctionFinalCall } = await vite.ssrLoadModule('/src/data/trade.ts')
    const item = stone(id(1))
    const auction = {
      appraisal: 100, minimum: 100,
      bids: [{ participantId: 'heart', amount: 100 }],
      participants: [{ id: 'glow', name: '룬', preference: '', kind: 'frame', value: 'rounded', baseMultiplier: 3, bonusMultiplier: 0 }],
    }
    const sequence = values => () => values.shift() ?? 0
    const great = rollAuctionFinalCall(item, auction, sequence([0, 0]))
    assert.deepEqual(great, { outcome: 'greatSuccess', increase: 80, bid: { participantId: 'glow', amount: 180 } })
    const slight = rollAuctionFinalCall(item, auction, sequence([1 / 3, 0.999999]))
    assert.deepEqual(slight, { outcome: 'slightSuccess', increase: 40, bid: { participantId: 'glow', amount: 140 } })
    const failure = rollAuctionFinalCall(item, auction, sequence([2 / 3]))
    assert.deepEqual(failure, { outcome: 'failure', increase: 0, bid: null })
    const capped = { ...auction, participants: [{ ...auction.participants[0], baseMultiplier: 0.1 }] }
    assert.deepEqual(rollAuctionFinalCall(item, capped, sequence([0, 0])),
      { outcome: 'greatSuccess', increase: 80, bid: { participantId: 'glow', amount: 180 } })
    assert.deepEqual(rollAuctionFinalCall(item, capped, sequence([1 / 3, 0])),
      { outcome: 'slightSuccess', increase: 5, bid: { participantId: 'glow', amount: 105 } })
    const onlyLeader = { ...capped, participants: [{ ...capped.participants[0], id: 'heart' }] }
    assert.deepEqual(rollAuctionFinalCall(item, onlyLeader, sequence([0, 0])).bid, { participantId: 'heart', amount: 180 })
    assert.deepEqual(rollAuctionFinalCall(item, { ...capped, bids: [{ participantId: 'heart', amount: 60 }] },
      sequence([1 / 3, 0])).bid, { participantId: 'glow', amount: 105 })
    assert.deepEqual(rollAuctionFinalCall(item, { ...auction, participants: [] }, sequence([0])),
      { outcome: 'none', increase: 0, bid: null })
  })
})

test('a slight-success bid above the budget is saved and settled at the new price', async () => {
  const active = {
    version: 4, itemId: id(1), appraisal: 100, opening: 100, minimum: 100, gaugeMaximum: 200,
    participants: [{ id: 'glow', name: '룬', preference: '', kind: 'frame', value: 'rounded', baseMultiplier: 0.1, bonusMultiplier: 0 }],
    bids: [{ participantId: 'glow', amount: 100 }], phase: 'waiting', extraBidOutcome: null,
    result: { winnerId: null, price: 0 }, status: 'pending', ticketUsed: true,
  }
  await withStore({
    inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
    stoneAppraisals: { [id(1)]: completed(100) }, auction: { ...auctionState(0), active },
  }, async ({ store, reload }) => {
    const originalRandom = Math.random
    const rolls = [1 / 3, 0]
    try {
      Math.random = () => rolls.shift() ?? 0
      assert.equal(store.getState().callAuctionBid('value').ok, true)
    } finally { Math.random = originalRandom }
    assert.equal(store.getState().auction.active.extraBidOutcome, 'slightSuccess')
    assert.equal(store.getState().auction.active.extraBidAccepted, true)
    const restored = (await reload()).store
    assert.deepEqual(restored.getState().auction.active.bids.at(-1), { participantId: 'glow', amount: 105 })
    assert.equal(restored.getState().settleAuction().ok, true)
    assert.deepEqual(restored.getState().auction.active.result, { winnerId: 'glow', price: 105 })
  })
})

test('final-call dialogue expresses reactions without announcing outcome labels or repeating the choice', async () => {
  for (const outcome of ['greatSuccess', 'slightSuccess', 'failure', 'none']) {
    const active = {
      version: 4, itemId: id(1), appraisal: 100, opening: 100, minimum: 100, gaugeMaximum: 200,
      participants: [{ id: 'heart', name: '미라', preference: '', kind: 'frame', value: 'classic', baseMultiplier: 0.9, bonusMultiplier: 0 }],
      bids: [{ participantId: 'heart', amount: 120 }], phase: 'waiting', extraBidOutcome: outcome,
      extraBidChoice: 'value', extraBidAccepted: outcome === 'greatSuccess' || outcome === 'slightSuccess',
      result: { winnerId: null, price: 0 }, status: 'pending', ticketUsed: true,
    }
    await withStore({
      inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
      stoneAppraisals: { [id(1)]: completed(100) }, auction: { ...auctionState(0), active },
    }, async ({ vite }) => {
      const { default: Screen } = await vite.ssrLoadModule('/src/components/AuctionScreen.tsx')
      const html = renderToStaticMarkup(React.createElement(Screen))
      const bubble = html.match(/<p class="auction-bubble[^"]*"[^>]*>(.*?)<\/p>/)?.[1]
      assert.ok(bubble)
      assert.doesNotMatch(bubble, /대성공|성공|실패|응찰한 사람이 없|가치를 알아봐 주세요/)
      if (outcome === 'failure') assert.match(bubble, /마음에 들지만/)
      if (outcome === 'none') assert.match(bubble, /인연이 닿지 않았네요/)
    })
  }
})

test('legacy pending auctions preserve bids, predetermined results and previously consumed tickets', async () => {
  for (const version of [undefined, 2, 3]) {
    const active = {
      version, kind: 'special', itemId: id(1), minimum: 80, appraisal: 80, opening: 56, gaugeMaximum: 130,
      phase: 'live', extraBidOutcome: null, bids: [{ participantId: 'epic', amount: 83 }],
      participants: [{ id: 'epic', name: '기존 참가자', preference: '에픽', kind: 'rarity', value: 'epic', baseMultiplier: .9, bonusMultiplier: .4 }],
      result: version === undefined ? { winnerId: 'epic', price: 83 } : { winnerId: null, price: 0 },
      status: 'pending', ticketUsed: true,
    }
    await withStore({
      coins: 30, inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
      auction: { ...auctionState(1), active },
    }, async ({ store, reload }) => {
      assert.equal(store.getState().auction.active.version, 4)
      assert.equal(store.getState().auction.active.kind, undefined)
      assert.equal(store.getState().auction.active.opening, 56)
      assert.equal(store.getState().auction.active.minimum, 80)
      assert.equal(store.getState().auction.tickets, 1)
      assert.deepEqual(store.getState().stoneAppraisals, {})
      assert.equal(store.getState().settleAuction().ok, true)
      assert.equal(store.getState().coins, 113)
      assert.equal(store.getState().inventory[id(1)], 0)
      assert.equal(store.getState().auction.tickets, 2)
      assert.deepEqual(store.getState().ticketRewardQueue.map(reward => reward.count), [1])
      const { store: restored } = await reload()
      restored.getState().settleAuction()
      assert.equal(restored.getState().coins, 113)
      assert.equal(restored.getState().auction.tickets, 2)
      assert.deepEqual(restored.getState().ticketRewardQueue, [])
    })
  }
})

test('older below-reserve auctions preserve their original reserve and return the tagged stone', async () => {
  await withStore({
    coins: 321, inventory: { [id(1)]: 1 }, craftedItems: { [id(1)]: stone(id(1)) },
    stoneAppraisals: { [id(1)]: completed() },
    auction: { ...auctionState(0), active: {
      version: 3, kind: 'basic', itemId: id(1), minimum: 96, appraisal: 80, opening: 56, gaugeMaximum: 130,
      participants: [], bids: [{ participantId: 'heart', amount: 56 }], phase: 'waiting', extraBidOutcome: null,
      result: { winnerId: null, price: 0 }, status: 'pending', ticketUsed: false,
    } },
  }, async ({ store, reload }) => {
    assert.equal(store.getState().auction.active.minimum, 96)
    assert.equal(store.getState().auction.active.ticketUsed, false)
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().coins, 321)
    assert.equal(store.getState().inventory[id(1)], 1)
    assert.deepEqual(store.getState().stoneAppraisals[id(1)], completed())
    const { store: restored } = await reload()
    assert.equal(restored.getState().auction.tickets, 0)
    assert.equal(restored.getState().settleAuction().ok, true)
    assert.equal(restored.getState().coins, 321)
  })
})

test('auction migration discards old kinds but preserves live prices, tickets, and participant budgets', async () => {
  await withStore({}, async ({ vite }) => {
    const { getAuctionParticipants, upgradeAuctionState } = await vite.ssrLoadModule('/src/data/trade.ts')
    for (const kind of ['basic', 'special']) {
      const active = {
        version: 3, kind, itemId: id(1), appraisal: 100, opening: 70, minimum: 120, gaugeMaximum: 240,
        participants: getAuctionParticipants().map(participant => ({
          ...participant,
          baseMultiplier: participant.baseMultiplier * (kind === 'special' ? 1.5 : 1),
          bonusMultiplier: participant.bonusMultiplier * (kind === 'special' ? 1.5 : 1),
        })),
        bids: [{ participantId: 'heart', amount: 115 }], phase: 'bidding', extraBidOutcome: null,
        result: { winnerId: null, price: 0 }, status: 'pending', ticketUsed: kind === 'special',
      }
      const migrated = upgradeAuctionState({ ...auctionState(2), active })
      const { kind: removedKind, ...preserved } = active
      assert.equal(removedKind, kind)
      assert.deepEqual(migrated.active, { ...preserved, version: 4 })
      assert.equal(migrated.tickets, 2)
      assert.deepEqual(upgradeAuctionState(migrated), migrated)
    }
  })
})

test('Mira frame migration preserves existing bids and ticket counts', async () => {
  await withStore({}, async ({ vite }) => {
    const { TRADE_SETTINGS, participantMatches, upgradeAuctionState } = await vite.ssrLoadModule('/src/data/trade.ts')
    const mira = TRADE_SETTINGS.participants.find(participant => participant.id === 'heart')
    assert.equal(participantMatches(stone('one', { frame: 'classic' }), mira), true)
    assert.equal(participantMatches(stone('one', { frame: 'rounded' }), mira), false)
    const active = { version: 2, participants: [{ ...mira, value: 'heart', preference: '하트 틀', line: '하트 틀' }],
      bids: [{ participantId: 'heart', amount: 70 }], status: 'pending', ticketUsed: true }
    const upgraded = upgradeAuctionState({ ...auctionState(1), active })
    assert.equal(upgraded.active.participants[0].value, 'classic')
    assert.deepEqual(upgraded.active.bids, active.bids)
    assert.equal(upgraded.tickets, 1)
  })
})

test('invalid appraisal records are ignored without discarding owned stones or valid tags', async () => {
  await withStore({
    inventory: { [id(1)]: 1, [id(2)]: 1, [id(3)]: 1 },
    craftedItems: { [id(1)]: stone(id(1)), [id(2)]: stone(id(2)), [id(3)]: stone(id(3)) },
    stoneAppraisals: { [id(1)]: completed(95), [id(2)]: { ...completed(), finalPrice: 999 },
      [id(3)]: { status: 'pending', buyerId: 'edwin', durationMs: -1, deadline: null } },
  }, async ({ store }) => {
    assert.deepEqual(store.getState().stoneAppraisals, { [id(1)]: completed(95) })
    for (const index of [1, 2, 3]) assert.equal(store.getState().inventory[id(index)], 1)
  })
})

test('an appraiser whose initial save failed is persisted on market retry', async () => {
  await withStore({ buyerId: undefined, auction: auctionState(2) }, async ({ reload, fail, saved }) => {
    saved.set(key, JSON.stringify({ auction: auctionState(2) }))
    fail(true)
    const { store } = await reload()
    assert.equal(store.getState().buyerPersisted, false)
    assert.equal(store.getState().visitMarket().ok, false)
    fail(false)
    assert.equal(store.getState().visitMarket().ok, true)
    assert.equal(JSON.parse(saved.get(key)).buyerId, store.getState().buyerId)
    assert.equal(store.getState().auction.tickets, 2)
  })

  test('first auction entry grants one ticket only after a successful save', async () => {
    await withStore({ auction: { tickets: 4, experienceGranted: false, visitedMarketIds: [], active: null } },
      async ({ store, reload, fail }) => {
        fail(true)
        assert.equal(store.getState().visitMarket().ok, false)
        assert.equal(store.getState().auction.tickets, 4)
        assert.deepEqual(store.getState().ticketRewardQueue, [])
        fail(false)
        assert.equal(store.getState().visitMarket().ok, true)
        assert.equal(store.getState().auction.tickets, 5)
        assert.deepEqual(store.getState().ticketRewardQueue.map(reward => reward.count), [1])
        assert.equal(store.getState().ticketRewardQueue[0].title, '경매장 첫 방문 보상')
        assert.equal(store.getState().visitMarket().ok, true)
        assert.equal(store.getState().ticketRewardQueue.length, 1)
        store.getState().dismissTicketReward()
        assert.equal(store.getState().auction.tickets, 5)
        const restored = (await reload()).store.getState()
        assert.equal(restored.auction.tickets, 5)
        assert.deepEqual(restored.ticketRewardQueue, [])
        assert.equal(restored.visitMarket().ok, true)
        assert.deepEqual((await reload()).store.getState().ticketRewardQueue, [])
      })
  })
})
