import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const key = 'spiria.game-state.v1'
const traces = ['forest_trace', 'wind_trace', 'lake_trace', 'ruins_trace', 'final_trace']
const rewards = trace => ({
  exp: 30, gold: 25, mana: 1, auctionTickets: 1,
  items: [{ id: 'soil', count: 7 }, { id: trace, count: 2 }],
})

test('regional trace amount rolls 0, 1, or 2 with the requested chances', async () => {
  await withStore(async ({ vite }) => {
    const { EXPEDITION_REWARD_DRAFT, rollExplorationTraceCount } = await vite.ssrLoadModule('/src/data/drops.ts')
    assert.deepEqual(EXPEDITION_REWARD_DRAFT.traceDropProbabilities, { none: 0.5, one: 0.3, two: 0.2 })
    assert.deepEqual([0, 0.4999, 0.5, 0.7999, 0.8, 0.999].map(roll => rollExplorationTraceCount(() => roll)),
      [0, 0, 1, 1, 2, 2])
  })
})

async function withStore(run, seed = {}) {
  const saved = new Map([[key, JSON.stringify({
    level: 1, expInLevel: 0, coins: 100, mana: 2, manaUpdatedAt: 9999999999999,
    inventory: Object.fromEntries(traces.map(trace => [trace, 5])),
    appraiserRelationshipsVersion: 2,
    ...seed,
  })]])
  const servers = []
  let shouldFail = false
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
    await run({ ...await load(), reload: load, saved, fail: value => { shouldFail = value } })
  } finally {
    for (const server of servers) await server.close()
    delete globalThis.localStorage
  }
}

test('all regions require five matching traces and keep the full rewards after reload', async () => {
  await withStore(async ({ store, reload, vite }) => {
    const { EXPEDITION_REWARD_DRAFT } = await vite.ssrLoadModule('/src/data/drops.ts')
    const { REGIONS } = await vite.ssrLoadModule('/src/data/regions.ts')
    assert.equal(EXPEDITION_REWARD_DRAFT.exploreSteps, 6)
    assert.ok(REGIONS.every(region => region.exploreSteps === 6))
    for (let stage = 1; stage <= 5; stage++) {
      store.setState({ screen: `map${stage}`, activeHiddenStage: null })
      const before = store.getState()
      assert.deepEqual(before.completeExpeditionSkip(stage, rewards(traces[stage - 1])), { ok: true })
      const after = store.getState()
      assert.equal(after.inventory[traces[stage - 1]], 2)
      assert.equal(after.inventory.soil, (before.inventory.soil ?? 0) + 7)
      assert.equal(after.coins, before.coins + 25)
      assert.equal(after.mana, Math.min(before.maxMana, before.mana + 1))
      assert.equal(after.auction.tickets, before.auction.tickets + 1)
      assert.ok(after.level > before.level || after.expInLevel > before.expInLevel)
      if (after.gameDay.pending) assert.equal(after.confirmDayResult().ok, true)
    }
    const { store: restored } = await reload()
    const current = store.getState()
    assert.deepEqual(restored.getState().inventory, current.inventory)
    assert.equal(restored.getState().coins, current.coins)
    assert.equal(restored.getState().mana, current.mana)
    assert.equal(restored.getState().level, current.level)
    assert.equal(restored.getState().expInLevel, current.expInLevel)
    assert.deepEqual(restored.getState().pendingLevelUp, current.pendingLevelUp)
    assert.equal(restored.getState().auction.tickets, current.auction.tickets)
  })
})

test('insufficient traces, wrong phase and failed storage never spend or award anything', async () => {
  await withStore(async ({ store, saved, fail }) => {
    store.setState({ screen: 'map1', activeHiddenStage: null })
    const initial = store.getState()
    const savedBefore = saved.get(key)
    assert.deepEqual(initial.completeExpeditionSkip(2, rewards('wind_trace')), { ok: false, reason: 'invalidPhase' })
    store.setState({ inventory: { ...initial.inventory, forest_trace: 4 } })
    assert.deepEqual(store.getState().completeExpeditionSkip(1, rewards('forest_trace')), { ok: false, reason: 'insufficientTraces' })
    store.setState({ inventory: initial.inventory })
    fail(true)
    assert.deepEqual(store.getState().completeExpeditionSkip(1, rewards('forest_trace')), { ok: false, reason: 'storage' })
    assert.equal(saved.get(key), savedBefore)
    assert.deepEqual(store.getState().inventory, initial.inventory)
    assert.equal(store.getState().coins, initial.coins)
    assert.equal(store.getState().auction.tickets, initial.auction.tickets)
    fail(false)
    assert.deepEqual(store.getState().completeExpeditionSkip(1, rewards('forest_trace')), { ok: true })
  })
})

test('map shows six steps without a map-level skip badge or new-item craft badge', async () => {
  await withStore(async ({ store, vite }) => {
    store.setState({ screen: 'map1', activeHiddenStage: null })
    const { default: Screen } = await vite.ssrLoadModule('/src/components/AdventureMapScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(Screen, {
      stage: 1, backgroundSrc: 'background', circleSrc: 'circle', footstepSrc: 'footstep',
    }))
    assert.match(html, /탐색 횟수 \(6 \/ 6\)/)
    assert.doesNotMatch(html, /탐험 스킵/)
    assert.doesNotMatch(html, /재료 잇기/)
    assert.equal((html.match(/alt="progress filled"/g) ?? []).length, 6)
    const { default: SideActions } = await vite.ssrLoadModule('/src/components/SideActions.tsx')
    store.setState(state => ({ inventory: { ...state.inventory, flower: 1 } }))
    const actions = renderToStaticMarkup(React.createElement(SideActions, null, null))
    for (const label of ['제작', '탐험']) {
      const button = actions.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>[\\s\\S]*?<\\/button>`))?.[0] ?? ''
      assert.doesNotMatch(button, /새 알림/)
    }
  })
})

test('exploration gold is halved with fractional coins rounded down', async () => {
  await withStore(async ({ vite }) => {
    const { getExplorationGold } = await vite.ssrLoadModule('/src/data/drops.ts')
    assert.deepEqual([0, 25, 100, 200].map(getExplorationGold), [0, 12, 50, 100])
  })
})

test('ordinary exploration steps award one gold and successful steps award two', async () => {
  await withStore(async ({ vite }) => {
    const { getExplorationStepGold } = await vite.ssrLoadModule('/src/data/drops.ts')
    assert.equal(getExplorationStepGold(false), 1)
    assert.equal(getExplorationStepGold(true), 2)
  })
})

test('exploration material progress counts each distinct regional drop once', async () => {
  await withStore(async ({ store, vite }) => {
    const { REGIONS } = await vite.ssrLoadModule('/src/data/regions.ts')
    const { CRAFTING_MATERIALS } = await vite.ssrLoadModule('/src/data/items.ts')
    for (const region of REGIONS) {
      const materialIds = new Set(region.dropTable
        .filter(drop => CRAFTING_MATERIALS.some(material => material.id === drop.itemId))
        .map(drop => drop.itemId))
      assert.equal(region.discoveryTotals.material, materialIds.size)
    }

    const mark = store.getState().markExplorationDiscovery
    mark(1, 'material', 'flower')
    mark(1, 'material', 'flower')
    mark(1, 'material', 'leaf')
    mark(2, 'material', 'flower')
    assert.deepEqual(store.getState().explorationProgressByStage[1].discoveredMaterialIds, ['flower', 'leaf'])
    assert.deepEqual(store.getState().explorationProgressByStage[2].discoveredMaterialIds, ['flower'])
  })
})

test('constellation boards offer multiple same-material paths with weighted choices and backtracking', async () => {
  await withStore(async ({ vite }) => {
    const { createConstellationBoard, updateConstellationPath, isConstellationPath } = await vite.ssrLoadModule('/src/data/constellation.ts')
    const { REGIONS } = await vite.ssrLoadModule('/src/data/regions.ts')
    const drops = [{ itemId: 'flower', weight: 3 }, { itemId: 'leaf', weight: 1 }]
    let seed = 1234567
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 2 ** 32
    }
    let weightedFirst = 0
    const pathsFor = (board, material) => {
      const walk = path => {
        if (path.length === 4) return true
        return board.some((id, next) => id === material
          && updateConstellationPath(path, next, board).length === path.length + 1
          && walk([...path, next]))
      }
      return board.some((id, index) => id === material && walk([index]))
    }
    for (let i = 0; i < 1000; i++) {
      const board = createConstellationBoard(drops, random)
      assert.equal(board.length, 16)
      assert.ok(pathsFor(board, 'flower'))
      assert.ok(pathsFor(board, 'leaf'))
      if (board[0] === 'flower') weightedFirst++
    }
    assert.ok(weightedFirst > 680 && weightedFirst < 820, `weighted first choice: ${weightedFirst}`)
    for (const region of REGIONS) {
      const options = new Set(region.dropTable.map(drop => drop.itemId))
      assert.equal(region.discoveryTotals.spirit, 4)
      assert.equal(region.eventTemplates.filter(event => event.gameType === 'constellation').length, 1)
      for (let i = 0; i < 100; i++) {
        const board = createConstellationBoard(region.dropTable, random)
        assert.ok(board.every(id => options.has(id)))
        assert.ok([...new Set(board)].filter(id => pathsFor(board, id)).length >= 2)
      }
    }
    const board = ['leaf', 'leaf', 'leaf', 'leaf', 'leaf', 'flower', 'flower', 'leaf',
      'leaf', 'flower', 'flower', 'leaf', 'leaf', 'leaf', 'leaf', 'leaf']
    let path = updateConstellationPath([], 5, board)
    for (const cell of [6, 10, 9]) path = updateConstellationPath(path, cell, board)
    assert.deepEqual(path, [5, 6, 10, 9])
    assert.equal(isConstellationPath(path, board), true)
    assert.deepEqual(updateConstellationPath(path, 8, board), path)
    path = updateConstellationPath(path, 10, board)
    assert.deepEqual(path, [5, 6, 10])
    assert.deepEqual(updateConstellationPath(path, 5, board), path)
    assert.deepEqual(updateConstellationPath(path, 15, board), path)
    assert.deepEqual(updateConstellationPath(path, 11, board), path)
    assert.equal(isConstellationPath([0, 1, 2, 6], board), false)
    assert.equal(isConstellationPath([0, 1, 5, 1]), false)
    assert.equal(isConstellationPath([0, 1, 6, 7]), false)
  })
})

test('starting and cancelling a constellation saves the board and never grants rewards', async () => {
  await withStore(async ({ store, reload, fail }) => {
    store.setState({ screen: 'map1', activeHiddenStage: null })
    fail(true)
    assert.equal(store.getState().startConstellation(1).ok, false)
    assert.equal(store.getState().constellationRun, null)
    fail(false)
    assert.equal(store.getState().startConstellation(1).ok, true)
    const run = store.getState().constellationRun
    assert.equal(run.board.length, 16)
    assert.equal(store.getState().startConstellation(1).ok, false)
    const restored = (await reload()).store
    assert.deepEqual(restored.getState().constellationRun, run)
    assert.equal(restored.getState().restoreDayResult(), true)
    assert.equal(restored.getState().screen, 'map1')
    assert.equal(restored.getState().clearConstellation(run.id).ok, true)
    assert.equal(restored.getState().gameDay.activities, 0)
    assert.equal((await reload()).store.getState().constellationRun, null)
  })
})

test('a completed old run can be replaced, and starting works without crypto.randomUUID', async () => {
  await withStore(async ({ store, reload }) => {
    const previousCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto')
    try {
      Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true })
      const old = {
        id: 'old-completed-run', stage: 1, board: Array(16).fill('flower'),
        result: { exp: 0, gold: 0, mana: 0, auctionTickets: 0, materials: 4, itemRewards: [], etcRewards: [] },
      }
      store.setState({ screen: 'map2', activeHiddenStage: null, constellationRun: old })
      assert.equal(store.getState().startConstellation(2).ok, true)
      const run = store.getState().constellationRun
      assert.notEqual(run.id, old.id)
      assert.equal(run.stage, 2)
      assert.equal(run.result, null)
      assert.deepEqual((await reload()).store.getState().constellationRun, run)
      assert.equal(store.getState().startConstellation(2).ok, false)
    } finally {
      if (previousCrypto) Object.defineProperty(globalThis, 'crypto', previousCrypto)
      else delete globalThis.crypto
    }
  })
})

test('a constellation event claims only four matching materials once and restores its exploration', async () => {
  const emptyResult = { exp: 0, gold: 0, mana: 0, auctionTickets: 0, materials: 0, itemRewards: [], etcRewards: [] }
  const snapshot = {
    used: 6,
    rewardPlan: { result: emptyResult, expByStep: [1, 1, 1, 1, 1, 1],
      goldByStep: [1, 1, 1, 1, 1, 1], manaByStep: [0, 0, 0, 0, 0, 0], items: [] },
    spiritPlan: { spiritCount: 1, spiritStepTemplateByIndex: { 5: { templateId: 'spirit_material_trail', gameKey: 'constellation' } } },
    eventHistory: ['empty', 'regional', 'treasure', 'empty', 'regional', 'spirit'],
    merchantEncountered: false,
  }
  await withStore(async ({ store, reload, fail, vite }) => {
    store.setState({ screen: 'map1', activeHiddenStage: null })
    assert.equal(store.getState().startConstellation(1, snapshot).ok, true)
    const run = store.getState().constellationRun
    const { isConstellationPath } = await vite.ssrLoadModule('/src/data/constellation.ts')
    const paths = []
    const walk = path => {
      if (path.length === 4) {
        paths.push(path)
        return
      }
      const last = path.at(-1)
      for (let next = 0; next < 16; next++) {
        if (!path.includes(next) && Math.abs(Math.floor(last / 4) - Math.floor(next / 4))
          + Math.abs(last % 4 - next % 4) === 1) walk([...path, next])
      }
    }
    for (let i = 0; i < 16; i++) walk([i])
    const valid = paths.find(path => isConstellationPath(path, run.board))
    const mixed = paths.find(path => !isConstellationPath(path, run.board))
    assert.ok(valid && mixed)
    assert.equal(store.getState().completeConstellation(run.id, mixed, emptyResult).ok, false)
    const before = store.getState()
    fail(true)
    assert.equal(before.completeConstellation(run.id, valid, emptyResult).ok, false)
    assert.deepEqual(store.getState().inventory, before.inventory)
    fail(false)
    const outcome = store.getState().completeConstellation(run.id, valid, emptyResult)
    assert.equal(outcome.ok, true)
    assert.deepEqual(outcome.result.itemRewards.map(item => [item.id, item.count]), [[run.board[valid[0]], 4]])
    assert.equal(store.getState().gameDay.activities, before.gameDay.activities)
    assert.equal(store.getState().auction.tickets, before.auction.tickets)
    assert.equal(store.getState().constellationDiscoveries[1], 1)
    assert.equal(store.getState().completeConstellation(run.id, valid, emptyResult).alreadyCompleted, true)
    const restored = await reload()
    assert.deepEqual(restored.store.getState().constellationRun.eventSnapshot, snapshot)
    assert.equal(restored.store.getState().inventory[run.board[valid[0]]], (before.inventory[run.board[valid[0]]] ?? 0) + 4)
    assert.equal(restored.store.getState().completeConstellation(run.id, valid, emptyResult).alreadyCompleted, true)
    const { default: Screen } = await restored.vite.ssrLoadModule('/src/components/AdventureMapScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(Screen, {
      stage: 1, backgroundSrc: 'background', circleSrc: 'circle', footstepSrc: 'footstep',
    }))
    assert.match(html, /탐색 횟수 \(0 \/ 6\)/)
    assert.match(html, /같은 재료 4개/)
    assert.doesNotMatch(html, /탐험 결과 배경/)
  })
})

test('constellation saves selected materials, bonuses, activity and spirit progress exactly once', async () => {
  const board = ['flower', 'leaf', 'flower', 'water', 'leaf', 'water', 'soil', 'star',
    'flower', 'soil', 'star', 'water', 'flower', 'leaf', 'soil', 'star']
  const run = { id: 'constellation-test', stage: 1, board, result: null }
  const base = { exp: 30, gold: 12, mana: 1, auctionTickets: 1, materials: 10,
    itemRewards: [
      { id: 'star', name: '별', count: 10, iconSrc: '/star.png', category: '재료', rarity: 'rare' },
      { id: 'forest_trace', name: '숲의 잔향', count: 2, iconSrc: '/trace.png', category: '기타', rarity: 'common' },
    ],
    etcRewards: [{ id: 'forest_trace', name: '숲의 잔향', count: 2, iconSrc: '/trace.png', rarity: 'common' }] }
  await withStore(async ({ store, reload, fail, saved, vite }) => {
    store.setState({ screen: 'map1', activeHiddenStage: null })
    const before = store.getState()
    const priorSave = saved.get(key)
    assert.equal(before.completeConstellation(run.id, [0, 1, 6, 2], base).ok, false)
    fail(true)
    assert.equal(store.getState().completeConstellation(run.id, [0, 1, 2, 6], base).ok, false)
    assert.equal(saved.get(key), priorSave)
    assert.equal(store.getState().gameDay.activities, before.gameDay.activities)
    fail(false)
    const outcome = store.getState().completeConstellation(run.id, [0, 1, 2, 6], base)
    assert.equal(outcome.ok, true)
    assert.deepEqual(outcome.result.itemRewards.map(item => [item.id, item.count]),
      [['flower', 2], ['leaf', 1], ['soil', 1], ['forest_trace', 2]])
    assert.equal(outcome.result.materials, 4)
    const completed = store.getState()
    assert.equal(completed.inventory.flower, (before.inventory.flower ?? 0) + 2)
    assert.equal(completed.inventory.leaf, (before.inventory.leaf ?? 0) + 1)
    assert.equal(completed.inventory.soil, (before.inventory.soil ?? 0) + 1)
    assert.equal(completed.inventory.star ?? 0, before.inventory.star ?? 0)
    assert.equal(completed.inventory.forest_trace, before.inventory.forest_trace + 2)
    assert.equal(completed.auction.tickets, before.auction.tickets + 1)
    assert.equal(completed.gameDay.activities, before.gameDay.activities + 1)
    assert.equal(completed.constellationDiscoveries[1], 1)
    assert.equal(completed.completeConstellation(run.id, [0, 1, 2, 6], base).alreadyCompleted, true)
    assert.equal(store.getState().gameDay.activities, completed.gameDay.activities)
    const { store: restored, vite: restoredVite } = await reload()
    assert.deepEqual(restored.getState().constellationRun.result, outcome.result)
    assert.equal(restored.getState().constellationDiscoveries[1], 1)
    assert.equal(restored.getState().restoreDayResult(), true)
    assert.equal(restored.getState().screen, 'map1')
    assert.equal(restored.getState().completeConstellation(run.id, [0, 1, 2, 6], base).alreadyCompleted, true)
    assert.equal(restored.getState().gameDay.activities, completed.gameDay.activities)
    const { default: Screen } = await restoredVite.ssrLoadModule('/src/components/AdventureMapScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(Screen, {
      stage: 1, backgroundSrc: 'background', circleSrc: 'circle', footstepSrc: 'footstep',
    }))
    assert.match(html, /1\/4/)
    assert.match(html, /7%/)
    assert.doesNotMatch(html, /꽃 ×2/)
    assert.match(html, /꽃 상세 보기/)
    assert.equal(restored.getState().clearConstellation(run.id).ok, true)
    assert.equal(restored.getState().completeConstellation(run.id, [0, 1, 2, 6], base).ok, false)
  }, { constellationRun: run })
})

test('third constellation restores its result and clears the run when advancing the day', async () => {
  const board = Array(16).fill('flower')
  const base = { exp: 0, gold: 0, mana: 0, auctionTickets: 0, materials: 0, itemRewards: [], etcRewards: [] }
  await withStore(async ({ store, reload }) => {
    store.setState(state => ({ screen: 'map1', gameDay: { ...state.gameDay, activities: 2 } }))
    assert.equal(store.getState().completeConstellation('third', [0, 1, 2, 3], base).ok, true)
    const restored = (await reload()).store
    assert.equal(restored.getState().gameDay.pending.kind, 'exploration')
    assert.equal(restored.getState().restoreDayResult(), true)
    assert.equal(restored.getState().confirmDayResult().ok, true)
    assert.equal(restored.getState().constellationRun, null)
    assert.equal((await reload()).store.getState().constellationRun, null)
  }, { constellationRun: { id: 'third', stage: 1, board, result: null } })
})

test('matching is eligible in half of exploration plans without excluding other games', async () => {
  await withStore(async ({ vite }) => {
    const { pickExplorationSpiritGames } = await vite.ssrLoadModule('/src/data/drops.ts')
    const games = ['timing', 'matching', 'fortune']
    assert.deepEqual(new Set(pickExplorationSpiritGames(games, 3, () => .4999)), new Set(games))
    assert.deepEqual(new Set(pickExplorationSpiritGames(games, 3, () => .5)), new Set(['timing', 'fortune']))
    assert.equal(pickExplorationSpiritGames(games, 1, () => .5).length, 1)
    const included = Array.from({ length: 1000 }, (_, index) =>
      pickExplorationSpiritGames(['matching'], 1, () => (index + .5) / 1000).length)
    assert.equal(included.reduce((sum, count) => sum + count, 0), 500)
  })
})

test('exploration result omits zero rewards and an empty loot grid', async () => {
  const gameDay = { day: 1, date: '2026-01-01', activities: 3, pending: { kind: 'exploration', stage: 1,
    result: { exp: 12, gold: 4, mana: 0, materials: 0, auctionTickets: 0, itemRewards: [], etcRewards: [] } } }
  await withStore(async ({ vite }) => {
    const { default: Screen } = await vite.ssrLoadModule('/src/components/AdventureMapScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(Screen, {
      stage: 1, backgroundSrc: 'background', circleSrc: 'circle', footstepSrc: 'footstep',
    }))
    const result = html.slice(html.indexOf('alt="탐험 결과 배경"'))
    assert.match(result, /경험치/)
    assert.match(result, />골드</)
    assert.doesNotMatch(result, />마나<\/span>/)
    assert.doesNotMatch(result, />재료<\/span>/)
    assert.doesNotMatch(result, /grid-cols-6/)
  }, { gameDay })
})

test('exploration narrative wraps naturally without retaining forced line breaks', async () => {
  await withStore(async ({ vite }) => {
    const { formatExplorationText } = await vite.ssrLoadModule('/src/components/AdventureMapScreen.tsx')
    assert.equal(formatExplorationText('별꽃이 시들었습니다.\n빛을 모아 주세요.'), '별꽃이 시들었습니다. 빛을 모아 주세요.')
    assert.equal(formatExplorationText('풍차가 다시 힘차게\n돌기 시작했습니다.'), '풍차가 다시 힘차게 돌기 시작했습니다.')
    assert.equal(formatExplorationText('  이미 자연스러운 문장입니다.  '), '이미 자연스러운 문장입니다.')
  })
})
