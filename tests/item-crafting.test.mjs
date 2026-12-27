import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const markedBoard = (ids, leaderId, effect = 'glow') => ({
  version: 3, size: 3, leaderId, mark: { effect, position: [0, 0] },
  placements: [
    { materialId: leaderId, anchor: [0, 0], turns: 0 },
    ...ids.filter(id => id !== leaderId).map((materialId, index) => ({ materialId, anchor: [2, index], turns: 0 })),
  ], effects: [], paths: [],
})
const craftPuzzle = ({ ornament = null, powder = null, frame = 'classic' } = {}) => ({
  size: 4,
  openCells: [[0, 0], [0, 1], [1, 1], [2, 0], [3, 0], [3, 1], [0, 2], [1, 2]],
  marks: [{ position: [1, 1], effect: 'ward' }],
  frameMark: { position: [2, 0], frame },
  ornament,
  ...(powder ? { powder } : {}),
})
const craftPlacements = ({ ornament = false } = {}) => [
  { materialId: 'flower', anchor: [0, 0], turns: 0 },
  { materialId: 'wind', anchor: [2, 0], turns: 0 },
  { materialId: 'star', anchor: ornament ? [0, 2] : [3, 1], turns: 0 },
]

test('magic stone targets and rarity boundaries use truncated tenths', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { MAGIC_STONE_TARGETS, getMagicStoneGoalHalfWidth, getMagicStoneRarity, formatMagicStoneTargetHint, getMagicStoneHintMask, formatDiscoveredMagicStoneTarget } = await vite.ssrLoadModule('/src/data/magicStoneBalance.ts')
    const { getMixTenths } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    assert.deepEqual(MAGIC_STONE_TARGETS, {
      flower: 243, leaf: 192, soil: 344, water: 392, fire: 226, wind: 147,
      star: 214, moon: 362, light: 275, magic: 293, ether: 318, gem: 261,
    })
    for (const [level, halfWidth] of [[1, 60], [4, 60], [5, 30], [9, 30], [10, 10], [99, 10]]) {
      assert.equal(getMagicStoneGoalHalfWidth(level), halfWidth)
      for (const target of Object.values(MAGIC_STONE_TARGETS)) {
        for (const direction of [-1, 1]) {
          for (const [difference, rarity] of [[0, 'legendary'], [halfWidth, 'legendary'], [halfWidth + 1, 'epic'], [halfWidth * 3, 'epic'], [halfWidth * 3 + 1, 'rare'], [halfWidth * 6, 'rare'], [halfWidth * 6 + 1, 'common']]) {
            assert.equal(getMagicStoneRarity(target + direction * difference, target, level), rarity)
          }
        }
      }
    }
    assert.equal(getMixTenths(25.3999), 253)
    assert.equal(getMagicStoneRarity(getMixTenths(25.3999), 243, 10), 'legendary')
    assert.equal(getMagicStoneRarity(getMixTenths(25.4), 243, 10), 'epic')
    assert.equal(formatMagicStoneTargetHint(112, 218), '?1.?%')
    assert.equal(formatMagicStoneTargetHint(218, 218), '21.8%')
    assert.equal(formatMagicStoneTargetHint(999, 218), '??.?%')
    assert.equal(formatMagicStoneTargetHint(1000, 100), '?0.0%')
    const firstHint = getMagicStoneHintMask(300, 344)
    const secondHint = getMagicStoneHintMask(142, 344)
    const thirdHint = getMagicStoneHintMask(104, 344)
    assert.equal(formatDiscoveredMagicStoneTarget(344, firstHint), '3?.?%')
    assert.equal(formatDiscoveredMagicStoneTarget(344, firstHint | secondHint), '34.?%')
    assert.equal(formatDiscoveredMagicStoneTarget(344, firstHint | secondHint | thirdHint), '34.4%')
  } finally {
    await vite.close()
  }
})

test('target bands follow 4:3:2:1 for easy materials and shift upward with difficulty', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getMagicStoneTargetWeights, rollMagicStoneTarget, isMagicStoneTarget } = await vite.ssrLoadModule('/src/data/magicStoneBalance.ts')
    const easy = ['flower', 'leaf', 'soil']
    const hard = ['gem', 'fire', 'light']
    const easyWeights = getMagicStoneTargetWeights(easy)
    const hardWeights = getMagicStoneTargetWeights(hard)
    assert.deepEqual(easyWeights, [4, 3, 2, 1])
    assert.ok(hardWeights[0] < easyWeights[0])
    assert.ok(hardWeights[2] > easyWeights[2] && hardWeights[3] > easyWeights[3])
    assert.ok(Math.abs(hardWeights.reduce((sum, weight) => sum + weight, 0) - 10) < 1e-10)
    assert.deepEqual(getMagicStoneTargetWeights(['soil', 'flower', 'leaf']), easyWeights)
    assert.deepEqual(getMagicStoneTargetWeights(['water', 'flower', 'leaf']), easyWeights)
    const oneHard = getMagicStoneTargetWeights(['star', 'flower', 'leaf'])
    const twoHard = getMagicStoneTargetWeights(['star', 'wind', 'flower'])
    assert.ok(oneHard[0] < easyWeights[0] && oneHard[3] > easyWeights[3])
    assert.ok(twoHard[0] < oneHard[0] && twoHard[3] > oneHard[3])
    assert.throws(() => getMagicStoneTargetWeights(['flower', 'flower', 'leaf']))
    assert.throws(() => getMagicStoneTargetWeights(['flower', 'leaf', 'unknown']))
    for (const [roll, start] of [[0, 300], [0.4, 500], [0.7, 700], [0.9, 900]]) {
      for (const [within, expected] of [[0, start], [0.999, start + 99]]) {
        const values = [roll, within]
        assert.equal(rollMagicStoneTarget(easy, () => values.shift()), expected)
        assert.equal(isMagicStoneTarget(expected), true)
      }
    }
    for (const value of [-1, 299, 400, 499, 600, 800, 1000, 300.5]) assert.equal(isMagicStoneTarget(value), false)
  } finally {
    await vite.close()
  }
})

test('crafted rarity uses the same level-dependent goal band and persists', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const ids = ['soil', 'star', 'wind']
    const board = markedBoard(ids, 'soil')
    for (const [level, mix, rarity] of [[1, 404, 'legendary'], [5, 404, 'epic'], [10, 404, 'rare']]) {
      store.setState({ level, inventory: { soil: 1, star: 1, wind: 1 } })
      const result = store.getState().craftItemFromMaterials(ids, [40, 30, 30], 'data:image/png;base64,aGVsbG8=', 'soil', mix, board, 344)
      assert.equal(result.ok, true)
      const item = store.getState().craftedItems[result.itemId]
      assert.equal(item.rarity, rarity)
      assert.equal(item.mixTenths, mix)
      assert.equal(item.targetMixTenths, 344)
      assert.equal(JSON.parse(saved.get('spiria.game-state.v1')).craftedItems[result.itemId].rarity, rarity)
      assert.deepEqual(ids.map(id => store.getState().inventory[id]), [0, 0, 0])
    }
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})

test('a straight soil leader survives crafting and reload', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { evaluateMarkedBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const ids = ['wind', 'soil', 'star']
    const board = evaluateMarkedBoard([
      { materialId: 'soil', anchor: [0, 0], turns: 1 },
      { materialId: 'wind', anchor: [1, 0], turns: 0 },
      { materialId: 'star', anchor: [2, 0], turns: 0 },
    ], 'soil', { effect: 'ward', position: [0, 2] }, 'line')
    const firstBuyer = store.getState().buyerId
    assert.equal(JSON.parse(saved.get('spiria.game-state.v1')).buyerId, firstBuyer)
    store.getState().openTrade('sale', 'main')
    store.getState().returnFromTrade()
    assert.equal(store.getState().buyerId, firstBuyer)
    store.setState({ inventory: { wind: 1, soil: 1, star: 1 } })
    assert.equal(store.getState().craftItemFromMaterials(ids, [34, 33, 33], 'data:image/png;base64,aGVsbG8=', 'soil', 300, board, 344).ok, false)
    assert.equal(store.getState().buyerId, firstBuyer)
    const result = store.getState().craftItemFromMaterials(ids, [30, 40, 30], 'data:image/png;base64,aGVsbG8=', 'soil', 300, board, 344)
    assert.equal(result.ok, true)
    const secondBuyer = firstBuyer === 'serena' ? 'edwin' : 'serena'
    assert.equal(store.getState().buyerId, secondBuyer)
    assert.equal(JSON.parse(saved.get('spiria.game-state.v1')).buyerId, secondBuyer)
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [0, 0, 0])
    assert.deepEqual(JSON.parse(saved.get('spiria.game-state.v1')).craftedItems[result.itemId].runeBoard, board)
    const reloadVite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    try {
      const { default: reloaded } = await reloadVite.ssrLoadModule('/src/lib/store.ts')
      assert.deepEqual(reloaded.getState().craftedItems[result.itemId].runeBoard, board)
      assert.equal(reloaded.getState().buyerId, secondBuyer)
      reloaded.setState({ inventory: { wind: 1, soil: 1, star: 1 } })
      assert.equal(reloaded.getState().craftItemFromMaterials(ids, [30, 40, 30], 'data:image/png;base64,aGVsbG8=', 'soil', 300, board, 344).ok, true)
      assert.equal(reloaded.getState().buyerId, firstBuyer)
    } finally {
      await reloadVite.close()
    }
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})

test('new random targets preserve previous hints and survive reload', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  let itemId
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const ids = ['soil', 'star', 'wind']
    store.setState({
      level: 10,
      inventory: { soil: 1, star: 1, wind: 1 },
      magicStoneHints: { soil: { targetTenths: 344, mask: 3 } },
    })
    const result = store.getState().craftItemFromMaterials(ids, [40, 30, 30], 'data:image/png;base64,aGVsbG8=', 'soil', 905, markedBoard(ids, 'soil'), 900)
    assert.equal(result.ok, true)
    itemId = result.itemId
    assert.deepEqual(store.getState().magicStoneHints.soil, { targetTenths: 344, mask: 3 })
    assert.equal(store.getState().craftedItems[itemId].rarity, 'legendary')
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [0, 0, 0])
  } finally {
    await vite.close()
  }
  const reload = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await reload.ssrLoadModule('/src/lib/store.ts')
    assert.equal(store.getState().craftedItems[itemId].targetMixTenths, 900)
    assert.equal(store.getState().craftedItems[itemId].rarity, 'legendary')
    assert.deepEqual(store.getState().magicStoneHints.soil, { targetTenths: 344, mask: 3 })
  } finally {
    await reload.close()
    delete globalThis.localStorage
  }
})

test('appraised stone auctions and rune technique unlock are atomic and persist', async () => {
  const saved = new Map()
  let failWrites = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => {
      if (failWrites) throw new Error('Storage unavailable')
      saved.set(key, String(value))
    },
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  let itemId
  let salePrice
  try {
    const { getAppraisal } = await vite.ssrLoadModule('/src/data/trade.ts')
    const { rerollRuneMark } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const ids = ['soil', 'star', 'wind']
    const board = markedBoard(ids, 'soil')
    for (const [rarity, base] of [['common', 80], ['rare', 120], ['epic', 170], ['legendary', 240]]) {
      assert.equal(getAppraisal({ rarity, connectionScore: 2 }), base + 30)
    }
    assert.equal(getAppraisal({}), 80)
    for (const effect of ['ward', 'glow', 'stable']) {
      for (const random of [() => 0, () => 0.999]) {
        const next = rerollRuneMark({ effect, position: [1, 2] }, random)
        assert.notEqual(next.effect, effect)
        assert.deepEqual(next.position, [1, 2])
      }
    }
    store.setState({ level: 10, coins: 1480, buyerId: 'edwin', inventory: { soil: 1, star: 1, wind: 1 } })
    assert.equal(store.getState().unlockRuneReroll().reason, 'insufficientCoins')
    const result = store.getState().craftItemFromMaterials(ids, [40, 30, 30], 'data:image/png;base64,aGVsbG8=', 'soil', 300, board, 300)
    assert.equal(result.ok, true)
    assert.equal(store.getState().buyerId, 'serena')
    itemId = result.itemId
    assert.equal(store.getState().craftedItems[itemId].connectionScore, 2)
    assert.equal(store.getState().startStoneAppraisal(itemId).ok, true)
    assert.equal(store.getState().startStoneAppraisalClock(itemId).ok, true)
    assert.equal(store.getState().completeStoneAppraisal(itemId, 'frame').ok, true)
    assert.equal(store.getState().stoneAppraisals[itemId].finalPrice, 270)
    store.setState({ auction: { ...store.getState().auction, tickets: 1 } })
    assert.equal(store.getState().startAuction(itemId).ok, true)
    for (let round = 0; round < 30 && store.getState().auction.active.phase === 'live'; round++) store.getState().advanceAuction()
    const active = store.getState().auction.active
    store.setState({ auction: { ...store.getState().auction, active: { ...active, participants: [
      { id: 'test', name: '입찰자', preference: '', kind: 'frame', value: 'rounded', baseMultiplier: 10, bonusMultiplier: 0 },
    ] } } })
    const originalRandom = Math.random
    const randomValues = [0, 0]
    Math.random = () => randomValues.shift() ?? 0
    try { assert.equal(store.getState().callAuctionBid('reassure').ok, true) } finally { Math.random = originalRandom }
    salePrice = store.getState().auction.active.bids.at(-1).amount
    assert.ok(salePrice >= 270)
    failWrites = true
    assert.equal(store.getState().settleAuction().reason, 'storage')
    assert.equal(store.getState().coins, 1480)
    assert.equal(store.getState().inventory[itemId], 1)
    failWrites = false
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().coins, 1480 + salePrice)
    assert.equal(store.getState().inventory[itemId], 0)
    assert.equal(store.getState().settleAuction().ok, true)
    assert.equal(store.getState().coins, 1480 + salePrice)
    assert.equal(store.getState().startStoneAppraisal(itemId).reason, 'notOwned')
    failWrites = true
    assert.equal(store.getState().unlockRuneReroll().reason, 'storage')
    assert.equal(store.getState().coins, 1480 + salePrice)
    assert.equal(store.getState().runeRerollUnlocked, false)
    failWrites = false
    assert.equal(store.getState().unlockRuneReroll().ok, true)
    assert.equal(store.getState().coins, salePrice - 20)
    assert.equal(store.getState().unlockRuneReroll().reason, 'alreadyUnlocked')
    store.getState().addCoins(1)
  } finally {
    await vite.close()
  }
  const reload = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await reload.ssrLoadModule('/src/lib/store.ts')
    assert.equal(store.getState().coins, salePrice - 19)
    assert.equal(store.getState().inventory[itemId], 0)
    assert.equal(store.getState().runeRerollUnlocked, true)
    store.getState().resetGameData()
    assert.equal(store.getState().runeRerollUnlocked, false)
    assert.deepEqual(store.getState().stoneAppraisals, {})
  } finally {
    await reload.close()
    delete globalThis.localStorage
  }
})

test('discovered target digits accumulate and survive item removal and reload', async () => {
  const saved = new Map([['spiria.game-state.v1', JSON.stringify({
    inventory: { star: 2, soil: 2, wind: 2, crafted_soil_star_wind_soil_1: 1 },
    craftedItems: {
      crafted_soil_star_wind_soil_1: {
        id: 'crafted_soil_star_wind_soil_1', name: '묵직한 바람별흙', category: '기타',
        craftedMaterialIds: ['soil', 'star', 'wind'], modifierMaterialId: 'soil',
        liquidSnapshot: 'data:image/png;base64,aGVsbG8=', rarity: 'common', mixTenths: 300, targetMixTenths: 344,
      },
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
    assert.deepEqual(store.getState().magicStoneHints.soil, { targetTenths: 344, mask: 1 })
    assert.equal(JSON.parse(saved.get('spiria.game-state.v1')).magicStoneHints.soil.mask, 1)
    const craft = mix => store.getState().craftItemFromMaterials(
      ['soil', 'star', 'wind'], [40, 30, 30], 'data:image/png;base64,aGVsbG8=', 'soil', mix, markedBoard(['soil', 'star', 'wind'], 'soil'), 344,
    )
    assert.equal(craft(142).ok, true)
    assert.equal(store.getState().magicStoneHints.soil.mask, 3)
    assert.equal(craft(104).ok, true)
    assert.equal(store.getState().magicStoneHints.soil.mask, 7)
    const data = JSON.parse(saved.get('spiria.game-state.v1'))
    data.craftedItems = {}
    data.inventory = {}
    saved.set('spiria.game-state.v1', JSON.stringify(data))
  } finally {
    await vite.close()
  }
  const reload = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await reload.ssrLoadModule('/src/lib/store.ts')
    assert.deepEqual(store.getState().magicStoneHints.soil, { targetTenths: 344, mask: 7 })
    store.getState().resetGameData()
    assert.deepEqual(store.getState().magicStoneHints, {})
  } finally {
    await reload.close()
    delete globalThis.localStorage
  }
})

test('powder marks grant only the covered amount and persist with the craft draft', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  let vite
  try {
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    const { createRunePuzzle, evaluateCraftBoard, parseCraftRuneBoard, parseRunePuzzle } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    let { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    for (const [roll, amount] of [[.01, 10], [.26, 30], [.51, 60], [.76, 90]]) {
      let first = true
      const generated = createRunePuzzle('corner', () => {
        if (first) { first = false; return .4 }
        return roll
      })
      assert.equal(generated.powder.amount, amount)
      assert.deepEqual(parseRunePuzzle(generated, 'corner'), generated)
      assert.notDeepEqual(generated.powder.position, generated.marks[0].position)
    }
    const absentRandoms = [.95]
    assert.equal(createRunePuzzle('corner', () => absentRandoms.shift() ?? 0).powder, null)
    const bothRandoms = [.7]
    const both = createRunePuzzle('corner', () => bothRandoms.shift() ?? 0)
    assert.ok(both.ornament && both.powder)
    assert.notDeepEqual(both.powder.position, both.ornament.position)
    assert.deepEqual(parseRunePuzzle(both, 'corner'), both)
    const ids = ['flower', 'wind', 'star']
    const puzzle = craftPuzzle({ powder: { position: [3, 0], amount: 10 } })
    const placements = craftPlacements()
    const board = evaluateCraftBoard(placements, 'flower', 'corner', puzzle, 'wind')
    const uncovered = evaluateCraftBoard(placements.map(p => p.materialId === 'wind' ? { ...p, anchor: [1, 0] } : p), 'flower', 'corner', puzzle, 'wind')
    assert.equal(board.powderAmount, 10)
    assert.equal(uncovered.powderAmount, undefined)
    assert.deepEqual(parseCraftRuneBoard(board, ids, 'flower'), board)
    assert.equal(parseRunePuzzle({ ...puzzle, powder: { position: [1, 1], amount: 10 } }, 'corner'), null)
    assert.equal(parseRunePuzzle({ ...puzzle, powder: { position: [2, 0], amount: 100 } }, 'corner'), null)
    const draft = { materialIds: ids, ratios: [40, 30, 30], modifierId: ids[0], leaderShape: 'corner', targetTenths: 343, puzzle, placements }
    const paint = { type: 'gold', points: Array.from({ length: 10 }, (_, i) => [300 + i, 400]) }
    store.setState({ inventory: { flower: 1, wind: 1, star: 1 } })
    assert.equal(store.getState().saveCraftDraft({ ...draft, glowPaint: paint }).ok, true)
    assert.equal(store.getState().saveCraftDraft({ ...draft, glowPaint: { ...paint, points: [...paint.points, [400, 400]] } }).reason, 'invalidSelection')
    assert.equal(store.getState().saveCraftDraft({ ...draft, placements: uncovered.placements, glowPaint: paint }).reason, 'invalidSelection')
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.deepEqual(store.getState().craftDraft.glowPaint, paint)
    assert.deepEqual(store.getState().craftDraft.puzzle.powder, puzzle.powder)
    const overflow = { ...paint, points: [...paint.points, [400, 400]] }
    assert.equal(store.getState().craftItemFromMaterials(ids, draft.ratios, 'data:image/png;base64,aGVsbG8=', 'flower', 343, board, 343, 'classic', undefined, overflow).reason, 'invalidSelection')
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [1, 1, 1])
    const result = store.getState().craftItemFromMaterials(ids, draft.ratios, 'data:image/png;base64,aGVsbG8=', 'flower', 343, board, 343, 'classic', undefined, paint)
    assert.equal(result.ok, true)
    assert.equal(store.getState().craftedItems[result.itemId].glowType, 'gold')
  } finally {
    if (vite) await vite.close()
    delete globalThis.localStorage
  }
})

test('painted glitter paths persist independently of the marked block and remain cosmetic', async () => {
  const saved = new Map()
  let fail = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw new Error('storage unavailable'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  const ids = ['flower', 'wind', 'star']
  const puzzle = craftPuzzle()
  const placements = craftPlacements()
  const draft = { materialIds: ids, ratios: [40, 30, 30], modifierId: ids[0], leaderShape: 'corner', targetTenths: 343, puzzle, placements }
  let vite
  try {
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    let { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { evaluateCraftBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const { isStoneSurface, parseGlowPaint, getGlowPowderPointLimit, MAX_GLOW_POINTS } = await vite.ssrLoadModule('/src/data/glowPowder.ts')
    const { parseCraftDraft } = await vite.ssrLoadModule('/src/lib/craftDraft.ts')
    const board = evaluateCraftBoard(placements, 'flower', 'corner', puzzle, 'wind')
    store.setState({ inventory: { flower: 6, wind: 6, star: 6 } })
    const created = []
    const types = ['starlight', 'silver', 'gold', 'ripple', 'ember']
    for (const type of types) {
      if (store.getState().gameDay.pending) assert.equal(store.getState().confirmDayResult().ok, true)
      const paint = { type, points: [[300, 400], [350, 420], [400, 440]] }
      assert.equal(store.getState().saveCraftDraft({ ...draft, glowPaint: paint }).ok, true)
      assert.deepEqual(store.getState().craftDraft.glowPaint, paint)
      fail = true
      assert.equal(store.getState().saveCraftDraft({ ...draft, glowPaint: null }).reason, 'storage')
      assert.deepEqual(store.getState().craftDraft.glowPaint, paint)
      fail = false
      const craft = glow => store.getState().craftItemFromMaterials(ids, draft.ratios, 'data:image/png;base64,aGVsbG8=', 'flower', 343, board, 343, 'classic', undefined, glow)
      assert.equal(craft(null).reason, 'invalidSelection')
      fail = true
      assert.equal(craft(paint).reason, 'storage')
      assert.deepEqual(store.getState().craftDraft.glowPaint, paint)
      fail = false
      const result = craft(paint)
      assert.equal(result.ok, true)
      created.push(result.itemId)
      assert.equal(store.getState().craftedItems[result.itemId].glowType, type)
      assert.deepEqual(store.getState().craftedItems[result.itemId].glowPoints, paint.points)
    }
    assert.equal(parseGlowPaint({ type: 'ember', points: Array(MAX_GLOW_POINTS + 1).fill([500, 500]) }), null)
    assert.deepEqual([10, 30, 60, 90].map(getGlowPowderPointLimit), [5, 15, 30, 45])
    assert.equal(parseGlowPaint({ type: 'ember', points: [[-1, 500]] }), null)
    assert.equal(isStoneSurface(.5, .5, 'classic'), true)
    assert.equal(isStoneSurface(0, 0, 'classic'), false)
    assert.equal(isStoneSurface(.5, .05, 'classic'), true)
    assert.equal(isStoneSurface(.1, .2, 'classic'), false)
    assert.equal(isStoneSurface(.5, .5, 'rounded'), true)
    assert.equal(isStoneSurface(.08, .08, 'rounded'), false)
    assert.equal(isStoneSurface(.5, .075, 'rounded'), true)
    assert.equal(isStoneSurface(.5, .08, 'circle'), true)
    assert.equal(isStoneSurface(.1, .1, 'circle'), false)
    const { default: StoneGlitter } = await vite.ssrLoadModule('/src/components/StoneGlitter.tsx')
    const glitter = renderToStaticMarkup(React.createElement(StoneGlitter, { type: 'starlight', points: [[500, 500]], animated: true }))
    assert.equal((glitter.match(/<circle /g) ?? []).length, 6)
    assert.doesNotMatch(glitter, /<path /)
    assert.equal(parseCraftDraft({ ...draft, powderCoating: { type: 'ripple', materialId: 'wind' } }).glowPaint.type, 'ripple')
    assert.equal(parseCraftDraft(draft).puzzle.frameMark.frame, 'classic')
    assert.equal(parseCraftDraft({ ...draft, frame: null }).puzzle.frameMark.frame, 'classic')
    assert.equal(store.getState().saveCraftDraft(draft).ok, true)
    const withoutPowder = store.getState().craftItemFromMaterials(ids, draft.ratios, 'data:image/png;base64,aGVsbG8=', 'flower', 343, board, 343)
    assert.equal(withoutPowder.ok, true)
    assert.equal(store.getState().craftedItems[withoutPowder.itemId].glowType, null)
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.deepEqual(created.map(id => store.getState().craftedItems[id].glowType), types)
    for (const id of created) assert.deepEqual(store.getState().craftedItems[id].glowPoints, [[300, 400], [350, 420], [400, 440]])
    assert.equal(store.getState().craftedItems[withoutPowder.itemId].glowType, null)
    const { TradeStoneIcon } = await vite.ssrLoadModule('/src/components/TradeStoneBag.tsx')
    for (const id of created) {
      const item = store.getState().craftedItems[id]
      const html = renderToStaticMarkup(React.createElement(TradeStoneIcon, { item, className: '' }))
      assert.match(html, /stone-glitter/)
      assert.equal((html.match(/class="stone-glitter-cluster"/g) ?? []).length, 3)
      assert.doesNotMatch(html, /stone-engraving-glow/)
    }
    const { getAppraisal } = await vite.ssrLoadModule('/src/data/trade.ts')
    const item = store.getState().craftedItems[created[0]]
    assert.equal(getAppraisal(item), getAppraisal({ ...item, glowType: null }) + 10)
  } finally {
    if (vite) await vite.close()
    delete globalThis.localStorage
  }
})

test('stone bag detail orders feature tags and omits the redundant labels', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { default: InventoryScreen } = await vite.ssrLoadModule('/src/components/InventoryScreen.tsx')
    const state = store.getInitialState()
    const id = 'crafted_test_stone'
    state.craftedItems = { [id]: {
      id, name: '테스트 마법석', category: '기타', craftedMaterialIds: ['flower', 'wind', 'star'],
      modifierMaterialId: 'flower', liquidSnapshot: 'data:image/png;base64,aGVsbG8=', rarity: 'rare', frame: 'classic',
      glowType: 'silver', runeBoard: { size: 4, placements: [], effects: ['ward'], paths: [], ornament: 'butterfly' },
    } }
    state.inventory = { [id]: 1 }
    state.bagSelectedItemId = id
    state.stoneAppraisals = {}
    const html = renderToStaticMarkup(React.createElement(InventoryScreen)).replace(/<!--.*?-->/g, '')
    const detail = html.slice(html.indexOf('테스트 마법석 ('))
    const labels = ['레어</span>', '육각형</span>', '보호</span>', '실버 가루</span>', '은빛 나비 장식</span>']
    const positions = labels.map(label => detail.indexOf(label))
    assert.ok(positions.every(index => index >= 0))
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b))
    assert.doesNotMatch(detail, />기타<\/span>|육각형 틀|세공 ·|세공 효과 ·|미감정|경매 출품 · 경매권 1장/)
    assert.match(detail, />경매 출품<\/button>/)
    state.stoneAppraisals = { [id]: { status: 'completed', buyerId: 'edwin', basePrice: 100, finalPrice: 100, bonusFeature: null, bonusAmount: 0, outcome: 'different' } }
    const appraised = renderToStaticMarkup(React.createElement(InventoryScreen)).replace(/<!--.*?-->/g, '')
    assert.match(appraised, /aria-label="100골드"/)
    assert.match(appraised, /assets\/particle\/money\.png/)
  } finally {
    await vite.close()
  }
})

test('blocked cell removal persists atomically and legacy powder permits any chosen color', async () => {
  const saved = new Map()
  let fail = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw new Error('storage unavailable'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  const ids = ['flower', 'wind', 'star']
  const puzzle = craftPuzzle({ powder: { position: [3, 0], amount: 10, type: 'gold' } })
  const placements = craftPlacements()
  const draft = { materialIds: ids, ratios: [40, 30, 30], modifierId: ids[0], leaderShape: 'corner', targetTenths: 343,
    puzzle, placements, rotationPurchased: false }
  let vite
  try {
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    let { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    store.setState({ coins: 29, inventory: { flower: 1, wind: 1, star: 1 } })
    assert.equal(store.getState().saveCraftDraft(draft).ok, true)
    const { default: RuneBoardScreen } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    const markup = renderToStaticMarkup(React.createElement(RuneBoardScreen, {
      materialIds: ids, ratios: draft.ratios, modifierId: ids[0], secondaryId: ids[1], leaderShape: draft.leaderShape,
      ...puzzle, initialBoard: null, onRemoveBlockedCell: () => ({ ok: true }), onBack: () => {}, onContinue: () => {},
    }))
    assert.match(markup, /막힌 칸 제거 30골드/)
    assert.equal(store.getState().removeCraftBlockedCell([3, 2]).reason, 'insufficientCoins')
    assert.equal(store.getState().coins, 29)
    assert.equal(store.getState().saveCraftDraft({ ...draft, puzzle: { ...puzzle, openCells: [...puzzle.openCells, [3, 2]] } }).reason, 'invalidSelection')
    assert.equal(store.getState().saveCraftDraft({ ...draft, glowPaint: { type: 'silver', points: [[300, 400]] } }).ok, true)
    store.setState({ coins: 30 })
    const previous = saved.get('spiria.game-state.v1')
    fail = true
    assert.equal(store.getState().removeCraftBlockedCell([3, 2]).reason, 'storage')
    assert.equal(store.getState().coins, 30)
    assert.equal(store.getState().craftDraft.puzzle.openCells.length, 8)
    assert.equal(saved.get('spiria.game-state.v1'), previous)
    fail = false
    assert.equal(store.getState().removeCraftBlockedCell([3, 2]).ok, true)
    assert.equal(store.getState().coins, 0)
    assert.equal(store.getState().removeCraftBlockedCell([3, 2]).reason, 'invalidSelection')
    assert.equal(store.getState().removeCraftBlockedCell([0, 0]).reason, 'invalidSelection')
    assert.equal(store.getState().removeCraftBlockedCell([4, 0]).reason, 'invalidSelection')
    assert.equal(store.getState().removeCraftBlockedCell([2, 1]).reason, 'insufficientCoins')
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.equal(store.getState().coins, 0)
    assert.deepEqual(store.getState().craftDraft.puzzle.openCells.at(-1), [3, 2])
    assert.equal(store.getState().craftDraft.glowPaint.type, 'silver')
    const { evaluateCraftBoard, parseCraftRuneBoard, canPlaceOpenRune } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    assert.equal(canPlaceOpenRune({ materialId: 'flower', anchor: [0, 0], turns: 0 }, [], 'flower', 'corner', store.getState().craftDraft.puzzle.openCells, 4), true)
    const { parseCraftDraft } = await vite.ssrLoadModule('/src/lib/craftDraft.ts')
    assert.ok(parseCraftDraft({ ...draft, placements: [{ materialId: 'flower', anchor: [0, 0], turns: 0 }] }))
    store.setState({ coins: 45 })
    assert.equal(store.getState().removeCraftBlockedCell([3, 3]).ok, true)
    assert.equal(store.getState().coins, 15)
    const board = evaluateCraftBoard(store.getState().craftDraft.placements, ids[0], 'corner', store.getState().craftDraft.puzzle, 'wind')
    assert.deepEqual(parseCraftRuneBoard(board, ids, ids[0]), board)
    const result = store.getState().craftItemFromMaterials(ids, draft.ratios, 'data:image/png;base64,aGVsbG8=', 'flower', 343, board, 343, 'classic', undefined, store.getState().craftDraft.glowPaint)
    assert.equal(result.ok, true)
    assert.equal(store.getState().craftedItems[result.itemId].glowType, 'silver')
    assert.equal(store.getState().craftedItems[result.itemId].runeBoard.openCells.length, 10)
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.equal(store.getState().craftedItems[result.itemId].runeBoard.openCells.length, 10)
    assert.equal(store.getState().saveCraftDraft(draft).ok, true)
    assert.equal(store.getState().saveCraftDraft(null).ok, true)
  } finally {
    if (vite) await vite.close()
    delete globalThis.localStorage
  }
})

test('craft drafts restore partial placements and atomically persist optional ornament positions', async () => {
  const saved = new Map()
  let fail = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw new Error('storage unavailable'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  const ids = ['flower', 'wind', 'star']
  const puzzle = craftPuzzle({ ornament: { kind: 'butterfly', position: [0, 2] }, frame: 'rounded' })
  const placements = craftPlacements({ ornament: true })
  const draft = { materialIds: ids, ratios: [40, 30, 30], modifierId: ids[0], leaderShape: 'corner', targetTenths: 343, puzzle, placements: [] }
  let vite
  try {
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    let { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    store.setState({ inventory: { flower: 4, wind: 4, star: 4 } })
    assert.equal(store.getState().saveCraftDraft(draft).ok, true)
    const partial = { ...draft, placements: placements.slice(0, 1) }
    assert.equal(store.getState().saveCraftDraft(partial).ok, true)
    const previous = saved.get('spiria.game-state.v1')
    fail = true
    assert.deepEqual(store.getState().saveCraftDraft({ ...draft, placements }), { ok: false, reason: 'storage' })
    assert.deepEqual(store.getState().saveCraftDraft(null), { ok: false, reason: 'storage' })
    assert.deepEqual(store.getState().craftDraft, partial)
    assert.equal(saved.get('spiria.game-state.v1'), previous)
    fail = false
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.deepEqual(store.getState().craftDraft, partial)
    const { default: CraftScreen } = await vite.ssrLoadModule('/src/components/CraftScreen.tsx')
    const resumed = renderToStaticMarkup(React.createElement(CraftScreen))
    assert.equal((resumed.match(/data-rune-cell="true"/g) ?? []).length, 16)
    assert.match(resumed, /<strong>은빛 나비 장식<\/strong> 미획득/)
    const { evaluateCraftBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    assert.equal(store.getState().saveCraftDraft({ ...draft, placements: [placements[0], placements[0]] }).reason, 'invalidSelection')
    assert.deepEqual(store.getState().craftDraft, partial)
    assert.equal(store.getState().saveCraftDraft({ ...draft, placements }).ok, true)
    const board = evaluateCraftBoard(placements, ids[0], 'corner', puzzle, ids[1])
    const craft = (value, frame = 'rounded', position) => store.getState().craftItemFromMaterials(ids, [40, 30, 30], 'data:image/png;base64,aGVsbG8=', ids[0], 343, value, 343, frame, position)
    assert.equal(craft({ ...board, mark: { ...board.mark, effect: 'glow' } }).reason, 'invalidSelection')
    assert.equal(craft(board, 'rounded', 'center').reason, 'invalidSelection')
    assert.equal(craft(board, 'classic', 'top').reason, 'invalidSelection')
    const beforeCraft = saved.get('spiria.game-state.v1')
    fail = true
    assert.equal(craft(board, 'rounded', 'top').reason, 'storage')
    assert.deepEqual(store.getState().craftDraft.placements, placements)
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [4, 4, 4])
    assert.equal(saved.get('spiria.game-state.v1'), beforeCraft)
    fail = false
    const result = craft(board, 'rounded', 'top')
    assert.equal(result.ok, true)
    assert.equal(store.getState().craftDraft, null)
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [3, 3, 3])
    assert.equal(store.getState().craftedItems[result.itemId].runeBoard.ornament, 'butterfly')
    assert.equal(store.getState().craftedItems[result.itemId].ornamentPosition, 'top')
    assert.equal(store.getState().saveCraftDraft({ ...draft, placements }).ok, true)
    const rounded = craft(board, 'rounded', 'left')
    assert.equal(rounded.ok, true)
    assert.equal(store.getState().saveCraftDraft({ ...draft, placements }).ok, true)
    const defaultPosition = craft(board)
    assert.equal(defaultPosition.ok, true)
    assert.equal(store.getState().craftedItems[defaultPosition.itemId].ornamentPosition, undefined)
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [1, 1, 1])
    assert.equal(store.getState().confirmDayResult().ok, true)
    const engravingOnly = craftPlacements()
    assert.equal(store.getState().saveCraftDraft({ ...draft, placements: engravingOnly }).ok, true)
    const plainBoard = evaluateCraftBoard(engravingOnly, ids[0], 'corner', puzzle, ids[1])
    assert.equal(craft(plainBoard, 'rounded', 'right').reason, 'invalidSelection')
    const plain = craft(plainBoard)
    assert.equal(plain.ok, true)
    assert.equal(store.getState().craftedItems[plain.itemId].runeBoard.ornament, undefined)
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [0, 0, 0])
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.equal(store.getState().craftDraft, null)
    assert.equal(store.getState().craftedItems[result.itemId].runeBoard.ornament, 'butterfly')
    assert.equal(store.getState().craftedItems[result.itemId].ornamentPosition, 'top')
    assert.equal(store.getState().craftedItems[rounded.itemId].frame, 'rounded')
    assert.equal(store.getState().craftedItems[rounded.itemId].ornamentPosition, 'left')
    assert.equal(store.getState().craftedItems[defaultPosition.itemId].ornamentPosition, undefined)
    assert.equal(store.getState().craftedItems[plain.itemId].runeBoard.ornament, undefined)
    const { default: CraftedItemIcon } = await vite.ssrLoadModule('/src/components/CraftedItemIcon.tsx')
    const { TradeStoneIcon } = await vite.ssrLoadModule('/src/components/TradeStoneBag.tsx')
    const { getOrnamentPlacement } = await vite.ssrLoadModule('/src/data/stoneOrnaments.ts')
    const { getAppraisal, createCompletedAppraisal, getAuctionParticipants, participantMatches } = await vite.ssrLoadModule('/src/data/trade.ts')
    const original = store.getState().craftedItems[result.itemId]
    for (const position of ['top', 'right', 'bottom', 'left', undefined]) {
      const item = { ...original, ornamentPosition: position }
      assert.equal(getAppraisal(item), getAppraisal(original))
      assert.deepEqual(createCompletedAppraisal(item, 'serena', 'engraving'), createCompletedAppraisal(original, 'serena', 'engraving'))
      assert.deepEqual(getAuctionParticipants().map(person => participantMatches(item, person)),
        getAuctionParticipants().map(person => participantMatches(original, person)))
      const markup = renderToStaticMarkup(React.createElement(TradeStoneIcon, { item, className: '' }))
      const placement = getOrnamentPlacement('butterfly', item.frame ?? 'classic', position)
      assert.ok(markup.includes(`left:${placement.x * 100}%`))
      assert.ok(markup.includes(`top:${placement.y * 100}%`))
    }
    for (const frame of ['classic', 'rounded', 'circle']) {
      for (const kind of ['butterfly', 'feather', 'shell', 'vine']) {
        const markup = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
          materialIds: ids, modifierMaterialId: ids[0], frame, runeBoard: { ...board, ornament: kind },
        }))
        assert.match(markup, new RegExp(`stone-ornament-${kind}`))
        assert.match(markup, /stone-engraving/)
      }
    }
    const plainMarkup = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: ids, modifierMaterialId: ids[0], runeBoard: store.getState().craftedItems[plain.itemId].runeBoard,
    }))
    assert.doesNotMatch(plainMarkup, /stone-ornament/)
  } finally {
    if (vite) await vite.close()
    delete globalThis.localStorage
  }
})

test('ornament snapping follows frame edges, rejects the center and keeps artwork clear of the engraving', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { ORNAMENT_POSITIONS, STONE_ORNAMENTS, getOrnamentAnchor, getOrnamentFocus, getOrnamentPlacement, findOrnamentPosition } = await vite.ssrLoadModule('/src/data/stoneOrnaments.ts')
    for (const frame of ['classic', 'rounded', 'circle']) {
      assert.equal(findOrnamentPosition(.5, .5, frame), null)
      assert.equal(findOrnamentPosition(-1, .5, frame), null)
      for (const kind of Object.keys(STONE_ORNAMENTS)) {
        const left = getOrnamentPlacement(kind, frame, 'left')
        const right = getOrnamentPlacement(kind, frame, 'right')
        assert.equal(left.flipX, true)
        assert.equal(right.flipX, undefined)
        assert.equal(left.angle, -right.angle)
        assert.ok(Math.abs(left.x + right.x - 1) < 1e-10)
        assert.ok(Math.abs(left.y - right.y) < 1e-10)
      }
      for (const position of ORNAMENT_POSITIONS) {
        const anchor = getOrnamentAnchor(frame, position)
        assert.equal(findOrnamentPosition(anchor.x, anchor.y, frame), position)
        assert.equal(findOrnamentPosition(anchor.x + .03, anchor.y + .03, frame), position)
        for (const kind of Object.keys(STONE_ORNAMENTS)) {
          const focus = getOrnamentFocus(kind, frame, position)
          assert.ok(Math.hypot(focus.x - anchor.x, focus.y - anchor.y) < 1e-10)
          assert.ok(Math.hypot(focus.x - .5, focus.y - .5) > .4)
        }
      }
    }
    assert.deepEqual(getOrnamentPlacement('butterfly', 'classic'), { x: .5, y: .08, angle: 0 })
    assert.deepEqual(getOrnamentPlacement('shell', 'rounded'), { x: .8, y: .76, angle: -5 })
  } finally {
    await vite.close()
  }
})

test('ornament picker places the name above the stone and removes the tray after attachment', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: OrnamentPositionPicker } = await vite.ssrLoadModule('/src/components/OrnamentPositionPicker.tsx')
    const props = {
      materialIds: ['flower', 'wind', 'star'], modifierMaterialId: 'flower',
      liquidSnapshot: '', runeBoard: { effects: [], ornament: 'vine' }, frame: 'rounded',
      onChange: () => {}, onDraggingChange: () => {},
    }
    const unplaced = renderToStaticMarkup(React.createElement(OrnamentPositionPicker, props))
    assert.ok(unplaced.indexOf('은빛 덩굴(기본 위치)') < unplaced.indexOf('ornament-position-stone'))
    assert.match(unplaced, /은빛 덩굴 드래그하여 부착/)
    const attached = renderToStaticMarkup(React.createElement(OrnamentPositionPicker, { ...props, position: 'left' }))
    assert.ok(attached.indexOf('은빛 덩굴(왼쪽 부착)') < attached.indexOf('ornament-position-stone'))
    assert.doesNotMatch(attached, /ornament-position-tray/)
    assert.match(attached, /--ornament-flip-x:-1/)
    assert.match(attached, /은빛 덩굴 위치 옮기기/)
  } finally {
    await vite.close()
  }
})

test('new and legacy stones retain their rune effects after reload', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    store.setState({ inventory: { flower: 1, wind: 1, star: 1 } })
    const legacy = { size: 4, placements: [
      { materialId: 'star', anchor: [1, 1], turns: 0 },
      { materialId: 'flower', anchor: [2, 2], turns: 0 },
      { materialId: 'wind', anchor: [3, 3], turns: 3 },
    ], effects: [], paths: [] }
    const ids = ['flower', 'wind', 'star']
    const snapshot = 'data:image/png;base64,aGVsbG8='
    assert.equal(store.getState().craftItemFromMaterials(ids, [40, 30, 30], snapshot, 'flower', 0, legacy, 343).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(ids, [40, 30, 30], snapshot, 'flower', 0).reason, 'invalidSelection')
    const board = {
      ...markedBoard(ids, 'flower', 'ward'), version: 5, leaderShape: 'corner',
      openCells: [[0, 0], [0, 1], [1, 1], [2, 0], [2, 1], [0, 2]],
    }
    assert.equal(store.getState().craftItemFromMaterials(ids, [40, 30, 30], snapshot, 'flower', 0, board, 343, 'invalid').reason, 'invalidSelection')
    assert.deepEqual(['flower', 'wind', 'star'].map(id => store.getState().inventory[id]), [1, 1, 1])
    const result = store.getState().craftItemFromMaterials(ids, [40, 30, 30], snapshot, 'flower', 0, board, 343, 'rounded')
    assert.equal(result.ok, true)
    assert.deepEqual(['flower', 'wind', 'star'].map(id => store.getState().inventory[id]), [0, 0, 0])
    assert.equal(store.getState().inventory[result.itemId], 1)
    store.setState({ inventory: { ...store.getState().inventory, flower: 1, wind: 1, star: 1 } })
    const circleResult = store.getState().craftItemFromMaterials(ids, [40, 30, 30], snapshot, 'flower', 0, board, 343, 'circle')
    assert.equal(circleResult.ok, true)
    const data = JSON.parse(saved.get('spiria.game-state.v1'))
    data.craftedItems.crafted_legacy = { ...data.craftedItems[result.itemId], id: 'crafted_legacy', runeBoard: legacy }
    delete data.craftedItems.crafted_legacy.frame
    data.inventory.crafted_legacy = 1
    saved.set('spiria.game-state.v1', JSON.stringify(data))
  } finally {
    await vite.close()
  }
  const reload = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await reload.ssrLoadModule('/src/lib/store.ts')
    const item = Object.values(store.getState().craftedItems).find(entry => entry.runeBoard?.version === 5)
    assert.equal(item.mixTenths, 0)
    assert.deepEqual(item.runeBoard.effects, ['ward'])
    assert.deepEqual(item.runeBoard.openCells, [[0, 0], [0, 1], [1, 1], [2, 0], [2, 1], [0, 2]])
    assert.equal(item.runeBoard.paths.length, 0)
    assert.equal(item.liquidSnapshot, 'data:image/png;base64,aGVsbG8=')
    assert.equal(item.frame, 'rounded')
    const { default: CraftedItemIcon } = await reload.ssrLoadModule('/src/components/CraftedItemIcon.tsx')
    const icon = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: item.craftedMaterialIds, modifierMaterialId: item.modifierMaterialId,
      liquidSnapshot: item.liquidSnapshot, frame: item.frame, runeBoard: item.runeBoard,
    }))
    assert.match(icon, /stone-frame-rounded/)
    assert.match(icon, /stone_frame2_pearl_white\.png/)
    assert.ok(icon.indexOf('stone-color stone-liquid') < icon.indexOf('stone-inner-shadow'))
    assert.ok(icon.indexOf('stone-inner-shadow') < icon.indexOf('stone-engraving'))
    assert.ok(icon.indexOf('stone-inner-shadow') < icon.indexOf('stone_frame2_pearl_white.png'))
    const circle = Object.values(store.getState().craftedItems).find(entry => entry.frame === 'circle')
    assert.ok(circle)
    const { STONE_FRAMES } = await reload.ssrLoadModule('/src/data/itemCrafting.ts')
    assert.equal(STONE_FRAMES.circle.name, '다이아몬드')
    const circleIcon = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: circle.craftedMaterialIds, modifierMaterialId: circle.modifierMaterialId,
      liquidSnapshot: circle.liquidSnapshot, frame: circle.frame, runeBoard: circle.runeBoard,
    }))
    assert.match(circleIcon, /stone-frame-circle/)
    assert.match(circleIcon, /stone_frame3_pearl_white\.png/)
    assert.ok(circleIcon.indexOf('stone-inner-shadow') < circleIcon.indexOf('stone_frame3_pearl_white.png'))
    const legacy = store.getState().craftedItems.crafted_legacy
    assert.equal(legacy.frame, undefined)
    const legacyIcon = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: legacy.craftedMaterialIds, modifierMaterialId: legacy.modifierMaterialId, frame: legacy.frame,
    }))
    assert.match(legacyIcon, /stone_frame_pearl_white\.png/)
    assert.doesNotMatch(legacyIcon, /stone-inner-shadow/)
    assert.deepEqual(legacy.runeBoard.effects, ['glow', 'ward', 'stable'])
    assert.equal(legacy.runeBoard.paths.length, 2)
  } finally {
    await reload.close()
    delete globalThis.localStorage
  }
})

test('five-socket stones keep their chosen leader and texture after reload', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { createCraftedItem } = await vite.ssrLoadModule('/src/data/itemCrafting.ts')
    const { evaluateSocketBoard, runeCells } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const ids = ['wind', 'magic', 'ether']
    const leader = createCraftedItem(ids, [40, 40, 20], () => 0).modifierMaterialId
    const singles = ids.filter(id => id !== leader)
    const board = evaluateSocketBoard([
      { materialId: leader, anchor: [0, 0], turns: 0 },
      { materialId: singles[0], anchor: [1, 0], turns: 0 },
      { materialId: singles[1], anchor: [0, 2], turns: 0 },
    ], leader)
    store.setState({ inventory: { wind: 1, magic: 1, ether: 1 } })
    const snapshot = 'data:image/png;base64,aGVsbG8='
    assert.equal(store.getState().craftItemFromMaterials(ids, [40, 40, 20], snapshot, singles[0], 0, board, 343).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(ids, [40, 40, 20], snapshot, leader, 0, board, 343).reason, 'invalidSelection')
    const result = store.getState().craftItemFromMaterials(ids, [40, 40, 20], snapshot, leader, 0, markedBoard(ids, leader), 343)
    assert.equal(result.ok, true)
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [0, 0, 0])
    assert.equal(store.getState().inventory[result.itemId], 1)
    assert.equal(runeCells(board.placements[0], board.leaderId).length, 3)
    const data = JSON.parse(saved.get('spiria.game-state.v1'))
    data.craftedItems.crafted_legacy = { ...data.craftedItems[result.itemId], id: 'crafted_legacy', runeBoard: board }
    data.inventory.crafted_legacy = 1
    saved.set('spiria.game-state.v1', JSON.stringify(data))
  } finally {
    await vite.close()
  }
  const reload = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await reload.ssrLoadModule('/src/lib/store.ts')
    const item = Object.values(store.getState().craftedItems).find(entry => entry.runeBoard?.version === 2)
    assert.ok(item)
    assert.equal(item.modifierMaterialId, item.runeBoard.leaderId)
    assert.equal(item.liquidSnapshot, 'data:image/png;base64,aGVsbG8=')
  } finally {
    await reload.close()
    delete globalThis.localStorage
  }
})

test('all material combinations resolve names and preserve crafted names in inventory', async () => {
  const firstSnapshot = 'data:image/png;base64,aGVsbG8='
  const secondSnapshot = 'data:image/png;base64,d29ybGQ='
  const saved = new Map()
  let failWrites = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => {
      if (failWrites) throw new Error('Storage unavailable')
      saved.set(key, String(value))
    },
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  try {
    const craft = await vite.ssrLoadModule('/src/data/itemCrafting.ts')
    const { ITEMS } = await vite.ssrLoadModule('/src/data/items.ts')
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    assert.deepEqual(craft.INITIAL_CRAFT_RATIOS, [40, 30, 30])
    assert.equal(ITEMS.some(item => item.id.startsWith('star_footprint_')), false)
    assert.equal(ITEMS.some(item => item.name.includes('별의 발자국')), false)
    assert.deepEqual(craft.moveCraftBoundary([40, 30, 30], 0, 45), [45, 25, 30])
    assert.deepEqual(craft.moveCraftBoundary([40, 30, 30], 0, 35), [35, 35, 30])
    assert.deepEqual(craft.moveCraftBoundary([40, 30, 30], 1, 75), [40, 35, 25])
    assert.deepEqual(craft.moveCraftBoundary([40, 30, 30], 0, 42), [40, 30, 30])
    assert.deepEqual(craft.moveCraftBoundary([40, 30, 30], 0, -50), [20, 50, 30])
    assert.deepEqual(craft.moveCraftBoundary([40, 30, 30], 0, 150), [50, 20, 30])
    for (let a = 20; a <= 60; a += 5) {
      for (let b = 20; b <= 60; b += 5) {
        const c = 100 - a - b
        if (c < 20 || c > 60 || c % 5 !== 0) continue
        for (const boundary of [0, 1]) {
          for (const position of [-50, 20, 37, 60, 80, 150]) {
            const result = craft.moveCraftBoundary([a, b, c], boundary, position)
            assert.ok(craft.isValidCraftRatios(result))
            assert.equal(result[boundary === 0 ? 2 : 0], boundary === 0 ? c : a)
          }
        }
      }
    }
    assert.equal(craft.isValidCraftRatios([34, 33, 33]), false)
    assert.equal(craft.isValidCraftRatios([35, 30, 35]), true)

    const materialIds = ['flower', 'leaf', 'soil', 'water', 'fire', 'wind', 'star', 'moon', 'light', 'magic', 'ether', 'gem']
    const combinations = []
    for (let first = 0; first < materialIds.length; first += 1) {
      for (let second = first + 1; second < materialIds.length; second += 1) {
        for (let third = second + 1; third < materialIds.length; third += 1) {
          combinations.push([materialIds[first], materialIds[second], materialIds[third]])
        }
      }
    }
    assert.equal(combinations.length, 220)
    for (const ids of combinations) {
      const preview = craft.getCraftNamePreview(ids, [40, 30, 30])
      assert.ok(preview)
      assert.equal(preview.candidateNames.length, 1)
      assert.ok(preview.candidateNames[0].endsWith(` ${preview.baseName}`))
    }

    const starSoilWind = craft.getCraftNamePreview(['star', 'soil', 'wind'], [45, 35, 20])
    assert.deepEqual(starSoilWind, { baseName: '바람별흙', candidateNames: ['빛나는 바람별흙'] })
    const tiedPreview = craft.getCraftNamePreview(['star', 'soil', 'wind'], [40, 40, 20])
    assert.deepEqual(tiedPreview, {
      baseName: '바람별흙',
      candidateNames: ['빛나는 바람별흙', '묵직한 바람별흙'],
    })
    let tieRolls = 0
    assert.equal(craft.createCraftedItem(['star', 'soil', 'wind'], [40, 40, 20], () => {
      tieRolls += 1
      return 0.1
    }).name, '빛나는 바람별흙')
    assert.equal(tieRolls, 1)
    assert.equal(craft.createCraftedItem(['star', 'soil', 'wind'], [40, 40, 20], () => 0.9).name, '묵직한 바람별흙')
    assert.equal(craft.createCraftedItem(['star', 'soil', 'wind'], [45, 35, 20], () => {
      throw new Error('A unique leader should not roll')
    }).name, '빛나는 바람별흙')
    const reversedPreview = craft.getCraftNamePreview(['wind', 'soil', 'star'], [20, 40, 40])
    assert.deepEqual(reversedPreview, tiedPreview)
    assert.deepEqual(craft.getCraftNamePreview(['flower', 'leaf', 'ether'], [30, 30, 40]), {
      baseName: '꽃에테르잎',
      candidateNames: ['몽환적인 꽃에테르잎'],
    })

    const inventoryWithMaterials = Object.fromEntries(materialIds.map((id) => [id, 1]))
    store.setState({ inventory: inventoryWithMaterials, level: 10 })
    const originalRandom = Math.random
    let storeTieRolls = 0
    Math.random = () => {
      storeTieRolls += 1
      return 0.9
    }
    const tieResult = store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 40, 20], firstSnapshot, 'soil', 354, markedBoard(['star', 'soil', 'wind'], 'soil'), 344)
    Math.random = originalRandom
    assert.equal(tieResult.ok, true)
    assert.equal(storeTieRolls, 0, 'previously selected tie winner is not re-rolled')
    const tieItem = store.getState().craftedItems[tieResult.itemId]
    assert.equal(tieItem.name, '묵직한 바람별흙')
    assert.equal(tieItem.modifierMaterialId, 'soil')
    assert.deepEqual(tieItem.craftedMaterialIds, ['star', 'soil', 'wind'])
    assert.equal(tieItem.liquidSnapshot, firstSnapshot)
    assert.equal(tieItem.rarity, 'legendary')
    assert.equal(tieItem.mixTenths, 354)
    assert.equal(tieItem.targetMixTenths, 344)
    assert.equal(store.getState().magicStoneHints.soil.mask, 5)
    assert.deepEqual(
      ['star', 'soil', 'wind'].map((id) => store.getState().inventory[id]),
      [0, 0, 0],
    )
    assert.equal(store.getState().inventory.star_footprint, undefined)

    const comboResult = store.getState().craftItemFromMaterials(['flower', 'leaf', 'ether'], [30, 30, 40], secondSnapshot, 'ether', 349, markedBoard(['flower', 'leaf', 'ether'], 'ether'), 318)
    assert.equal(comboResult.ok, true)
    const comboItem = store.getState().craftedItems[comboResult.itemId]
    assert.equal(comboItem.name, '몽환적인 꽃에테르잎')
    assert.equal(comboItem.modifierMaterialId, 'ether')
    assert.equal(comboItem.rarity, 'rare')
    assert.equal(store.getState().inventory[comboResult.itemId], 1)
    assert.deepEqual(
      ['flower', 'leaf', 'ether'].map((id) => store.getState().inventory[id]),
      [0, 0, 0],
    )
    const inventory = store.getState().inventory
    assert.equal(inventory.star_footprint, undefined)
    const validBoard = markedBoard(['star', 'soil', 'wind'], 'star')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [61, 20, 19], firstSnapshot, 'star', 200, validBoard, 314).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [34, 33, 33], firstSnapshot, 'star', 200, validBoard, 314).reason, 'invalidSelection')
    store.setState({ inventory: { ...inventory, star: 1, soil: 1, wind: 1 } })
    const before = { ...store.getState().inventory }
    const buyerBeforeFailure = store.getState().buyerId
    failWrites = true
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 30, 20], firstSnapshot, 'star', 200, validBoard, 314).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 30, 30], 'invalid', 'star', 200, validBoard, 314).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 30, 30], firstSnapshot, 'wind', 200, markedBoard(['star', 'soil', 'wind'], 'wind'), 314).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 30, 30], firstSnapshot, 'star', -1, validBoard, 314).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 30, 30], firstSnapshot, 'star', 200, { ...validBoard, mark: { effect: 'ward', position: [1, 0] } }, 314).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 40, 20], firstSnapshot, 'star', 200, validBoard, 400).reason, 'invalidSelection')
    const craftedItemsBeforeFailure = { ...store.getState().craftedItems }
    const hintsBeforeFailure = { ...store.getState().magicStoneHints }
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 40, 20], firstSnapshot, 'star', 200, markedBoard(['star', 'soil', 'wind'], 'star'), 314).reason, 'storage')
    assert.deepEqual(store.getState().inventory, before)
    assert.deepEqual(store.getState().craftedItems, craftedItemsBeforeFailure)
    assert.deepEqual(store.getState().magicStoneHints, hintsBeforeFailure)
    assert.equal(store.getState().buyerId, buyerBeforeFailure)
    failWrites = false
    store.setState({ inventory: { ...store.getState().inventory, star: 2, soil: 2, wind: 2 } })
    const runeBoard = markedBoard(['star', 'soil', 'wind'], 'star')
    const first = store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [45, 35, 20], firstSnapshot, 'star', 325, runeBoard, 314)
    if (store.getState().gameDay.pending) assert.equal(store.getState().confirmDayResult().ok, true)
    const second = store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [45, 35, 20], secondSnapshot, 'star', 375, runeBoard, 314)
    assert.ok(first.ok && second.ok)
    assert.notEqual(first.itemId, second.itemId)
    assert.equal(store.getState().craftedItems[first.itemId].liquidSnapshot, firstSnapshot)
    assert.deepEqual(store.getState().craftedItems[first.itemId].runeBoard.effects, ['glow'])
    assert.equal(store.getState().craftedItems[second.itemId].liquidSnapshot, secondSnapshot)
    assert.equal(store.getState().craftedItems[first.itemId].rarity, 'epic')
    assert.equal(store.getState().craftedItems[second.itemId].rarity, 'common')
    assert.equal(store.getState().inventory[first.itemId], 1)
    assert.equal(store.getState().inventory[second.itemId], 1)
    store.getState().addCoins(1)
    assert.deepEqual(JSON.parse(saved.get('spiria.game-state.v1')).craftedItems, store.getState().craftedItems)
  } finally {
    await vite.close()
  }

  const reloadVite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  try {
    const { default: reloadedStore } = await reloadVite.ssrLoadModule('/src/lib/store.ts')
    const persistedNames = Object.values(reloadedStore.getState().craftedItems)
      .filter(item => reloadedStore.getState().inventory[item.id] > 0)
      .map(item => item.name)
      .sort()
    assert.deepEqual(persistedNames, ['몽환적인 꽃에테르잎', '묵직한 바람별흙', '빛나는 바람별흙', '빛나는 바람별흙'])
    assert.equal(Object.values(reloadedStore.getState().craftedItems).filter(item => item.liquidSnapshot === firstSnapshot).length, 2)
    assert.deepEqual(Object.values(reloadedStore.getState().craftedItems).find(item => item.runeBoard)?.runeBoard.effects, ['glow'])
    assert.equal(Object.values(reloadedStore.getState().craftedItems).filter(item => item.liquidSnapshot === secondSnapshot).length, 2)
    assert.equal(Object.values(reloadedStore.getState().craftedItems).find(item => item.modifierMaterialId === 'soil').rarity, 'legendary')
    assert.equal(Object.values(reloadedStore.getState().craftedItems).find(item => item.modifierMaterialId === 'soil').mixTenths, 354)
    assert.equal(reloadedStore.getState().magicStoneHints.soil.mask, 5)
    assert.equal(reloadedStore.getState().inventory.star_footprint, undefined)
    const legendary = Object.values(reloadedStore.getState().craftedItems).find(item => item.modifierMaterialId === 'soil')
    const initialState = reloadedStore.getInitialState()
    initialState.craftResult = {
      spiritId: null,
      craftedItemId: legendary.id,
      requestText: '',
      success: true,
      candidateSpiritIds: [],
      materialIds: legendary.craftedMaterialIds,
      resultMode: 'itemCraft',
      randomModifier: true,
    }
    const { default: ItemCraftResultScreen } = await reloadVite.ssrLoadModule('/src/components/ItemCraftResultScreen.tsx')
    const resultMarkup = renderToStaticMarkup(React.createElement(ItemCraftResultScreen)).replace(/<!--.*?-->/g, '')
    initialState.craftResult = null
    assert.match(resultMarkup, /마법석을 완성하고 있어요/)
    const backButton = resultMarkup.match(/<button\b[^>]*aria-label="뒤로"[^>]*>/)?.[0]
    assert.ok(backButton)
    assert.match(backButton, /disabled=""/)
    assert.match(resultMarkup, /class="stone-color stone-base"/)
    assert.match(resultMarkup, /class="stone-liquid h-full w-full object-fill"/)
    assert.match(resultMarkup, /class="stone-pour-stream"/)
    assert.match(resultMarkup, /class="stone-pour-surface"/)
    assert.ok(resultMarkup.indexOf('stone-color stone-base') < resultMarkup.indexOf('stone-liquid h-full'))
    assert.ok(resultMarkup.indexOf('stone-liquid h-full') < resultMarkup.indexOf('stone_frame_pearl_white.png'))
    assert.doesNotMatch(resultMarkup, /묵직한 바람별흙|혼합률|가방에서 확인/)
    const { default: InventoryScreen } = await reloadVite.ssrLoadModule('/src/components/InventoryScreen.tsx')
    const inventoryMarkup = renderToStaticMarkup(React.createElement(InventoryScreen))
    assert.match(inventoryMarkup, /몽환적인 꽃에테르잎/)
    assert.match(inventoryMarkup, /data-effect="glow"/)
    assert.match(inventoryMarkup, /style="color:#5FBFFF">몽환적인 꽃에테르잎<\/span>/)
    assert.match(inventoryMarkup, /style="color:#F2CB52">묵직한 바람별흙<\/span>/)
    assert.match(inventoryMarkup, /style="color:#A894FF">빛나는 바람별흙<\/span>/)
    assert.match(inventoryMarkup, /style="color:#C2C7D1">빛나는 바람별흙<\/span>/)
    for (const rarity of ['common', 'rare', 'epic', 'lehendary']) {
      assert.ok(inventoryMarkup.includes(`item_${rarity}_bg.png`))
    }
    const tabs = [...inventoryMarkup.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>(.*?)<\/button>/g)]
      .map(([, pressed, text]) => [text.replace(/<!--.*?-->/g, ''), pressed])
    assert.deepEqual(tabs, [['마법석(4)', 'true'], ['재료(6)', 'false'], ['기타(2)', 'false']])
    assert.match(inventoryMarkup, />가방<\/h2>/)
    assert.doesNotMatch(inventoryMarkup, /assets\/item\/it\/it_flower\.png/)
    const { default: CraftedItemIcon } = await reloadVite.ssrLoadModule('/src/components/CraftedItemIcon.tsx')
    const icon = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: ['star', 'soil', 'wind'],
      modifierMaterialId: 'star',
    }))
    assert.equal((icon.match(/<circle/g) ?? []).length, 3)
    const stone = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: ['star', 'soil', 'wind'],
      modifierMaterialId: 'star',
      liquidSnapshot: firstSnapshot,
    }))
    assert.match(stone, /stone_frame_pearl_white\.png/)
    assert.ok(stone.includes(firstSnapshot))
    assert.match(stone, /stone-surface-gloss-animated/)
    assert.doesNotMatch(icon, /stone-surface-gloss-animated/)
    assert.match(icon, /stone_frame_pearl_white\.png/)
    assert.match(icon, /conic-gradient/)
    assert.doesNotMatch(icon, /stone-base/)
    for (const modifierMaterialId of ['flower', 'ether', 'star', 'light', 'gem', 'moon', 'magic', 'fire', 'soil', 'water', 'wind', 'leaf']) {
      const markup = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
        materialIds: [modifierMaterialId, 'soil', 'wind'],
        modifierMaterialId,
        liquidSnapshot: firstSnapshot,
      }))
      assert.ok(markup.includes('stone_frame_pearl_white.png'))
      assert.ok(markup.indexOf(firstSnapshot) < markup.indexOf('stone-surface-gloss'))
      assert.ok(markup.indexOf('stone-surface-gloss') < markup.indexOf('stone_frame_pearl_white.png'))
      assert.match(markup, /class="stone-color stone-base"/)
      assert.match(markup, /class="stone-color stone-liquid object-fill"/)
      assert.ok(markup.indexOf('stone-color stone-base') < markup.indexOf(firstSnapshot))
      assert.doesNotMatch(markup, /stone-frame-reflection/)
    }
    const { MATERIAL_COLOR_STOPS } = await reloadVite.ssrLoadModule('/src/data/materialColors.ts')
    assert.ok(icon.includes(MATERIAL_COLOR_STOPS.star[0]))
    assert.ok(icon.includes(MATERIAL_COLOR_STOPS.soil[0]))
  } finally {
    await reloadVite.close()
    delete globalThis.localStorage
  }
})

test('stone engravings follow effects and stay above frame-specific surface effects', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: CraftedItemIcon } = await vite.ssrLoadModule('/src/components/CraftedItemIcon.tsx')
    const props = {
      materialIds: ['flower', 'wind', 'star'], modifierMaterialId: 'flower',
      liquidSnapshot: 'data:image/png;base64,aGVsbG8=',
    }
    const render = (effects, frame = 'classic') => renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      ...props, frame, runeBoard: { size: 3, placements: [], effects, paths: [] },
    }))
    assert.doesNotMatch(render([]), /stone-engraving/)
    assert.doesNotMatch(renderToStaticMarkup(React.createElement(CraftedItemIcon, props)), /stone-engraving/)
    for (const effect of ['ward', 'glow', 'stable']) {
      const markup = render([effect])
      assert.deepEqual([...markup.matchAll(/data-effect="([^"]+)"/g)].map(match => match[1]), [effect])
      assert.ok(markup.indexOf(props.liquidSnapshot) < markup.indexOf('stone-engraving'))
      assert.ok(markup.indexOf('stone-surface-gloss') < markup.indexOf('stone_frame_pearl_white.png'))
      assert.ok(markup.indexOf('stone_frame_pearl_white.png') < markup.indexOf('stone-engraving'))
      assert.match(markup, new RegExp(`<svg class="rune-symbol" data-effect="${effect}"`))
      assert.match(markup, /<g mask="url\(#rune-mask-[^)]+\)">/)
    }
    for (const [frame, image] of [['rounded', 'stone_frame2_pearl_white.png'], ['circle', 'stone_frame3_pearl_white.png']]) {
      const markup = render(['glow'], frame)
      assert.match(markup, /stone-surface-gloss-animated/)
      assert.ok(markup.indexOf('stone-surface-gloss') < markup.indexOf('stone-engraving'))
      assert.ok(markup.indexOf(image) < markup.indexOf('stone-engraving'))
    }
    const multiple = render(['ward', 'glow', 'stable'])
    assert.deepEqual([...multiple.matchAll(/data-effect="([^"]+)"/g)].map(match => match[1]), ['ward', 'glow', 'stable'])
    const scale = effect => Number(render([effect]).match(/<path[^>]*transform="scale\(([^)]+)\)"/)[1])
    assert.ok(Math.abs(scale('ward') / scale('glow') - 0.9) < 1e-10)
    assert.equal(scale('stable'), scale('glow'))
  } finally {
    await vite.close()
  }
})

test('stone light and engraving use the selected leading material color', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: CraftedItemIcon } = await vite.ssrLoadModule('/src/components/CraftedItemIcon.tsx')
    const { createCraftedItem } = await vite.ssrLoadModule('/src/data/itemCrafting.ts')
    const { MATERIAL_COLOR_STOPS } = await vite.ssrLoadModule('/src/data/materialColors.ts')
    const ids = ['fire', 'wind', 'gem']
    const items = [
      createCraftedItem(ids, [20, 20, 60]),
      createCraftedItem(ids, [40, 40, 20], () => 0),
      createCraftedItem(ids, [40, 40, 20], () => 0.99),
    ]
    assert.equal(new Set(items.map(item => item.modifierMaterialId)).size, 3)
    for (const item of items) {
      const markup = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
        materialIds: item.craftedMaterialIds, modifierMaterialId: item.modifierMaterialId,
        runeBoard: { size: 3, placements: [], effects: ['ward'], paths: [] },
      }))
      assert.ok(markup.includes(`--stone-accent:${MATERIAL_COLOR_STOPS[item.modifierMaterialId][0]}`))
      assert.match(markup, /<svg class="rune-symbol" data-effect="ward"/)
      assert.match(markup, /stroke="#fff" stroke-opacity="0\.95"/)
    }
  } finally {
    await vite.close()
  }
})

test('removed star footprint items are cleared and older crafted icons are inferred', async () => {
  const saved = new Map([[
    'spiria.game-state.v1',
    JSON.stringify({
      level: 1,
      expInLevel: 0,
      coins: 0,
      mana: 5,
      manaUpdatedAt: null,
      inventory: {
        star_footprint: 2,
        star_footprint_bright: 1,
        star_footprint_old: 2,
        star_footprint_deep: 3,
        crafted_flower_leaf_soil_flower: 1,
      },
      craftedItems: {
        crafted_flower_leaf_soil_flower: {
          id: 'crafted_flower_leaf_soil_flower',
          name: '향기로운 꽃잎흙',
          category: '기타',
          icon: 'assets/item/it/it_star.png',
        },
      },
    }),
  ]])
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    assert.equal(store.getState().inventory.star_footprint, undefined)
    assert.equal(store.getState().inventory.star_footprint_bright, undefined)
    assert.equal(store.getState().inventory.star_footprint_old, undefined)
    assert.equal(store.getState().inventory.star_footprint_deep, undefined)
    assert.deepEqual(store.getState().craftedItems.crafted_flower_leaf_soil_flower.craftedMaterialIds, ['flower', 'leaf', 'soil'])
    assert.equal(store.getState().craftedItems.crafted_flower_leaf_soil_flower.modifierMaterialId, 'flower')
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})

test('partial material selections render fixed ratios without draggable handles', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  try {
    const { default: Slider } = await vite.ssrLoadModule('/src/components/CraftRatioSlider.tsx')
    const render = materialIds => renderToStaticMarkup(React.createElement(Slider, {
      materialIds,
      ratios: [40, 30, 30],
      onChange: () => {},
    }))
    const one = render(['ether'])
    assert.match(one, />100%<\/div>/)
    assert.match(one, />에테르<\/span>/)
    assert.doesNotMatch(one, /role="slider"|<img/)
    const two = render(['star', 'ether'])
    assert.equal((two.match(/>50%<\/div>/g) ?? []).length, 2)
    assert.doesNotMatch(two, /role="slider"|<img/)
    const three = render(['star', 'soil', 'wind'])
    assert.match(three, />40%<\/div>/)
    assert.equal((three.match(/>30%<\/div>/g) ?? []).length, 2)
    assert.equal((three.match(/role="slider"/g) ?? []).length, 2)
    assert.doesNotMatch(three, /<img|<svg/)
  } finally {
    await vite.close()
  }
})

test('stir screen shows the goal band and a non-interactive mixing meter', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  try {
    const { default: CraftStirScreen } = await vite.ssrLoadModule('/src/components/CraftStirScreen.tsx')
    const markup = renderToStaticMarkup(React.createElement(CraftStirScreen, {
      materialIds: ['star', 'soil', 'wind'],
      ratios: [20, 60, 20],
      targetTenths: 344,
      onBack: () => {},
      onFinish: () => ({ ok: false, reason: 'insufficientMaterials' }),
    }))
    assert.match(markup, /드래그하여 저어 주세요/)
    assert.doesNotMatch(markup, /드래그하여 젓기|잘 섞어 저어 주세요/)
    assert.match(markup, /assets\/background\/make2_back\.png/)
    assert.match(markup, /assets\/particle\/pot_top\.png/)
    assert.match(markup, /젓개 불러오는 중/)
    assert.doesNotMatch(markup, /흙 중심|바람 중심/)
    assert.match(markup, /틀에 붓기/)
    assert.doesNotMatch(markup, /혼합률 10% 이상 필요/)
    assert.match(markup, /role="meter"/)
    assert.match(markup, /목표 구간 28\.4%에서 40\.4%/)
    assert.doesNotMatch(markup, /role="slider"/)
    assert.doesNotMatch(markup, /흙 60%|별 20%|바람 20%/)
    assert.doesNotMatch(markup, /혼합률 10% 이상부터 완성할 수 있어요/)
    assert.equal((markup.match(/<canvas/g) ?? []).length, 1)
    const tiedMarkup = renderToStaticMarkup(React.createElement(CraftStirScreen, {
      materialIds: ['star', 'soil', 'wind'],
      ratios: [40, 40, 20],
      targetTenths: 900,
      onBack: () => {},
      onFinish: () => ({ ok: false }),
    }))
    assert.match(tiedMarkup, /바람별흙 \(수식어는 완성 후 결정\)/)
    assert.match(tiedMarkup, /목표 구간 84\.0%에서 96\.0%/)
  } finally {
    await vite.close()
  }
})
