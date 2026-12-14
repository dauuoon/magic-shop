import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

test('magic stone targets and rarity boundaries use truncated tenths', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { MAGIC_STONE_TARGETS, getMagicStoneRarity, formatMagicStoneTargetHint, getMagicStoneHintMask, formatDiscoveredMagicStoneTarget } = await vite.ssrLoadModule('/src/data/magicStoneBalance.ts')
    const { getMixTenths } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    assert.deepEqual(MAGIC_STONE_TARGETS, {
      flower: 243, leaf: 192, soil: 344, water: 392, fire: 226, wind: 147,
      star: 214, moon: 362, light: 275, magic: 293, ether: 318, gem: 261,
    })
    for (const target of Object.values(MAGIC_STONE_TARGETS)) {
      for (const direction of [-1, 1]) {
        for (const [difference, rarity] of [[0, 'legendary'], [10, 'legendary'], [11, 'epic'], [30, 'epic'], [31, 'rare'], [60, 'rare'], [61, 'common']]) {
          assert.equal(getMagicStoneRarity(target + direction * difference, target), rarity)
        }
      }
    }
    assert.equal(getMixTenths(25.3999), 253)
    assert.equal(getMagicStoneRarity(getMixTenths(25.3999), 243), 'legendary')
    assert.equal(getMagicStoneRarity(getMixTenths(25.4), 243), 'epic')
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
      ['soil', 'star', 'wind'], [40, 30, 30], 'data:image/png;base64,aGVsbG8=', 'soil', mix,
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
    store.setState({ inventory: inventoryWithMaterials })
    const originalRandom = Math.random
    let storeTieRolls = 0
    Math.random = () => {
      storeTieRolls += 1
      return 0.9
    }
    const tieResult = store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 40, 20], firstSnapshot, 'soil', 354)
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

    const comboResult = store.getState().craftItemFromMaterials(['flower', 'leaf', 'ether'], [30, 30, 40], secondSnapshot, 'ether', 349)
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
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [61, 20, 19], firstSnapshot, 'star', 200).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [34, 33, 33], firstSnapshot, 'star', 200).reason, 'invalidSelection')
    store.setState({ inventory: { ...inventory, star: 1, soil: 1, wind: 1 } })
    const before = { ...store.getState().inventory }
    failWrites = true
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 30, 20], firstSnapshot, 'star', 200).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 30, 30], 'invalid', 'star', 200).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 30, 30], firstSnapshot, 'wind', 200).reason, 'invalidSelection')
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 30, 30], firstSnapshot, 'star', 99).reason, 'invalidSelection')
    const craftedItemsBeforeFailure = { ...store.getState().craftedItems }
    const hintsBeforeFailure = { ...store.getState().magicStoneHints }
    assert.equal(store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [40, 40, 20], firstSnapshot, 'star', 200).reason, 'storage')
    assert.deepEqual(store.getState().inventory, before)
    assert.deepEqual(store.getState().craftedItems, craftedItemsBeforeFailure)
    assert.deepEqual(store.getState().magicStoneHints, hintsBeforeFailure)
    failWrites = false
    store.setState({ inventory: { ...store.getState().inventory, star: 2, soil: 2, wind: 2 } })
    const first = store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [45, 35, 20], firstSnapshot, 'star', 225)
    const second = store.getState().craftItemFromMaterials(['star', 'soil', 'wind'], [45, 35, 20], secondSnapshot, 'star', 275)
    assert.ok(first.ok && second.ok)
    assert.notEqual(first.itemId, second.itemId)
    assert.equal(store.getState().craftedItems[first.itemId].liquidSnapshot, firstSnapshot)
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
    assert.doesNotMatch(resultMarkup, /묵직한 바람별흙|혼합률|가방에서 확인/)
    const { default: InventoryScreen } = await reloadVite.ssrLoadModule('/src/components/InventoryScreen.tsx')
    const inventoryMarkup = renderToStaticMarkup(React.createElement(InventoryScreen))
    assert.match(inventoryMarkup, /몽환적인 꽃에테르잎/)
    for (const rarity of ['common', 'rare', 'epic', 'lehendary']) {
      assert.ok(inventoryMarkup.includes(`item_${rarity}_bg.png`))
    }
    const tabs = [...inventoryMarkup.matchAll(/<button[^>]*aria-pressed="(?:true|false)"[^>]*>(.*?)<\/button>/g)]
      .map(([, text]) => text.replace(/<!--.*?-->/g, ''))
    assert.deepEqual(tabs, ['전체(12)', '마법석(4)', '재료(6)', '기타(2)'])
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
    assert.match(stone, /stone_frame\.png/)
    assert.ok(stone.includes(firstSnapshot))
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

test('stir screen shows current mixing and the discovered target hint', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  try {
    const { default: CraftStirScreen } = await vite.ssrLoadModule('/src/components/CraftStirScreen.tsx')
    const markup = renderToStaticMarkup(React.createElement(CraftStirScreen, {
      materialIds: ['star', 'soil', 'wind'],
      ratios: [20, 60, 20],
      modifierId: 'soil',
      onBack: () => {},
      onFinish: () => ({ ok: false, reason: 'insufficientMaterials' }),
    }))
    assert.match(markup, /잘 섞어 저어 주세요/)
    assert.match(markup, /assets\/background\/make2_back\.png/)
    assert.match(markup, /assets\/particle\/pot_top\.png/)
    assert.match(markup, /젓개 불러오는 중/)
    assert.doesNotMatch(markup, /흙 중심|바람 중심/)
    assert.match(markup, /완성하기/)
    assert.match(markup, /<button[^>]*disabled=""[^>]*aria-label="완성하기 \(혼합률 10% 이상 필요\)"/)
    assert.match(markup, /현재 혼합률 0\.0%/)
    assert.match(markup, /목표 혼합률 \?\?\.\?%/)
    assert.doesNotMatch(markup, /흙 60%|별 20%|바람 20%/)
    assert.doesNotMatch(markup, /혼합률 10% 이상부터 완성할 수 있어요/)
    assert.equal((markup.match(/<canvas/g) ?? []).length, 1)
    const tiedMarkup = renderToStaticMarkup(React.createElement(CraftStirScreen, {
      materialIds: ['star', 'soil', 'wind'],
      ratios: [40, 40, 20],
      modifierId: 'star',
      onBack: () => {},
      onFinish: () => ({ ok: false }),
    }))
    assert.match(tiedMarkup, /바람별흙 \(수식어는 완성 후 결정\)/)
  } finally {
    await vite.close()
  }
})
