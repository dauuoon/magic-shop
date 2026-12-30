import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

test('stone bag collisions transfer force, stay bounded and settle', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { stepBagBodies, limitBagVelocity } = await vite.ssrLoadModule('/src/lib/stoneBagPhysics.ts')
    const bounds = { width: 300, height: 500, radius: 25 }
    const body = (id, x, vx = 0) => ({ id, x, y: .5, angle: 0, order: 0, vx, vy: 0, spin: 0 })
    const stones = [body('held', .35, 300), body('middle', .50), body('last', .67)]
    const impact = stepBagBodies(stones, bounds, 0, 'held')
    assert.ok(impact > 0)
    assert.ok(stones[1].x > .50)
    assert.ok(stones[1].vx > 0)
    for (let i = 0; i < 180; i++) stepBagBodies(stones, bounds, 1 / 60)
    for (const stone of stones) {
      assert.equal(stone.vx, 0)
      assert.equal(stone.vy, 0)
      assert.ok(stone.x >= bounds.radius / bounds.width && stone.x <= 1 - bounds.radius / bounds.width)
      assert.ok(stone.y >= bounds.radius / bounds.height && stone.y <= 1 - bounds.radius / bounds.height)
    }
    for (let i = 0; i < stones.length - 1; i++) {
      const gap = Math.hypot((stones[i + 1].x - stones[i].x) * bounds.width, (stones[i + 1].y - stones[i].y) * bounds.height)
      assert.ok(gap > bounds.radius * 1.95)
    }
    const edge = body('edge', .92, 700)
    stepBagBodies([edge], bounds, .04)
    assert.ok(edge.x <= 1 - bounds.radius / bounds.width)
    assert.ok(edge.vx <= 0)
    assert.ok(Math.hypot(...limitBagVelocity(3000, 4000)) <= 700.001)
  } finally { await vite.close() }
})

test('stone contacts sound once until separation and glancing impacts cause rotation', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { stepBagBodies } = await vite.ssrLoadModule('/src/lib/stoneBagPhysics.ts')
    const bounds = { width: 300, height: 500, radius: 25 }
    const a = { id: 'a', x: .3, y: .5, angle: 0, order: 0, vx: 100, vy: 150, spin: 0 }
    const b = { id: 'b', x: .45, y: .5, angle: 0, order: 1, vx: 0, vy: 0, spin: 0 }
    const contacts = new Set()
    const impacts = []
    const step = () => stepBagBodies([a, b], bounds, 0, 'a', contacts, (impact, pair, point) => impacts.push({ impact, pair, point }))
    step()
    assert.equal(impacts.length, 1)
    assert.ok(impacts[0].impact > 0)
    assert.equal(impacts[0].pair, '["a","b"]')
    assert.ok(Number.isFinite(impacts[0].point.x))
    assert.ok(Number.isFinite(impacts[0].point.y))
    assert.notEqual(b.spin, 0)
    const angle = b.angle
    a.vx = a.vy = b.vx = b.vy = 0
    stepBagBodies([a, b], bounds, .04, 'a', contacts, impact => impacts.push(impact))
    assert.notEqual(b.angle, angle)
    a.x = b.x - .16
    a.vx = 100
    step()
    assert.equal(impacts.length, 1)
    a.x = .1
    step()
    a.x = b.x - .15
    a.vx = 100
    b.vx = 0
    step()
    assert.equal(impacts.length, 2)
  } finally { await vite.close() }
})

test('a fast drag pushes stones along its path instead of passing through them', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { moveHeldBagBody } = await vite.ssrLoadModule('/src/lib/stoneBagPhysics.ts')
    const bounds = { width: 400, height: 500, radius: 25 }
    const held = { id: 'a', x: .2, y: .5, angle: 0, order: 0, vx: 0, vy: 0, spin: 0 }
    const neighbor = { id: 'b', x: .5, y: .5, angle: 0, order: 1, vx: 0, vy: 0, spin: 0 }
    const impacts = []
    moveHeldBagBody(held, [held, neighbor], bounds, .75, .5, 400, 0, new Set(), impact => impacts.push(impact))
    assert.ok(neighbor.x > .5)
    assert.ok(neighbor.x > held.x)
    assert.ok(impacts.length > 0)
    assert.equal(held.vx, 0)
  } finally { await vite.close() }
})

test('smaller collision bounds permit visible overlap while keeping stones inside the bag', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { stepBagBodies, clampBagBody } = await vite.ssrLoadModule('/src/lib/stoneBagPhysics.ts')
    const bounds = { width: 300, height: 500, radius: 20, edgeRadius: 37 }
    const a = { id: 'a', x: .3, y: .5, angle: 0, order: 0, vx: 0, vy: 0, spin: 0 }
    const b = { id: 'b', x: .47, y: .5, angle: 0, order: 1, vx: 0, vy: 0, spin: 0 }
    stepBagBodies([a, b], bounds, 0)
    assert.equal(a.x, .3)
    assert.equal(b.x, .47)
    b.x = .42
    a.vx = 100
    stepBagBodies([a, b], bounds, 0)
    assert.ok(b.vx > 0)
    a.x = 0
    clampBagBody(a, bounds)
    assert.equal(a.x, 37 / 300)
  } finally { await vite.close() }
})

test('enlarged stones can be settled within the bag without deep overlap', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { initialBagPosition, stepBagBodies } = await vite.ssrLoadModule('/src/lib/stoneBagPhysics.ts')
    const bounds = { width: 320, height: 616, radius: 320 * .245 * 1.65 * .37 }
    const stones = Array.from({ length: 12 }, (_, i) => ({
      id: `stone_${i}`, ...initialBagPosition(`stone_${i}`, i), vx: 0, vy: 0, spin: 0,
    }))
    for (let i = 0; i < 20; i++) stepBagBodies(stones, bounds, 0)
    for (const [i, a] of stones.entries()) {
      assert.ok(a.x >= bounds.radius / bounds.width - .001 && a.x <= 1 - bounds.radius / bounds.width + .001)
      assert.ok(a.y >= bounds.radius / bounds.height - .001 && a.y <= 1 - bounds.radius / bounds.height + .001)
      for (const b of stones.slice(i + 1)) {
        const distance = Math.hypot((b.x - a.x) * bounds.width, (b.y - a.y) * bounds.height)
        assert.ok(distance >= bounds.radius * 1.9)
      }
    }
  } finally { await vite.close() }
})

test('stone bag sound effects keep playing when only the music is muted', async () => {
  const played = []
  const random = Math.random
  globalThis.localStorage = { getItem: () => 'false', setItem: () => {}, removeItem: () => {} }
  globalThis.Audio = class {
    constructor(src) { this.src = src }
    play() { played.push(this.src); return Promise.resolve() }
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { playBagSound } = await vite.ssrLoadModule('/src/components/StoneBagSurface.tsx')
    playBagSound('fall')
    playBagSound('collision', .5)
    Math.random = () => .1
    playBagSound('detail')
    Math.random = () => .9
    playBagSound('detail')
    assert.deepEqual(played.map(src => src.split('/').pop()), ['magicstone_drop.mp3', 'magicstone_drop.mp3', 'twinkle.mp3', 'twinkle2.mp3'])
  } finally {
    Math.random = random
    delete globalThis.Audio
    delete globalThis.localStorage
    await vite.close()
  }
})

test('stone bag layout persists independently and rejects invalid positions without spending items', async () => {
  const saved = new Map()
  let fail = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw new Error('storage full'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  let vite
  try {
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    let { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const layout = { stone_a: { x: .3, y: .6, angle: -14, order: 2 } }
    store.setState({ inventory: { flower: 7 }, craftedItems: {} })
    assert.equal(store.getState().saveStoneBagLayout(layout).ok, true)
    assert.equal(store.getState().saveStoneBagLayout({ bad: { x: NaN, y: .5, angle: 0, order: 0 } }).ok, false)
    fail = true
    assert.equal(store.getState().saveStoneBagLayout({ stone_a: { ...layout.stone_a, x: .8 } }).ok, false)
    assert.deepEqual(store.getState().stoneBagLayout, layout)
    fail = false
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.deepEqual(store.getState().stoneBagLayout, layout)
    assert.equal(store.getState().inventory.flower, 7)
  } finally {
    if (vite) await vite.close()
    delete globalThis.localStorage
  }
})

test('inventory displays every owned stone together in one bag', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { default: InventoryScreen } = await vite.ssrLoadModule('/src/components/InventoryScreen.tsx')
    const state = store.getInitialState()
    state.craftedItems = Object.fromEntries(Array.from({ length: 14 }, (_, i) => {
      const id = `stone_${i}`
      return [id, { id, name: `돌 ${i}`, category: '기타', craftedMaterialIds: ['flower', 'wind', 'star'],
        modifierMaterialId: 'flower', liquidSnapshot: 'data:image/png;base64,aGVsbG8=', crystalSeed: 4294967300 + i,
        rarity: 'rare', mixTenths: 423, targetMixTenths: 450,
        glowType: 'silver', runeBoard: { size: 4, placements: [], effects: [], paths: [], ornament: 'butterfly', ornamentStyle: 'light' } }]
    }))
    state.inventory = { flower: 42, forest_trace: 5, ...Object.fromEntries(Object.keys(state.craftedItems).map(id => [id, 1])), stone_0: 2 }
    state.stoneBagLayout = {}
    state.bagSelectedItemId = null
    const html = renderToStaticMarkup(React.createElement(InventoryScreen))
    assert.match(html, /back_bag\.png/)
    assert.match(html, /마법석 15개/)
    assert.match(html, /×2/)
    assert.equal((html.match(/자세히 보기/g) ?? []).length, 14)
    assert.doesNotMatch(html, /다음 페이지/)
    assert.doesNotMatch(html, />재료\(|>기타\(|it_flower\.png|forest_trace/)
    assert.doesNotMatch(html, /stone-light-aura/)
    assert.match(html, /stone-glitter/)
    assert.doesNotMatch(html, /crystal-faceted is-animated/)
    state.bagSelectedItemId = 'stone_0'
    const detail = renderToStaticMarkup(React.createElement(InventoryScreen))
    assert.match(detail, /make2_back\.png/)
    assert.match(detail, /마법석 상세/)
    assert.match(detail, /<h1[^>]*>돌 0<\/h1>/)
    assert.match(detail, /보유 ×2/)
    assert.match(detail, /레어<\/span> · 꽃 · 바람 · 별/)
    assert.doesNotMatch(detail, /혼합률|목표 45\.0%/)
    assert.match(detail, /드래그하여 마법석을 기울여 보세요/)
    assert.match(detail, /감정하기/)
    assert.match(detail, /경매 출품/)
    assert.match(detail, /stone-light-aura.*is-animated/)
    assert.match(detail, /stone-glitter/)
    assert.match(detail, /crystal-faceted is-animated/)
    state.stoneAppraisals = { stone_0: { status: 'completed', finalPrice: 115, bonusFeature: 'material', bonusAmount: 15 } }
    const appraised = renderToStaticMarkup(React.createElement(InventoryScreen))
    const appraisal = appraised.match(/<p class="bag-detail-appraisal">.*?<\/p>/)?.[0]
    assert.ok(appraisal)
    assert.match(appraisal, /115<\/span><\/span> \(\+15\)/)
    assert.equal((appraisal.match(/money\.png/g) ?? []).length, 1)
    assert.doesNotMatch(appraisal, /감정 보너스/)
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})
