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

async function withStore(run) {
  const saved = new Map([[key, JSON.stringify({
    level: 1, expInLevel: 0, coins: 100, mana: 2, manaUpdatedAt: 9999999999999,
    inventory: Object.fromEntries(traces.map(trace => [trace, 5])),
    appraiserRelationshipsVersion: 2,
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
    assert.equal(EXPEDITION_REWARD_DRAFT.exploreSteps, 5)
    assert.ok(REGIONS.every(region => region.exploreSteps === 5))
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

test('map shows five steps and skip availability before exploration', async () => {
  await withStore(async ({ store, vite }) => {
    store.setState({ screen: 'map1', activeHiddenStage: null })
    const { default: Screen } = await vite.ssrLoadModule('/src/components/AdventureMapScreen.tsx')
    const html = renderToStaticMarkup(React.createElement(Screen, {
      stage: 1, backgroundSrc: 'background', circleSrc: 'circle', footstepSrc: 'footstep',
    }))
    assert.match(html, /탐색 횟수 \(5 \/ 5\)/)
    assert.match(html, /탐험 스킵/)
    assert.equal((html.match(/alt="progress filled"/g) ?? []).length, 5)
  })

  test('exploration narrative wraps naturally without retaining forced line breaks', async () => {
    await withStore(async ({ vite }) => {
      const { formatExplorationText } = await vite.ssrLoadModule('/src/components/AdventureMapScreen.tsx')
      assert.equal(formatExplorationText('별꽃이 시들었습니다.\n빛을 모아 주세요.'), '별꽃이 시들었습니다. 빛을 모아 주세요.')
      assert.equal(formatExplorationText('풍차가 다시 힘차게\n돌기 시작했습니다.'), '풍차가 다시 힘차게 돌기 시작했습니다.')
      assert.equal(formatExplorationText('  이미 자연스러운 문장입니다.  '), '이미 자연스러운 문장입니다.')
    })
  })
})
