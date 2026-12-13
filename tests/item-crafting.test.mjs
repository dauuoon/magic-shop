import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

test('all material combinations resolve names and preserve crafted names in inventory', async () => {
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
    assert.deepEqual(craft.getStirPresetRatios(['star', 'soil', 'wind'], 'soil'), [20, 60, 20])
    assert.deepEqual(craft.getStirPresetRatios(['star', 'soil', 'wind'], 'wind'), [20, 20, 60])
    assert.deepEqual(craft.getStirPresetRatios(['wind', 'soil', 'star'], 'wind'), [60, 20, 20])
    assert.equal(craft.getStirPresetRatios(['star', 'soil', 'flower'], 'wind'), null)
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
    store.setState({ inventory: inventoryWithMaterials })
    const originalRandom = Math.random
    let storeTieRolls = 0
    Math.random = () => {
      storeTieRolls += 1
      return 0.9
    }
    const tieResult = store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 40, 20])
    Math.random = originalRandom
    assert.equal(tieResult.ok, true)
    assert.equal(storeTieRolls, 1)
    const tieItem = store.getState().craftedItems[tieResult.itemId]
    assert.equal(tieItem.name, '묵직한 바람별흙')
    assert.equal(tieItem.modifierMaterialId, 'soil')
    assert.deepEqual(tieItem.craftedMaterialIds, ['star', 'soil', 'wind'])
    assert.deepEqual(
      ['star', 'soil', 'wind'].map((id) => store.getState().inventory[id]),
      [0, 0, 0],
    )
    assert.equal(store.getState().inventory.star_footprint, undefined)

    const comboResult = store.getState().craftItemFromMaterials(['flower', 'leaf', 'ether'], [30, 30, 40])
    assert.equal(comboResult.ok, true)
    const comboItem = store.getState().craftedItems[comboResult.itemId]
    assert.equal(comboItem.name, '몽환적인 꽃에테르잎')
    assert.equal(comboItem.modifierMaterialId, 'ether')
    assert.equal(store.getState().inventory[comboResult.itemId], 1)
    assert.deepEqual(
      ['flower', 'leaf', 'ether'].map((id) => store.getState().inventory[id]),
      [0, 0, 0],
    )
    const inventory = store.getState().inventory
    assert.equal(inventory.star_footprint, undefined)
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [61, 20, 19]).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [34, 33, 33]).reason, 'invalidSelection')
    store.setState({ inventory: { ...inventory, star: 1, soil: 1, wind: 1 } })
    const before = { ...store.getState().inventory }
    failWrites = true
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 30, 20]).reason, 'invalidSelection')
    const craftedItemsBeforeFailure = { ...store.getState().craftedItems }
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 40, 20]).reason, 'storage')
    assert.deepEqual(store.getState().inventory, before)
    assert.deepEqual(store.getState().craftedItems, craftedItemsBeforeFailure)
    failWrites = false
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
    assert.deepEqual(persistedNames, ['몽환적인 꽃에테르잎', '묵직한 바람별흙'])
    assert.equal(reloadedStore.getState().inventory.star_footprint, undefined)
    const { default: InventoryScreen } = await reloadVite.ssrLoadModule('/src/components/InventoryScreen.tsx')
    assert.match(renderToStaticMarkup(React.createElement(InventoryScreen)), /몽환적인 꽃에테르잎/)
    const { default: CraftedItemIcon } = await reloadVite.ssrLoadModule('/src/components/CraftedItemIcon.tsx')
    const icon = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: ['star', 'soil', 'wind'],
      modifierMaterialId: 'star',
    }))
    assert.equal((icon.match(/<circle/g) ?? []).length, 3)
    assert.match(icon, /#d5ad5c/)
    assert.match(icon, /#ab805d/)
  } finally {
    await reloadVite.close()
    delete globalThis.localStorage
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
    assert.doesNotMatch(three, /<img/)
  } finally {
    await vite.close()
  }
})

test('stir screen shows the two material-ratio comparison presets', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  try {
    const { default: CraftStirScreen } = await vite.ssrLoadModule('/src/components/CraftStirScreen.tsx')
    const markup = renderToStaticMarkup(React.createElement(CraftStirScreen, {
      materialIds: ['star', 'soil', 'wind'],
      ratios: [20, 60, 20],
      onRatiosChange: () => {},
      onBack: () => {},
      onFinish: () => ({ ok: false, reason: 'insufficientMaterials' }),
    }))
    assert.match(markup, /천천히 저어 주세요/)
    assert.match(markup, /젓개 불러오는 중/)
    assert.match(markup, /흙 중심 20 · 60 · 20/)
    assert.match(markup, /바람 중심 20 · 20 · 60/)
    assert.match(markup, /완성하기/)
    assert.equal((markup.match(/<canvas/g) ?? []).length, 1)
  } finally {
    await vite.close()
  }
})
