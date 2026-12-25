import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const key = 'spiria.game-state.v1'

test('legacy visit days migrate once and game day survives reload and storage failure', async () => {
  const saved = new Map([[key, JSON.stringify({
    level: 4, expInLevel: 3, coins: 125, inventory: { flower: 7 }, mana: 2, manaUpdatedAt: null,
    buyerId: 'edwin', appraiserRelationshipsVersion: 2, visitDays: ['2026-12-25', '2026-12-29'],
  })]])
  let fail = false
  const servers = []
  globalThis.localStorage = {
    getItem: name => saved.get(name) ?? null,
    setItem: (name, value) => { if (fail) throw new Error('storage unavailable'); saved.set(name, String(value)) },
    removeItem: name => saved.delete(name),
  }
  const load = async () => {
    const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    servers.push(vite)
    return (await vite.ssrLoadModule('/src/lib/store.ts')).default
  }
  try {
    let store = await load()
    assert.equal(store.getState().gameDay.day, 2)
    assert.equal(store.getState().ensureGameDay().ok, true)
    assert.equal(JSON.parse(saved.get(key)).coins, 125)
    assert.equal(JSON.parse(saved.get(key)).inventory.flower, 7)
    store.getState().addCoins(5)
    assert.deepEqual(JSON.parse(saved.get(key)).visitDays, ['2026-12-25', '2026-12-29'])
    store = await load()
    assert.equal(store.getState().gameDay.day, 2)
    const before = saved.get(key)
    fail = true
    assert.equal(store.getState().ensureGameDay().ok, false)
    assert.equal(store.getState().gameDayError, true)
    assert.equal(saved.get(key), before)
    fail = false
    assert.equal(store.getState().ensureGameDay().ok, true)
    assert.equal(store.getState().gameDay.day, 2)
    assert.equal(store.getState().gameDayError, false)
    assert.equal((await load()).getState().gameDay.day, 2)
    store.getState().resetGameData()
    assert.equal(store.getState().gameDay.day, 1)
    assert.equal((await load()).getState().gameDay.day, 1)
  } finally {
    for (const server of servers) await server.close()
    delete globalThis.localStorage
  }
})

test('invalid saved visit records are reported without replacement', async () => {
  const saved = new Map([[key, JSON.stringify({ buyerId: 'edwin', appraiserRelationshipsVersion: 2, visitDays: ['not-a-date'] })]])
  globalThis.localStorage = {
    getItem: name => saved.get(name) ?? null,
    setItem: (name, value) => saved.set(name, String(value)),
    removeItem: name => saved.delete(name),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const before = saved.get(key)
    assert.equal(store.getState().gameDayError, true)
    assert.equal(store.getState().ensureGameDay().ok, false)
    assert.equal(saved.get(key), before)
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})

test('day display accommodates four digits and larger values without truncation', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: name => saved.get(name) ?? null,
    setItem: (name, value) => saved.set(name, String(value)),
    removeItem: name => saved.delete(name),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { default: SideActions } = await vite.ssrLoadModule('/src/components/SideActions.tsx')
    for (const [count, size] of [[1, 20], [9999, 19], [10000, 15.2]]) {
      store.getInitialState().gameDay.day = count
      const html = renderToStaticMarkup(React.createElement(SideActions, null))
      assert.match(html, new RegExp(`aria-label="${count}일차"`))
      assert.match(html, new RegExp(`font-size:${size}px">${count}</span>`))
    }
    store.getInitialState().gameDayError = true
    assert.match(renderToStaticMarkup(React.createElement(SideActions, null)), /role="alert" aria-label="게임 일차를 저장하지 못했어요."/)
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})
