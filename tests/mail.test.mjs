import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

const storageKey = 'spiria.game-state.v1'
const giftId = 'crafted_flower_leaf_water_flower_1'

test('mail delivery, costs, cooldown and affinity survive reload and storage failures', async () => {
  const saved = new Map()
  let fail = false
  const oldStorage = globalThis.localStorage
  const OriginalDate = globalThis.Date
  const originalRandom = Math.random
  let now = new OriginalDate(2026, 11, 25, 12).getTime()
  globalThis.Date = class extends OriginalDate {
    constructor(...args) { super(...(args.length ? args : [now])) }
    static now() { return now }
  }
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw new Error('storage unavailable'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  Math.random = () => 0
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { createAppraiserRelationships } = await server.ssrLoadModule('/src/data/appraiserRelationships.ts')
    const relationships = createAppraiserRelationships()
    relationships.serena.affinity = 40
    relationships.serena.stage = 'regular'
    saved.set(storageKey, JSON.stringify({
      level: 1, expInLevel: 0, coins: 250, mana: 1, manaUpdatedAt: null, appraiserRelationshipsVersion: 2,
      appraiserRelationships: relationships, inventory: { [giftId]: 1 },
      craftedItems: { [giftId]: { id: giftId, name: '꽃 마법석', category: '기타',
        craftedMaterialIds: ['flower', 'leaf', 'water'], modifierMaterialId: 'flower', frame: 'rounded' } },
    }))
    const { default: store } = await server.ssrLoadModule('/src/lib/store.ts')
    const nextDay = () => {
      const result = { exp: 0, gold: 0, mana: 0, materials: 0, auctionTickets: 0, itemRewards: [], etcRewards: [] }
      for (let i = 0; i < 3; i++) assert.equal(store.getState().completeExploration(1, result, false).ok, true)
      assert.equal(store.getState().confirmDayResult().ok, true)
    }
    assert.equal(store.getState().sendLetter('edwin', '안녕하세요', null).reason, 'locked')
    store.setState(state => ({ appraiserRelationships: { ...state.appraiserRelationships,
      serena: { ...state.appraiserRelationships.serena, affinity: 33.25 } } }))
    assert.equal(store.getState().sendLetter('serena', '안녕하세요', null).reason, 'locked')
    store.setState(state => ({ appraiserRelationships: { ...state.appraiserRelationships,
      serena: { ...state.appraiserRelationships.serena, affinity: 40 } } }))
    assert.equal(store.getState().sendLetter('serena', '  ', null).reason, 'invalid')
    fail = true
    assert.equal(store.getState().sendLetter('serena', '고마워요', giftId).reason, 'storage')
    assert.equal(store.getState().coins, 250)
    assert.equal(store.getState().inventory[giftId], 1)
    fail = false
    assert.equal(store.getState().sendLetter('serena', '고마워요', giftId).ok, true)
    const [letter] = store.getState().mail.letters
    assert.equal(letter.arrivalDay, '2026-12-26')
    assert.match(letter.reply, /고마/)
    assert.match(letter.reply, /꽃 마법석/)
    assert.equal(store.getState().coins, 150)
    assert.equal(store.getState().inventory[giftId], 0)
    assert.equal(store.getState().sendLetter('serena', '안녕', null).reason, 'waiting')
    assert.equal(store.getState().readLetter(letter.id).reason, 'invalid')
    now = new OriginalDate(2026, 11, 26, 12).getTime()
    assert.equal(store.getState().sendLetter('serena', '안녕', null).reason, 'waiting')
    nextDay()
    assert.equal(store.getState().sendLetter('serena', '안녕', null).reason, 'cooldown')
    fail = true
    assert.equal(store.getState().readLetter(letter.id).reason, 'storage')
    assert.equal(store.getState().appraiserRelationships.serena.affinity, 40)
    fail = false
    assert.equal(store.getState().readLetter(letter.id).ok, true)
    assert.equal(store.getState().readLetter(letter.id).ok, true)
    assert.equal(store.getState().appraiserRelationships.serena.affinity, 40.25)
    assert.equal(JSON.parse(saved.get(storageKey)).mail.letters[0].read, true)
    const reload = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    try {
      const { default: restored } = await reload.ssrLoadModule('/src/lib/store.ts')
      assert.equal(restored.getState().appraiserRelationships.serena.affinity, 40.25)
      assert.equal(restored.getState().mail.letters[0].read, true)
      assert.equal(restored.getState().coins, 150)
      assert.equal(restored.getState().inventory[giftId], 0)
    } finally { await reload.close() }
    now = new OriginalDate(2026, 11, 27, 12).getTime()
    nextDay()
    assert.equal(store.getState().sendLetter('serena', '안녕', null).reason, 'cooldown')
    now = new OriginalDate(2026, 11, 28, 12).getTime()
    nextDay()
    Math.random = () => .9
    assert.equal(store.getState().sendLetter('serena', '안녕', null).ok, true)
    assert.equal(store.getState().mail.letters.length, 2)
    assert.equal(store.getState().mail.letters[1].arrivalDay, '2026-12-30')
    const persisted = JSON.parse(saved.get(storageKey))
    assert.equal(persisted.appraiserRelationships.serena.affinity, 40.25)
    assert.equal(persisted.inventory[giftId], 0)
    now = new OriginalDate(2026, 11, 30, 12).getTime()
    nextDay()
    nextDay()
    assert.equal(store.getState().readLetter(store.getState().mail.letters[1].id).ok, true)
    assert.equal(store.getState().appraiserRelationships.serena.affinity, 40.5)
  } finally {
    await server.close()
    globalThis.Date = OriginalDate
    Math.random = originalRandom
    if (oldStorage === undefined) delete globalThis.localStorage
    else globalThis.localStorage = oldStorage
  }
})

test('reply topics and calendar dates are selected without external services', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { classifyLetter, createLetterReply, addCalendarDays, mailSendBlock, parseLetterMaterialRequest, rollLetterMaterialRequest } =
      await server.ssrLoadModule('/src/data/mail.ts')
    assert.equal(classifyLetter('요즘 너무 힘들어요'), 'sad')
    assert.equal(classifyLetter('늘 고마워요'), 'thanks')
    assert.equal(classifyLetter('요즘 어떻게 지내요?'), 'question')
    assert.equal(classifyLetter('오늘 정말 행복해요'), 'positive')
    assert.notEqual(createLetterReply('serena', 10, '고마워요', null), createLetterReply('epic', 10, '고마워요', null))
    assert.notEqual(createLetterReply('serena', 10, '안녕', null), createLetterReply('serena', 10, '고마워요', null))
    const acceptedReply = createLetterReply('serena', 10, '고마워요', null,
      { materialId: 'flower', amount: 3, accepted: true })
    assert.match(acceptedReply, /^따뜻한 마음을 전해 줘서 제가 더 고마워요\./)
    assert.match(acceptedReply, /부탁하신 꽃 3개를 함께 보냈어요\. 아래에서 받아 주세요\./)
    assert.doesNotMatch(acceptedReply, /처음에는 누구나 서툴러요/)
    assert.match(createLetterReply('serena', 10, '고마워요', null,
      { materialId: 'flower', amount: 3, accepted: false }), /아쉽지만 부탁하신 꽃 3개는 이번에 보내지 못했어요\./)
    assert.deepEqual(parseLetterMaterialRequest('꽃 주세요'), { materialId: 'flower', amount: 1 })
    assert.deepEqual(parseLetterMaterialRequest('꽃 3개 부탁해요'), { materialId: 'flower', amount: 3 })
    assert.deepEqual(parseLetterMaterialRequest('별 세 개만 부탁해요'), { materialId: 'star', amount: 3 })
    assert.deepEqual(parseLetterMaterialRequest('물 4개를 보내 주실래요?'), { materialId: 'water', amount: 4 })
    assert.equal(parseLetterMaterialRequest('꽃이 참 예뻐요.'), null)
    assert.equal(parseLetterMaterialRequest('불을 꺼 주세요.'), null)
    assert.equal(rollLetterMaterialRequest({ materialId: 'flower', amount: 1 }, 40, () => .3999).accepted, true)
    assert.equal(rollLetterMaterialRequest({ materialId: 'flower', amount: 1 }, 40, () => .4).accepted, false)
    assert.equal(rollLetterMaterialRequest({ materialId: 'flower', amount: 1 }, 120, () => .9999).accepted, true)
    assert.equal(addCalendarDays('2026-12-31', 2), '2027-01-02')
    assert.equal(mailSendBlock({ letters: [] }, '2026-12-25'), null)
  } finally {
    await server.close()
  }
})

test('accepted material requests arrive with the reply and can be claimed exactly once', async () => {
  const storage = new Map()
  const originalStorage = globalThis.localStorage
  const OriginalDate = globalThis.Date
  const originalRandom = Math.random
  let fail = false
  let now = new OriginalDate(2026, 11, 25, 12).getTime()
  globalThis.Date = class extends OriginalDate {
    constructor(...args) { super(...(args.length ? args : [now])) }
    static now() { return now }
  }
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw new Error('storage unavailable'); storage.set(key, String(value)) },
    removeItem: key => storage.delete(key),
  }
  Math.random = () => 0
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { createAppraiserRelationships } = await server.ssrLoadModule('/src/data/appraiserRelationships.ts')
    const relationships = createAppraiserRelationships()
    relationships.serena.affinity = 40
    const key = 'spiria.game-state.v1'
    storage.set(key, JSON.stringify({
      level: 1, expInLevel: 0, coins: 500, mana: 1, manaUpdatedAt: null,
      inventory: { flower: 2 }, appraiserRelationships: relationships, appraiserRelationshipsVersion: 2,
    }))
    const { default: store } = await server.ssrLoadModule('/src/lib/store.ts')
    assert.equal(store.getState().sendLetter('serena', '꽃 3개 부탁해요.', null).ok, true)
    const letter = store.getState().mail.letters[0]
    assert.deepEqual(letter.materialRequest, { materialId: 'flower', amount: 3, accepted: true, claimed: false })
    assert.match(letter.reply, /꽃 3개를 함께 보냈어요/)
    assert.equal(store.getState().inventory.flower, 2)

    now = new OriginalDate(2026, 11, 26, 12).getTime()
    store.setState(state => ({ gameDay: { ...state.gameDay, date: letter.arrivalDay } }))
    assert.equal(store.getState().readLetter(letter.id).ok, true)
    fail = true
    assert.deepEqual(store.getState().claimLetterMaterial(letter.id), { ok: false, reason: 'storage' })
    assert.equal(store.getState().inventory.flower, 2)
    assert.equal(store.getState().mail.letters[0].materialRequest.claimed, false)

    fail = false
    assert.deepEqual(store.getState().claimLetterMaterial(letter.id), { ok: true, materialId: 'flower', amount: 3 })
    assert.equal(store.getState().inventory.flower, 5)
    assert.deepEqual(store.getState().claimLetterMaterial(letter.id), { ok: false, reason: 'invalid' })
    const persisted = JSON.parse(storage.get(key))
    assert.equal(persisted.inventory.flower, 5)
    assert.equal(persisted.mail.letters[0].materialRequest.claimed, true)
  } finally {
    await server.close()
    globalThis.Date = OriginalDate
    Math.random = originalRandom
    if (originalStorage === undefined) delete globalThis.localStorage
    else globalThis.localStorage = originalStorage
  }
})

test('gift eligibility, chance, delivery and reward distributions follow filled hearts', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { rollPersonGift } = await server.ssrLoadModule('/src/data/mail.ts')
    const { createAppraiserRelationships } = await server.ssrLoadModule('/src/data/appraiserRelationships.ts')
    const relationships = createAppraiserRelationships()
    const roll = values => () => values.shift() ?? 0
    relationships.serena.affinity = 66.66
    assert.equal(rollPersonGift('2026-12-26', 1, relationships, roll([0])), null)
    relationships.serena.affinity = 66.67
    assert.equal(rollPersonGift('2026-12-26', 1, relationships, roll([0.05])), null)
    const material = rollPersonGift('2026-12-26', 1, relationships, roll([0.049, 0, 0, 0, 0]))
    assert.equal(material.person, 'serena')
    assert.equal(material.delivery, 'mail')
    assert.deepEqual(material.reward, { kind: 'material', materialId: 'flower', amount: 3 })
    assert.equal(material.visitPending, false)
    const visit = rollPersonGift('2026-12-26', 1, relationships, roll([0, 0, 0.5, 0.6]))
    assert.equal(visit.delivery, 'visit')
    assert.equal(visit.visitPending, true)
    assert.deepEqual(visit.reward, { kind: 'mana', amount: 1 })
    for (const [affinity, expected] of [[66.67, [60, 30, 7, 3]], [100, [10, 10, 40, 40]]]) {
      relationships.serena.affinity = affinity
      const counts = { material: 0, mana: 0, gold: 0, auctionTicket: 0 }
      for (let i = 0; i < 100; i++) {
        const gift = rollPersonGift('2026-12-26', 1, relationships, roll([0, 0, 0, (i + 0.5) / 100, 0]))
        counts[gift.reward.kind]++
      }
      assert.deepEqual(Object.values(counts), expected)
    }
  } finally { await server.close() }
})

test('gift visits, claims, full mana and saved mail survive failures and reloads', async () => {
  const storageKey = 'spiria.game-state.v1'
  const previousStorage = globalThis.localStorage
  const originalRandom = Math.random
  const saved = new Map()
  const servers = []
  let fail = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw new Error('storage unavailable'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  const load = async () => {
    const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    servers.push(server)
    return (await server.ssrLoadModule('/src/lib/store.ts')).default
  }
  try {
    saved.set(storageKey, JSON.stringify({
      level: 1, expInLevel: 0, coins: 50, inventory: {}, mana: 5, manaUpdatedAt: null,
      appraiserRelationshipsVersion: 2,
    }))
    const store = await load()
    const gift = (id, reward, delivery = 'mail') => ({
      id: `gift-${id}`, person: 'serena', date: id, delivery, reward,
      claimed: false, visitPending: delivery === 'visit',
    })
    const date = store.getState().gameDay.date
    const first = gift(date, { kind: 'mana', amount: 1 }, 'visit')
    store.setState(state => ({ mail: { ...state.mail, gifts: [first] } }))
    assert.deepEqual(store.getState().claimPersonGift(first.id), { ok: false, reason: 'manaFull' })
    assert.equal(store.getState().mail.gifts[0].claimed, false)
    assert.equal(store.getState().dismissPersonGiftVisit(first.id).ok, true)
    assert.equal((await load()).getState().mail.gifts[0].visitPending, false)
    store.setState({ mana: 4, manaUpdatedAt: Date.now() + 100000 })
    const before = saved.get(storageKey)
    fail = true
    assert.deepEqual(store.getState().claimPersonGift(first.id), { ok: false, reason: 'storage' })
    assert.equal(saved.get(storageKey), before)
    assert.equal(store.getState().mana, 4)
    assert.equal(store.getState().mail.gifts[0].claimed, false)
    fail = false
    assert.equal(store.getState().claimPersonGift(first.id).ok, true)
    assert.equal(store.getState().mana, 5)
    assert.deepEqual(store.getState().claimPersonGift(first.id), { ok: false, reason: 'invalid' })
    let restored = (await load()).getState()
    assert.equal(restored.mana, 5)
    assert.equal(restored.mail.gifts[0].claimed, true)
    for (const [reward, check] of [
      [{ kind: 'material', materialId: 'flower', amount: 3 }, state => state.inventory.flower],
      [{ kind: 'gold', amount: 100 }, state => state.coins],
      [{ kind: 'auctionTicket', amount: 1 }, state => state.auction.tickets],
    ]) {
      const entry = gift(date, reward)
      store.setState(state => ({ mail: { ...state.mail, gifts: [entry] } }))
      const initial = check(store.getState()) ?? 0
      assert.equal(store.getState().claimPersonGift(entry.id).ok, true)
      restored = (await load()).getState()
      assert.equal(check(restored), initial + reward.amount)
      assert.equal(restored.mail.gifts[0].claimed, true)
    }
    store.setState(state => ({
      appraiserRelationships: { ...state.appraiserRelationships, serena: { ...state.appraiserRelationships.serena, affinity: 70 } },
      rowen: { visits: {}, request: null }, mail: { letters: [] },
    }))
    Math.random = () => 0
    assert.equal(store.getState().advanceGameDay(store.getState().gameDay.day).ok, true)
    assert.equal(store.getState().mail.gifts.length, 1)
    assert.ok(store.getState().dayNews.some(entry => entry.label === '우편' && entry.value === '선물 도착'))
    assert.deepEqual((await load()).getState().mail.gifts, store.getState().mail.gifts)
  } finally {
    for (const server of servers) await server.close()
    Math.random = originalRandom
    if (previousStorage === undefined) delete globalThis.localStorage
    else globalThis.localStorage = previousStorage
  }
})
