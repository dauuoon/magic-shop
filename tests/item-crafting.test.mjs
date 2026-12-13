import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

test('craft ratios, variants, and persistent inventory', async () => {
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
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    assert.deepEqual(craft.getOrderedCraftMaterials(['wind', 'soil', 'star']), ['star', 'soil', 'wind'])
    for (const [ratios, id] of [
      [[40, 30, 30], 'star_footprint_bright'],
      [[40, 40, 20], 'star_footprint'],
      [[60, 20, 20], 'star_footprint_bright'],
      [[20, 60, 20], 'star_footprint_old'],
      [[20, 20, 60], 'star_footprint_deep'],
    ]) {
      assert.equal(craft.getCraftResultItemId(['star', 'soil', 'wind'], ratios), id)
    }
    assert.deepEqual(craft.INITIAL_CRAFT_RATIOS, [40, 30, 30])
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
    store.setState({ inventory: { star: 4, soil: 4, wind: 4, star_footprint: 2 } })
    for (const [ratios, itemId] of [
      [[60, 20, 20], 'star_footprint_bright'],
      [[20, 60, 20], 'star_footprint_old'],
      [[20, 20, 60], 'star_footprint_deep'],
      [[40, 30, 30], 'star_footprint_bright'],
    ]) {
      assert.deepEqual(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], ratios), { ok: true, itemId })
    }
    const inventory = store.getState().inventory
    assert.deepEqual(inventory, { star: 0, soil: 0, wind: 0, star_footprint: 2, star_footprint_bright: 2, star_footprint_old: 1, star_footprint_deep: 1 })
    assert.deepEqual(JSON.parse(saved.get('spiria.game-state.v1')).inventory, inventory)
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 30, 30]).reason, 'insufficientMaterials')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'flower'], [40, 30, 30]).reason, 'unknownRecipe')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [61, 20, 19]).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [34, 33, 33]).reason, 'invalidSelection')
    store.setState({ inventory: { ...inventory, star: 1, soil: 1, wind: 1 } })
    const before = store.getState().inventory
    failWrites = true
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 30, 30]).reason, 'storage')
    assert.deepEqual(store.getState().inventory, before)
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
    assert.doesNotMatch(three, /<img/)
  } finally {
    await vite.close()
  }
})
