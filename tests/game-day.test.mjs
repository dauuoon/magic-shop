import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

const key = 'spiria.game-state.v1'
const image = 'data:image/png;base64,aGVsbG8='
const board = {
  version: 3, size: 3, leaderId: 'soil', mark: { effect: 'glow', position: [0, 0] },
  placements: [
    { materialId: 'soil', anchor: [0, 0], turns: 0 },
    { materialId: 'star', anchor: [2, 0], turns: 0 },
    { materialId: 'wind', anchor: [2, 1], turns: 0 },
  ], effects: [], paths: [],
}
const result = { exp: 0, gold: 0, mana: 0, materials: 0, auctionTickets: 0, itemRewards: [], etcRewards: [] }

async function withStore(seed, run) {
  const saved = new Map([[key, JSON.stringify({
    level: 1, expInLevel: 0, coins: 100, mana: 2, manaUpdatedAt: null, buyerId: 'edwin',
    appraiserRelationshipsVersion: 2, inventory: { forest_trace: 5, soil: 30, star: 10, wind: 10 },
    ...seed,
  })]])
  const servers = []
  let fail = false
  const oldRandom = Math.random
  globalThis.localStorage = {
    getItem: name => saved.get(name) ?? null,
    setItem: (name, value) => { if (fail) throw new Error('storage unavailable'); saved.set(name, String(value)) },
    removeItem: name => saved.delete(name),
  }
  const load = async () => {
    const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    servers.push(vite)
    return { store: (await vite.ssrLoadModule('/src/lib/store.ts')).default, vite }
  }
  try { await run({ ...await load(), load, saved, fail: value => { fail = value } }) }
  finally {
    Math.random = oldRandom
    for (const server of servers) await server.close()
    delete globalThis.localStorage
  }
}

test('mixed activities wait for the third result, restore it, and advance exactly once', async () => {
  await withStore({ visitDays: ['2026-12-20', '2026-12-25'] }, async ({ store, load, saved, fail }) => {
    Math.random = () => 0
    assert.equal(store.getState().gameDay.day, 2)
    assert.equal(store.getState().ensureGameDay().ok, true)
    const date = store.getState().gameDay.date
    store.setState({ screen: 'map1' })
    assert.equal(store.getState().completeExpeditionSkip(1, {
      exp: 0, gold: 0, mana: 0, auctionTickets: 0, items: [],
    }, result).ok, true)
    assert.equal(store.getState().gameDay.activities, 1)
    const crafted = store.getState().craftItemFromMaterials(['soil', 'star', 'wind'], [40, 30, 30],
      image, 'soil', 300, board, 344)
    assert.equal(crafted.ok, true)
    assert.equal(store.getState().gameDay.activities, 2)
    store.getState().openTrade('sale', 'main', crafted.itemId)
    assert.equal(store.getState().startStoneAppraisal(crafted.itemId).ok, true)
    assert.equal(store.getState().startStoneAppraisalClock(crafted.itemId).ok, true)
    assert.equal(store.getState().completeStoneAppraisal(crafted.itemId, 'frame').ok, true)
    assert.equal(store.getState().gameDay.day, 2)
    assert.equal(store.getState().gameDay.pending.kind, 'appraisal')
    assert.equal(store.getState().completeStoneAppraisal(crafted.itemId, 'frame').reason, 'alreadyAppraised')
    const restored = (await load()).store
    assert.equal(restored.getState().gameDay.activities, 3)
    assert.equal(restored.getState().restoreDayResult(), true)
    assert.equal(restored.getState().screen, 'sale')
    assert.equal(restored.getState().tradeItemId, crafted.itemId)
    const before = saved.get(key)
    fail(true)
    assert.equal(restored.getState().confirmDayResult().ok, false)
    assert.equal(saved.get(key), before)
    assert.equal(restored.getState().gameDay.day, 2)
    fail(false)
    assert.equal(restored.getState().confirmDayResult().ok, true)
    assert.equal(restored.getState().gameDay.day, 3)
    assert.equal(restored.getState().dayTransition, 3)
    assert.equal(restored.getState().gameDay.activities, 0)
    assert.notEqual(restored.getState().gameDay.date, date)
    assert.equal(restored.getState().barter.day, restored.getState().gameDay.date)
    assert.ok(restored.getState().rowen.request)
    assert.equal(restored.getState().rowenNoticePending, true)
    assert.equal(restored.getState().acknowledgeRowenVisit().ok, true)
    assert.equal(restored.getState().rowenNoticePending, false)
    assert.equal(restored.getState().confirmDayResult().ok, false)
    assert.equal((await load()).store.getState().gameDay.day, 3)
  })
})

test('third craft restores its result without charging materials twice', async () => {
    await withStore({}, async ({ store, load }) => {
      store.setState(state => ({ gameDay: { ...state.gameDay, activities: 2 } }))
      const crafted = store.getState().craftItemFromMaterials(['soil', 'star', 'wind'], [40, 30, 30],
        image, 'soil', 300, board, 344)
      assert.equal(crafted.ok, true)
      assert.deepEqual(['soil', 'star', 'wind'].map(id => store.getState().inventory[id]), [29, 9, 9])
      const restored = (await load()).store
      assert.equal(restored.getState().gameDay.pending.kind, 'craft')
      assert.equal(restored.getState().restoreDayResult(), true)
      assert.equal(restored.getState().screen, 'craftResult')
      assert.equal(restored.getState().craftResult.craftedItemId, crafted.itemId)
      assert.equal(restored.getState().confirmDayResult().ok, true)
      assert.equal(restored.getState().inventory[crafted.itemId], 1)
      assert.deepEqual(['soil', 'star', 'wind'].map(id => restored.getState().inventory[id]), [29, 9, 9])
    })
})

test('third auction settlement waits for result dismissal and saves the day atomically', async () => {
    const itemId = 'crafted_soil_star_wind_soil_1'
    const stone = { id: itemId, name: '마법석', category: '기타',
      craftedMaterialIds: ['soil', 'star', 'wind'], modifierMaterialId: 'soil', liquidSnapshot: image, frame: 'rounded' }
    const appraisal = { status: 'completed', buyerId: 'edwin', basePrice: 100, finalPrice: 100,
      bonusFeature: null, bonusAmount: 0, outcome: 'different' }
    await withStore({
      inventory: { [itemId]: 1 }, craftedItems: { [itemId]: stone }, stoneAppraisals: { [itemId]: appraisal },
      auction: { tickets: 1, experienceGranted: true, visitedMarketIds: ['starlight'], active: null },
    }, async ({ store, load, saved, fail }) => {
      store.setState(state => ({ gameDay: { ...state.gameDay, activities: 2 } }))
      assert.equal(store.getState().startAuction(itemId).ok, true)
      store.setState(state => ({ auction: { ...state.auction, active: { ...state.auction.active,
        participants: [], phase: 'waiting', bids: [{ participantId: 'square', amount: 150 }] } } }))
      assert.equal(store.getState().settleAuction().ok, true)
      assert.equal(store.getState().gameDay.pending.kind, 'auction')
      assert.equal(store.getState().coins, 250)
      assert.equal(store.getState().auction.tickets, 1)
      assert.deepEqual(store.getState().ticketRewardQueue.map(reward => reward.count), [1])
      assert.equal(store.getState().settleAuction().ok, true)
      assert.equal(store.getState().coins, 250)
      const restored = (await load()).store
      assert.equal(restored.getState().restoreDayResult(), true)
      assert.equal(restored.getState().screen, 'auction')
      const before = saved.get(key)
      fail(true)
      assert.equal(restored.getState().dismissAuction().reason, 'storage')
      assert.equal(saved.get(key), before)
      assert.equal(restored.getState().gameDay.day, 1)
      assert.equal(restored.getState().screen, 'auction')
      fail(false)
      assert.equal(restored.getState().dismissAuction().ok, true)
      assert.equal(restored.getState().gameDay.day, 2)
      assert.equal(restored.getState().screen, 'auction')
      assert.equal(restored.getState().dayTransition, 2)
      assert.equal(restored.getState().dismissAuction().reason, 'noAuction')
      assert.equal((await load()).store.getState().coins, 250)
  })
})

test('third barter saves payment, reward and new day together and rejects a repeated old offer', async () => {
  await withStore({}, async ({ store, vite, load, saved, fail }) => {
    const { BARTER_OFFERS } = await vite.ssrLoadModule('/src/data/barter.ts')
    const offer = BARTER_OFFERS.find(entry => entry.kind === 'auctionTicket')
    const day = store.getState().gameDay.date
    store.setState(state => ({
      gameDay: { ...state.gameDay, activities: 2 },
      barter: { day, offer, completed: false, refreshTickets: 3 },
    }))
    const flowersBefore = store.getState().inventory.flower ?? 0
    const before = saved.get(key)
    fail(true)
    assert.equal(store.getState().completeBarter('material-flower:4', { soil: 5 }, day).reason, 'storage')
    assert.equal(saved.get(key), before)
    assert.equal(store.getState().inventory.soil, 30)
    fail(false)
    assert.equal(store.getState().completeBarter('material-flower:4', { soil: 5 }, day).ok, true)
    assert.equal(store.getState().gameDay.day, 2)
    assert.equal(store.getState().dayTransition, 2)
    assert.equal(store.getState().inventory.soil, 25)
    assert.equal(store.getState().inventory.flower, flowersBefore + 4)
    assert.equal(store.getState().barter.refreshTickets, 3)
    assert.equal(store.getState().completeBarter('material-flower:4', { soil: 5 }, day).reason, 'changed')
    const restored = (await load()).store.getState()
    assert.equal(restored.gameDay.day, 2)
    assert.equal(restored.inventory.soil, 25)
    assert.equal(restored.inventory.flower, flowersBefore + 4)
    assert.equal(restored.barter.refreshTickets, 3)
  })
})

test('third barter retains ticket and level-up rewards until their popups are confirmed', async () => {
  const pendingLevelUp = { previousLevel: 1, newLevel: 2, title: '초보', titleChanged: false,
    popupKey: '1-2', rewards: { gold: 25, mana: 1, unlockedRegions: [] } }
  await withStore({ pendingLevelUp }, async ({ store, vite, load, fail }) => {
    const { BARTER_OFFERS } = await vite.ssrLoadModule('/src/data/barter.ts')
    const offer = BARTER_OFFERS.find(entry => entry.kind === 'auctionTicket')
    const day = store.getState().gameDay.date
    store.setState(state => ({
      screen: 'exchange',
      gameDay: { ...state.gameDay, activities: 2 },
      barter: { day, offer, completed: false, refreshTickets: 0 },
    }))
    assert.equal(store.getState().completeBarter('auction-ticket:1', { soil: 9 }, day).ok, true)
    assert.equal(store.getState().screen, 'exchange')
    assert.equal(store.getState().dayTransition, 2)
    assert.equal(store.getState().ticketRewardQueue[0].count, 1)
    store.getState().showPendingLevelUp()
    assert.equal(store.getState().showLevelUpPopup, true)
    fail(true)
    assert.equal(store.getState().claimPendingLevelUpRewards().ok, false)
    assert.equal(store.getState().showLevelUpPopup, true)
    assert.equal(store.getState().dayTransition, 2)
    fail(false)
    assert.equal((await load()).store.getState().pendingLevelUp.rewards.gold, 25)
    assert.equal(store.getState().claimPendingLevelUpRewards().ok, true)
    store.getState().dismissTicketReward()
    assert.equal(store.getState().pendingLevelUp, null)
    assert.equal(store.getState().ticketRewardQueue.length, 0)
  })
})

test('third exploration result and its rewards survive reload without advancing early', async () => {
  await withStore({}, async ({ store, load }) => {
    store.setState(state => ({ gameDay: { ...state.gameDay, activities: 2 } }))
    const reward = { ...result, gold: 15, auctionTickets: 1,
      itemRewards: [{ id: 'soil', name: '흙', count: 2, iconSrc: '', category: '재료', rarity: 'common' }] }
    assert.equal(store.getState().completeExploration(1, reward, true).ok, true)
    const restored = (await load()).store
    assert.equal(restored.getState().gameDay.pending.kind, 'exploration')
    assert.equal(restored.getState().gameDay.pending.result.gold, 15)
    assert.equal(restored.getState().inventory.soil, 32)
    assert.equal(restored.getState().coins, 115)
    assert.equal(restored.getState().auction.tickets, 1)
    assert.equal(restored.getState().restoreDayResult(), true)
    assert.equal(restored.getState().screen, 'map1')
    assert.equal(restored.getState().confirmDayResult().ok, true)
    assert.equal(restored.getState().gameDay.day, 2)
  })
})

test('invalid saved game day is reported without replacing existing data', async () => {
  await withStore({ gameDay: { day: 4, date: '2026-12-25', activities: 3, pending: { kind: 'craft' } } },
    async ({ store, saved }) => {
      const before = saved.get(key)
      assert.equal(store.getState().gameDayError, true)
      assert.equal(store.getState().ensureGameDay().ok, false)
      assert.equal(store.getState().visitMarket().reason, 'storage')
      assert.equal(saved.get(key), before)
    })
})

test('weather probabilities and old-save migration are validated', async () => {
  await withStore({ gameDay: { day: 4, date: '2026-12-25', activities: 1, pending: null } },
    async ({ store, vite, load }) => {
    const { pickWeather, parseGameDay } = await vite.ssrLoadModule('/src/data/gameDay.ts')
    assert.deepEqual([0, 0.5999, 0.6, 0.7999, 0.8, 0.9999].map(value => pickWeather(() => value)),
      ['clear', 'clear', 'rain', 'rain', 'wind', 'wind'])
    assert.equal(store.getState().gameDay.weather, 'clear')
    assert.equal(parseGameDay({ ...store.getState().gameDay, weather: 'storm' }), null)
    assert.equal(store.getState().ensureGameDay().ok, true)
    assert.equal((await load()).store.getState().gameDay.weather, 'clear')
    })
})

test('manual next day works with zero to two activities, saves weather, and blocks repeats', async () => {
  for (const activities of [0, 1, 2]) {
    await withStore({}, async ({ store, load, saved, fail }) => {
    store.setState(state => ({ gameDay: { ...state.gameDay, activities } }))
    const oldDay = store.getState().gameDay
    const before = saved.get(key)
    fail(true)
    assert.equal(store.getState().advanceGameDay(oldDay.day).ok, false)
    assert.equal(saved.get(key), before)
    assert.deepEqual(store.getState().gameDay, oldDay)
    fail(false)
    Math.random = () => 0.7
    assert.equal(store.getState().advanceGameDay(oldDay.day).ok, true)
    assert.equal(store.getState().gameDay.day, oldDay.day + 1)
    assert.equal(store.getState().gameDay.activities, 0)
    assert.equal(store.getState().gameDay.weather, 'rain')
    assert.equal(store.getState().barter.day, store.getState().gameDay.date)
    assert.equal(store.getState().dayTransition, oldDay.day + 1)
    assert.equal(store.getState().advanceGameDay(oldDay.day).ok, false)
    assert.equal(store.getState().advanceGameDay(oldDay.day + 1).ok, false)
    assert.equal((await load()).store.getState().gameDay.weather, 'rain')
    store.getState().clearDayTransition(oldDay.day)
    assert.equal(store.getState().dayTransition, oldDay.day + 1)
    store.getState().clearDayTransition(oldDay.day + 1)
    assert.equal(store.getState().advanceGameDay(oldDay.day + 1).ok, true)
    })
  }
})

test('manual next day cannot bypass a pending third result', async () => {
  await withStore({}, async ({ store }) => {
    store.setState(state => ({ gameDay: { ...state.gameDay, activities: 3, pending: { kind: 'appraisal', itemId: 'stone' } } }))
    assert.equal(store.getState().advanceGameDay(store.getState().gameDay.day).ok, false)
    assert.equal(store.getState().gameDay.activities, 3)
  })

  test('day news reports only events newly occurring on that day', async () => {
    await withStore({}, async ({ store, vite }) => {
      const { addCalendarDays } = await vite.ssrLoadModule('/src/data/mail.ts')
      const { BARTER_OFFERS } = await vite.ssrLoadModule('/src/data/barter.ts')
      const today = store.getState().gameDay.date
      const tomorrow = addCalendarDays(today, 1)
      const letter = (id, arrivalDay) => ({ id, person: 'heart', text: '안녕', giftName: null,
        sentDay: addCalendarDays(arrivalDay, -1), arrivalDay, reply: '안녕하세요', read: false })
      store.setState({
        rowen: { visits: {}, request: null }, rowenNoticePending: false,
        barter: { day: today, offer: BARTER_OFFERS[0], completed: true, refreshTickets: 0 },
        mail: { letters: [letter('old', today), letter('new', tomorrow)] },
      })
      const rolls = [0.7, 0, 0, 0.9, 0]
      Math.random = () => rolls.shift() ?? 0
      const currentDay = store.getState().gameDay.day
      assert.equal(store.getState().advanceGameDay(currentDay).ok, true)
      assert.deepEqual(store.getState().dayNews, [
        { label: '날씨', value: '비' }, { label: '로웬', value: '새 부탁 도착' },
        { label: '우편', value: '새 답장 도착' }, { label: '교환소', value: '이용 가능' },
      ])
      store.getState().clearDayTransition(currentDay)
      assert.equal(store.getState().dayNews.length, 4)
      store.getState().clearDayTransition(currentDay + 1)
      assert.deepEqual(store.getState().dayNews, [])
      Math.random = () => 0
      assert.equal(store.getState().advanceGameDay(currentDay + 1).ok, true)
      assert.deepEqual(store.getState().dayNews, [{ label: '날씨', value: '맑음' }])
      store.getState().clearDayTransition(currentDay + 2)
      Math.random = () => 0.9
      assert.equal(store.getState().advanceGameDay(currentDay + 2).ok, true)
      assert.deepEqual(store.getState().dayNews, [{ label: '날씨', value: '눈&바람' }])
    })
  })
})
