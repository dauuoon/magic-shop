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
    const { classifyLetter, createLetterReply, addCalendarDays, mailSendBlock } = await server.ssrLoadModule('/src/data/mail.ts')
    assert.equal(classifyLetter('요즘 너무 힘들어요'), 'sad')
    assert.equal(classifyLetter('늘 고마워요'), 'thanks')
    assert.equal(classifyLetter('요즘 어떻게 지내요?'), 'question')
    assert.equal(classifyLetter('오늘 정말 행복해요'), 'positive')
    assert.notEqual(createLetterReply('serena', 10, '고마워요', null), createLetterReply('epic', 10, '고마워요', null))
    assert.notEqual(createLetterReply('serena', 10, '안녕', null), createLetterReply('serena', 30, '안녕', null))
    assert.equal(addCalendarDays('2026-12-31', 2), '2027-01-02')
    assert.equal(mailSendBlock({ letters: [] }, '2026-12-25'), null)
  } finally {
    await server.close()
  }
})
