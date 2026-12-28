import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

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

test('story menus unlock around chapter milestones and legacy saves retain access', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getStoryUnlocks, parseChapterTwoPhase } = await vite.ssrLoadModule('/src/data/chapterTwo.ts')
    const { formatDialogue } = await vite.ssrLoadModule('/src/lib/dialogueText.ts')
    assert.deepEqual(getStoryUnlocks('welcome', 'notStarted', true, 1),
      { mail: false, sale: false, exchange: false, book: false, auction: false })
    assert.deepEqual(getStoryUnlocks('waiting', 'notStarted', true, 1),
      { mail: true, sale: false, exchange: false, book: false, auction: false })
    assert.deepEqual(getStoryUnlocks('clues', 'notStarted', true, 2),
      { mail: true, sale: true, exchange: false, book: false, auction: false })
    assert.deepEqual(getStoryUnlocks('craft', 'notStarted', true, 2),
      { mail: true, sale: true, exchange: false, book: false, auction: false })
    assert.equal(getStoryUnlocks('complete', 'craft', true, 2).exchange, false)
    assert.equal(getStoryUnlocks('complete', 'craft', true, 3).exchange, false)
    assert.equal(parseChapterTwoPhase('exchangeIntro'), 'serena')
    assert.equal(getStoryUnlocks('complete', 'appraisal', true, 3).exchange, false)
    assert.equal(getStoryUnlocks('complete', 'exchangeBriefing', true, 3).exchange, false)
    assert.equal(getStoryUnlocks('complete', 'exchange', true, 2).exchange, true)
    assert.equal(getStoryUnlocks('complete', 'complete', true, 3, 'notStarted').auction, false)
    assert.equal(getStoryUnlocks('complete', 'complete', true, 3, 'auction').auction, false)
    assert.equal(getStoryUnlocks('complete', 'complete', true, 3, 'complete').auction, true)
    assert.equal(parseChapterTwoPhase('repair'), 'exchange')
    assert.equal(parseChapterTwoPhase('exchangeBriefing'), 'exchangeBriefing')
    assert.equal(formatDialogue('“감정이 끝났어요.”\n‘교환소’를 열어 볼까요?'), '감정이 끝났어요.\n교환소를 열어 볼까요?')
    assert.deepEqual(getStoryUnlocks('welcome', 'notStarted', false, 1),
      { mail: true, sale: true, exchange: true, book: true, auction: true })
  } finally { await vite.close() }
})

test('chapter two and three persist ordered story progress and recover from storage errors', async () => {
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
    assert.equal(store.getState().chapterTwo, 'craft')
    assert.deepEqual(store.getState().advanceChapterTwo('craft'), { ok: false, reason: 'invalidPhase' })
    const materials = ['soil', 'star', 'wind']
    store.setState(state => ({ inventory: { ...state.inventory, soil: 1, star: 1, wind: 1 } }))
    const craftedChapterTwoStone = store.getState().craftItemFromMaterials(
      materials, [40, 30, 30], 'data:image/png;base64,aGVsbG8=', 'soil', 300,
      markedBoard(materials, 'soil'), 344,
    )
    assert.equal(craftedChapterTwoStone.ok, true)
    assert.equal(store.getState().chapterTwo, 'appraisal')
    assert.equal(store.getState().chapterTwoCraftedItemId, craftedChapterTwoStone.itemId)
    assert.deepEqual(store.getState().advanceChapterTwo('appraisal'), { ok: true })
    assert.equal(store.getState().chapterTwo, 'exchangeBriefing')
    assert.deepEqual(store.getState().advanceChapterTwo('exchangeBriefing'), { ok: true })
    assert.equal(store.getState().chapterTwo, 'exchange')
    assert.deepEqual(store.getState().advanceChapterTwo('exchange'), { ok: false, reason: 'invalidPhase' })
    const { BARTER_OFFERS, getBarterProposal } = await servers.at(-1).ssrLoadModule('/src/data/barter.ts')
    const storyStoneId = craftedChapterTwoStone.itemId
    const selection = { [storyStoneId]: 1 }
    const offer = BARTER_OFFERS[0]
    const proposal = getBarterProposal(offer, 80, selection)
    assert.ok(proposal)
    store.setState(state => ({
      stoneAppraisals: {
        ...state.stoneAppraisals,
        [storyStoneId]: { status: 'completed', buyerId: 'serena', basePrice: 80, finalPrice: 80,
          bonusFeature: null, bonusAmount: 0, outcome: 'different' },
      },
      barter: { day: state.gameDay.date, offer, completed: false, refreshTickets: 0 },
    }))
    const stateBeforeFailedSave = saved.get(storageKey)
    fail = true
    assert.deepEqual(store.getState().completeBarter(proposal.id, selection, store.getState().gameDay.date),
      { ok: false, reason: 'storage' })
    assert.equal(saved.get(storageKey), stateBeforeFailedSave)
    assert.equal(store.getState().chapterTwo, 'exchange')
    assert.equal(store.getState().inventory[storyStoneId], 1)
    fail = false
    assert.deepEqual(store.getState().completeBarter(proposal.id, selection, store.getState().gameDay.date), { ok: true })
    assert.equal(store.getState().chapterTwo, 'complete')
    assert.deepEqual(store.getState().advanceChapterTwo('exchange'), { ok: false, reason: 'invalidPhase' })
    store.setState({ chapterTwo: 'complete' })
    assert.deepEqual(store.getState().advanceChapterFour('notStarted'), { ok: false, reason: 'invalidPhase' })
    assert.deepEqual(store.getState().advanceChapterThree('notStarted'), { ok: true })
    assert.deepEqual(store.getState().advanceChapterThree('edwin'), { ok: true })
    assert.equal(store.getState().chapterThree, 'craft')
    store.setState(state => ({ inventory: { ...state.inventory, soil: 1, star: 1, wind: 1 } }))
    const craftedChapterThreeStone = store.getState().craftItemFromMaterials(
      materials, [40, 30, 30], 'data:image/png;base64,aGVsbG8=', 'soil', 300,
      markedBoard(materials, 'soil'), 344,
    )
    assert.equal(craftedChapterThreeStone.ok, true)
    assert.equal(store.getState().chapterThree, 'appraisal')
    assert.equal(store.getState().chapterThreeCraftedItemId, craftedChapterThreeStone.itemId)
    assert.deepEqual(store.getState().advanceChapterThree('appraisal'), { ok: true })
    assert.equal(store.getState().chapterThree, 'auction')
    fail = true
    assert.deepEqual(store.getState().advanceChapterThree('auction'), { ok: false, reason: 'storage' })
    assert.equal(store.getState().chapterThree, 'auction')
    fail = false
    assert.deepEqual(store.getState().advanceChapterThree('auction'), { ok: true })
    fail = true
    assert.deepEqual(store.getState().advanceChapterFour('notStarted'), { ok: false, reason: 'storage' })
    assert.equal(store.getState().chapterFour, 'notStarted')
    fail = false
    assert.deepEqual(store.getState().advanceChapterFour('notStarted'), { ok: true })
    assert.equal(store.getState().chapterFour, 'mira')
    assert.deepEqual(store.getState().advanceChapterFour('mira'), { ok: true })
    assert.equal(store.getState().chapterFour, 'codex')
    assert.deepEqual(store.getState().advanceChapterFour('codex'), { ok: true })
    assert.equal(store.getState().chapterFour, 'complete')
    const restored = await loadStore()
    assert.equal(restored.getState().progressionEnabled, true)
    assert.equal(restored.getState().chapterTwo, 'complete')
    assert.equal(restored.getState().chapterTwoCraftedItemId, craftedChapterTwoStone.itemId)
    assert.equal(restored.getState().chapterThree, 'complete')
    assert.equal(restored.getState().chapterThreeCraftedItemId, craftedChapterThreeStone.itemId)
    assert.equal(restored.getState().chapterFour, 'complete')
    assert.equal(JSON.parse(saved.get(storageKey)).chapterTwo, 'complete')
    assert.equal(JSON.parse(saved.get(storageKey)).chapterThree, 'complete')
    assert.equal(JSON.parse(saved.get(storageKey)).chapterFour, 'complete')
  } finally {
    for (const vite of servers) await vite.close()
    delete globalThis.localStorage
  }
})

test('Chapter Two remains in the exchange phase when the appraised story stone is not traded', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { BARTER_OFFERS, getBarterProposal } = await vite.ssrLoadModule('/src/data/barter.ts')
    const storyStoneId = 'chapter-two-story-stone'
    const offer = BARTER_OFFERS[0]
    const selection = { soil: 8 }
    const proposal = getBarterProposal(offer, 80, selection)
    assert.ok(proposal)
    const item = {
      id: storyStoneId, name: '스토리 마법석', category: '기타',
      craftedMaterialIds: ['soil', 'star', 'wind'], modifierMaterialId: 'soil',
      liquidSnapshot: 'data:image/png;base64,aGVsbG8=',
    }
    store.setState(state => ({
      chapterTwo: 'exchange',
      chapterTwoCraftedItemId: storyStoneId,
      inventory: { soil: 8, [storyStoneId]: 1 },
      craftedItems: { [storyStoneId]: item },
      stoneAppraisals: {
        [storyStoneId]: { status: 'completed', buyerId: 'serena', basePrice: 80, finalPrice: 80,
          bonusFeature: null, bonusAmount: 0, outcome: 'different' },
      },
      barter: { day: state.gameDay.date, offer, completed: false, refreshTickets: 0 },
    }))
    assert.equal(store.getState().completeBarter(proposal.id, selection, store.getState().gameDay.date).ok, true)
    assert.equal(store.getState().chapterTwo, 'exchange')
  } finally {
    await vite.close()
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
