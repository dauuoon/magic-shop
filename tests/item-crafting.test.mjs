import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

test('connection and stirring bonuses transfer probability from common and still allow every rarity', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getMagicStoneRarityOdds, rollMagicStoneRarity } = await vite.ssrLoadModule('/src/data/magicStoneBalance.ts')
    assert.deepEqual(getMagicStoneRarityOdds(100, 500, 10, 0), { common: 70, rare: 23, epic: 6, legendary: 1 })
    assert.deepEqual(getMagicStoneRarityOdds(100, 500, 10, 1), { common: 66.5, rare: 25, epic: 7, legendary: 1.5 })
    assert.deepEqual(getMagicStoneRarityOdds(500, 500, 10, 2), { common: 55.5, rare: 28, epic: 9, legendary: 7.5 })
    assert.equal(getMagicStoneRarityOdds(510, 500, 10, 0).legendary, 6)
    assert.equal(getMagicStoneRarityOdds(511, 500, 10, 0).epic, 11)
    assert.equal(getMagicStoneRarityOdds(531, 500, 10, 0).rare, 28)
    for (const mix of [100, 440, 470, 500, 510, 511, 530, 531, 560, 561]) {
      for (const score of [0, 1, 2]) {
        assert.equal(Object.values(getMagicStoneRarityOdds(mix, 500, 10, score)).reduce((a, b) => a + b, 0), 100)
      }
    }
    assert.equal(rollMagicStoneRarity(500, 500, 10, 2, () => 0), 'common')
    assert.equal(rollMagicStoneRarity(100, 500, 10, 0, () => .999), 'legendary')
    assert.throws(() => rollMagicStoneRarity(500, 500, 10, 0, () => 1))
  } finally { await vite.close() }
})

const markedBoard = (ids, leaderId, effect = 'glow') => ({
  version: 3, size: 3, leaderId, mark: { effect, position: [0, 0] },
  placements: [
    { materialId: leaderId, anchor: [0, 0], turns: 0 },
    ...ids.filter(id => id !== leaderId).map((materialId, index) => ({ materialId, anchor: [2, index], turns: 0 })),
  ], effects: [], paths: [],
})

test('confirmed CSV names are order-independent and persist through result and bag detail', async () => {
  const saved = new Map()
  const previousStorage = globalThis.localStorage
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const craft = await vite.ssrLoadModule('/src/data/itemCrafting.ts')
    const { CRAFTING_MATERIALS } = await vite.ssrLoadModule('/src/data/items.ts')
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const byName = new Map(CRAFTING_MATERIALS.map(material => [material.name, material.id]))
    const modifiers = {
      flower: '향기로운', leaf: '싱그러운', soil: '단단한', water: '투명한',
      fire: '뜨거운', wind: '시원한', star: '빛나는', moon: '은은한',
      light: '타오르는', magic: '신비로운', ether: '몽환적인', gem: '고귀한',
    }
    const csv = await readFile(new URL('../src/data/gem-names-confirmed.csv', import.meta.url), 'utf8')
    const rows = csv.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/).slice(1)
    assert.equal(rows.length, 220)
    const seen = new Set()
    const names = new Set()
    for (const row of rows) {
      const [, combination, , name] = row.split(',')
      const ids = combination.split(' + ').map(material => byName.get(material))
      assert.equal(ids.length, 3)
      assert.ok(ids.every(Boolean))
      const key = [...ids].sort().join('|')
      assert.ok(!seen.has(key), `duplicate combination: ${combination}`)
      seen.add(key)
      names.add(name)
      for (const first of ids) {
        const [second, third] = ids.filter(id => id !== first)
        for (const ordered of [[first, second, third], [first, third, second]]) {
          const preview = craft.getCraftNamePreview(ordered, [40, 30, 30])
          assert.equal(preview.baseName, name)
          assert.deepEqual(preview.candidateNames, [`${modifiers[first]} ${name}`])
          assert.equal(craft.createCraftedItem(ordered, [40, 30, 30]).name, `${modifiers[first]} ${name}`)
        }
      }
    }
    assert.ok(names.size < rows.length, 'duplicate names in the CSV must remain valid')
    const ids = ['gem', 'ether', 'light']
    assert.equal(craft.createCraftedItem(ids, [30, 40, 30]).name, '몽환적인 여명석')
    const tiedIds = ['star', 'soil', 'wind']
    const tiedRatios = [40, 40, 20]
    assert.equal(craft.createCraftedItem(tiedIds, tiedRatios, () => 0).name, '빛나는 별모래석')
    assert.equal(craft.createCraftedItem(tiedIds, tiedRatios, () => 0.99).name, '단단한 별모래석')
    const preview = craft.createCraftedItem(tiedIds, tiedRatios, () => 0.99)
    store.setState({ inventory: Object.fromEntries(tiedIds.map(id => [id, 1])), level: 10 })
    const result = store.getState().craftItemFromMaterials(tiedIds, tiedRatios, 'data:image/png;base64,aGVsbG8=', preview.modifierMaterialId, 354, markedBoard(tiedIds, preview.modifierMaterialId), 344)
    assert.equal(result.ok, true)
    assert.equal(store.getState().craftedItems[result.itemId].name, preview.name)
    assert.deepEqual(tiedIds.map(id => store.getState().inventory[id]), [0, 0, 0])
    assert.equal(JSON.parse(saved.get('spiria.game-state.v1')).craftedItems[result.itemId].name, preview.name)
    const stored = JSON.parse(saved.get('spiria.game-state.v1'))
    const legacyId = 'crafted_star_soil_wind_soil_99'
    stored.craftedItems[legacyId] = { ...stored.craftedItems[result.itemId], id: legacyId, name: '묵직한 바람별흙' }
    stored.inventory[legacyId] = 1
    saved.set('spiria.game-state.v1', JSON.stringify(stored))

    const reloadVite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    try {
      const { default: reloadedStore } = await reloadVite.ssrLoadModule('/src/lib/store.ts')
      const state = reloadedStore.getInitialState()
      assert.equal(state.craftedItems[result.itemId].name, preview.name)
      assert.equal(state.craftedItems[legacyId].name, '묵직한 바람별흙')
      state.craftResult = {
        spiritId: null, craftedItemId: result.itemId, requestText: '', success: true,
        candidateSpiritIds: [], materialIds: tiedIds, resultMode: 'itemCraft', randomModifier: true,
      }
      const { default: Result } = await reloadVite.ssrLoadModule('/src/components/ItemCraftResultScreen.tsx')
      assert.ok(renderToStaticMarkup(React.createElement(Result)).includes(preview.name))
      state.bagSelectedItemId = result.itemId
      const { default: Bag } = await reloadVite.ssrLoadModule('/src/components/InventoryScreen.tsx')
      const bagMarkup = renderToStaticMarkup(React.createElement(Bag))
      assert.ok(bagMarkup.includes(`${preview.name} 자세히 보기`))
      assert.ok(bagMarkup.includes(`id="bag-detail-name"`))
      assert.ok(bagMarkup.includes(`>${preview.name}</h1>`))
    } finally {
      await reloadVite.close()
    }
  } finally {
    await vite.close()
    if (previousStorage === undefined) delete globalThis.localStorage
    else globalThis.localStorage = previousStorage
  }
})

test('same-named crafted stones retain separate IDs and display quantity outside the name', async () => {
  const saved = new Map()
  const previousStorage = globalThis.localStorage
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const materialIds = ['gem', 'ether', 'light']
    const ratios = [40, 30, 30]
    const snapshot = 'data:image/png;base64,aGVsbG8='
    store.setState({
      craftedItems: {},
      inventory: Object.fromEntries(materialIds.map(id => [id, 2])),
      gameDay: { ...store.getState().gameDay, activities: 0, pending: null },
    })
    const craft = () => store.getState().craftItemFromMaterials(
      materialIds, ratios, snapshot, 'gem', 354, markedBoard(materialIds, 'gem'), 344,
    )
    const first = craft()
    const second = craft()
    assert.equal(first.ok, true)
    assert.equal(second.ok, true)
    assert.notEqual(first.itemId, second.itemId)
    const firstStone = store.getState().craftedItems[first.itemId]
    const secondStone = store.getState().craftedItems[second.itemId]
    assert.equal(firstStone.name, secondStone.name)
    assert.equal(store.getState().inventory[first.itemId], 1)
    assert.equal(store.getState().inventory[second.itemId], 1)
    assert.deepEqual(materialIds.map(id => store.getState().inventory[id]), [0, 0, 0])

    const savedState = JSON.parse(saved.get('spiria.game-state.v1'))
    assert.ok(savedState.craftedItems[first.itemId])
    assert.ok(savedState.craftedItems[second.itemId])
    assert.equal(savedState.inventory[first.itemId], 1)
    assert.equal(savedState.inventory[second.itemId], 1)

    const reloadVite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    try {
      const { default: reloadedStore } = await reloadVite.ssrLoadModule('/src/lib/store.ts')
      const { default: Bag } = await reloadVite.ssrLoadModule('/src/components/InventoryScreen.tsx')
      for (const id of [first.itemId, second.itemId]) {
        assert.equal(reloadedStore.getState().craftedItems[id].name, firstStone.name)
        assert.equal(reloadedStore.getState().inventory[id], 1)
        reloadedStore.getInitialState().bagSelectedItemId = id
        const markup = renderToStaticMarkup(React.createElement(Bag))
        assert.match(markup, new RegExp(`id="bag-detail-name"[^>]*>${firstStone.name}</h1>`))
        assert.doesNotMatch(markup, new RegExp(`id="bag-detail-name"[^>]*>${firstStone.name} \\(1\\)</h1>`))
      }
    } finally {
      await reloadVite.close()
    }
  } finally {
    await vite.close()
    if (previousStorage === undefined) delete globalThis.localStorage
    else globalThis.localStorage = previousStorage
  }
})

test('bag crystal rendering keeps the full sparkle field for details and reduces it for the bag', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: FacetedCrystalStone } = await vite.ssrLoadModule('/src/components/FacetedCrystalStone.tsx')
    const { default: CraftedItemIcon } = await vite.ssrLoadModule('/src/components/CraftedItemIcon.tsx')
    const props = { seed: 4294967300, materialIds: ['gem', 'ether', 'light'], modifierMaterialId: 'gem',
      craftRatios: [40, 30, 30], id: 'performance-test', animated: false }
    const full = renderToStaticMarkup(React.createElement(FacetedCrystalStone, props))
    const bag = renderToStaticMarkup(React.createElement(FacetedCrystalStone, { ...props, simplifySparkles: true }))
    assert.equal((full.match(/class="faceted-sparkles faceted-sparkles-/g) ?? []).length, 9)
    assert.equal((bag.match(/class="faceted-sparkles faceted-sparkles-/g) ?? []).length, 3)
    assert.equal((full.match(/class="faceted-speck"/g) ?? []).length, 117)
    assert.equal((bag.match(/class="faceted-speck"/g) ?? []).length, 39)
    const plainStone = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: props.materialIds, modifierMaterialId: props.modifierMaterialId, crystalSeed: props.seed, simplifyFacets: true,
    }))
    assert.match(plainStone, /class="stone-basic-sheen"/)
    const movingStone = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: props.materialIds, modifierMaterialId: props.modifierMaterialId, crystalSeed: props.seed, animateGlow: true,
    }))
    assert.match(movingStone, /class="stone-basic-sheen is-rocking"/)
  } finally { await vite.close() }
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

test('awakening starts immediately and shows the completed stone details after reveal', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: CrystalAwakening } = await vite.ssrLoadModule('/src/components/CrystalAwakening.tsx')
    const props = {
      materialIds: ['flower', 'wind', 'star'], ratios: [40, 30, 30], modifierMaterialId: 'flower',
      liquidSnapshot: 'data:image/png;base64,aGVsbG8=', crystalSeed: 4294967310,
      frame: 'classic', name: '향기로운 꽃바람별', rarity: 'rare', mixTenths: 423, targetTenths: 450, onContinue() {},
    }
    const sealed = renderToStaticMarkup(React.createElement(CrystalAwakening, { ...props, initiallyRevealed: false }))
    assert.match(sealed, /is-shaking/)
    assert.match(sealed, /crystal-awakening-rarity-hint/)
    assert.match(sealed, /연출 건너뛰기/)
    assert.doesNotMatch(sealed, /마법석 깨우기|crafted-item-icon|data:image\/png|향기로운 꽃바람별|레어/)
    const revealed = renderToStaticMarkup(React.createElement(CrystalAwakening, { ...props, initiallyRevealed: true }))
    assert.match(revealed, /crafted-item-icon/)
    assert.match(revealed, /마법석 완성하기/)
    assert.match(revealed, /향기로운 꽃바람별/)
    assert.match(revealed, /<h2[^>]*style="color:#5FBFFF"[^>]*>향기로운 꽃바람별<\/h2>/)
    assert.match(revealed, /<span style="color:#5FBFFF">레어<\/span> · 꽃 · 바람 · 별/)
    assert.match(revealed, /혼합률 42\.3% · 목표 45\.0%/)
    assert.match(revealed, /--awakening-color:#5FBFFF/)
    assert.doesNotMatch(revealed, /깨어났어요|세상에 하나뿐/)
    assert.doesNotMatch(revealed, /crystal-awakening-burst/)
    const editing = renderToStaticMarkup(React.createElement(CrystalAwakening, {
      ...props, initiallyRevealed: true, customization: React.createElement('div', null, '가루 바르기'),
    }))
    assert.match(editing, /crystal-awakening-content is-editing/)
    assert.match(editing, /가루 바르기/)
    assert.match(editing, /\[레어\] 향기로운 꽃바람별/)
    assert.doesNotMatch(editing, /crystal-awakening-stage|마법석 완성하기| · 꽃 · 바람 · 별|혼합률|목표|aria-label="코인"|aria-label="마나"/)
  } finally { await vite.close() }
})

test('powder and light customization show concise guidance and remaining powder', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Painter } = await vite.ssrLoadModule('/src/components/StonePowderPainter.tsx')
    const { default: Picker } = await vite.ssrLoadModule('/src/components/OrnamentPositionPicker.tsx')
    const props = { materialIds: ['flower', 'wind', 'star'], modifierMaterialId: 'flower',
      liquidSnapshot: 'data:image/png;base64,aGVsbG8=', frame: 'classic', crystalSeed: 4294967300,
      onDraggingChange() {} }
    const powder = renderToStaticMarkup(React.createElement(Painter, { ...props, capacity: 30, paint: null, onChange: () => true }))
    assert.match(powder, /가루를 고른 뒤 점선 안쪽에 드래그하여 가루를 발라 주세요\./)
    assert.match(powder, /남은 가루 30%/)
    assert.doesNotMatch(powder, /획득 30%/)
    assert.ok(powder.indexOf('stone-powder-amount') < powder.indexOf('stone-powder-choices'))
    const light = renderToStaticMarkup(React.createElement(Picker, {
      ...props, runeBoard: { effects: [], ornament: 'vine' }, position: 'left', onChange() {},
    }))
    assert.doesNotMatch(light, /빛 효과의 위치를 선택해 주세요/)
    assert.match(light, /왼쪽 선택/)
  } finally { await vite.close() }
})

test('awakening sounds pause and resume BGM around one ordered reveal', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  const previousWindow = globalThis.window
  const previousAudio = globalThis.Audio
  const events = []
  const timers = new Map()
  let nextTimer = 0
  const sounds = []
  globalThis.window = {
    dispatchEvent: event => events.push(event.type),
    setTimeout: fn => { timers.set(++nextTimer, fn); return nextTimer },
    clearTimeout: id => timers.delete(id),
  }
  globalThis.Audio = class extends EventTarget {
    constructor(src) { super(); this.src = src; this.plays = []; this.pauses = 0; sounds.push(this) }
    play() { this.plays.push(this.src); return Promise.resolve() }
    pause() { this.pauses++ }
    removeAttribute() {}
    load() {}
  }
  try {
    const { startAwakeningSound } = await vite.ssrLoadModule('/src/lib/awakeningSound.ts')
    const playback = startAwakeningSound()
    assert.deepEqual(events, ['spiria:pause-bgm-temp'])
    assert.match(sounds[0].src, /twinkle2\.mp3$/)
    timers.get(1)()
    assert.equal(sounds[0].plays.length, 1)
    playback.reveal()
    playback.reveal()
    await Promise.resolve()
    assert.equal(sounds[0].plays.length, 2)
    assert.match(sounds[0].plays[0], /twinkle2\.mp3$/)
    assert.match(sounds[0].plays[1], /gem_com\.mp3$/)
    assert.ok(sounds[0].pauses > 0)
    assert.deepEqual(events, ['spiria:pause-bgm-temp'])
    sounds[0].dispatchEvent(new Event('ended'))
    assert.deepEqual(events, ['spiria:pause-bgm-temp'])
    playback.finishAnimation()
    assert.deepEqual(events, ['spiria:pause-bgm-temp', 'spiria:resume-bgm-temp'])
    playback.dispose()
    assert.equal(events.length, 2)

    const skipped = startAwakeningSound()
    skipped.reveal()
    assert.equal(sounds[1].plays.length, 1)
    assert.match(sounds[1].plays[0], /gem_com\.mp3$/)
    skipped.dispose()
    assert.equal(events.at(-1), 'spiria:resume-bgm-temp')

    const cancelled = startAwakeningSound(true)
    assert.match(sounds[2].plays[0], /twinkle2\.mp3$/)
    cancelled.dispose()
    assert.equal(events.at(-1), 'spiria:resume-bgm-temp')

    const failed = startAwakeningSound()
    sounds[3].play = () => Promise.reject(new Error('Playback blocked'))
    failed.reveal()
    await Promise.resolve()
    assert.equal(events.at(-1), 'spiria:pause-bgm-temp')
    failed.finishAnimation()
    assert.equal(events.at(-1), 'spiria:resume-bgm-temp')
    failed.dispose()
  } finally {
    globalThis.window = previousWindow
    globalThis.Audio = previousAudio
    await vite.close()
  }
})

test('awakening snapshot survives reload and is committed once with the same crystal and decorations', async () => {
  const saved = new Map()
  let failWrites = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (failWrites) throw new Error('storage full'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  let vite
  try {
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    const { parseCraftDraft } = await vite.ssrLoadModule('/src/lib/craftDraft.ts')
    const { evaluateCraftBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    let { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const ids = ['flower', 'wind', 'star']
    const puzzle = { ...craftPuzzle({ ornament: { kind: 'butterfly', position: [0, 0] }, powder: { position: [3, 0], amount: 10 } }), marks: [] }
    delete puzzle.frameMark
    const placements = craftPlacements()
    const draft = { materialIds: ids, ratios: [40, 30, 30], modifierId: ids[0], leaderShape: 'corner', targetTenths: 343, crystalSeed: 4294967310, puzzle, placements }
    const crystalReveal = { liquidSnapshot: 'data:image/png;base64,aGVsbG8=', mixTenths: 335 }
    const paint = { type: 'gold', points: [[300, 400], [350, 420]] }
    assert.equal(parseCraftDraft({ ...draft, crystalReveal: { ...crystalReveal, mixTenths: 1001 } }), null)
    assert.equal(parseCraftDraft({ ...draft, placements: placements.slice(0, 2), crystalReveal }), null)
    assert.equal(parseCraftDraft({ ...draft, crystalSeed: undefined, crystalReveal }), null)
    store.setState({ inventory: { flower: 1, wind: 1, star: 1 } })
    assert.equal(store.getState().saveCraftDraft(draft).ok, true)
    failWrites = true
    assert.equal(store.getState().saveCraftDraft({ ...draft, crystalReveal }).reason, 'storage')
    assert.equal(store.getState().craftDraft.crystalReveal, undefined)
    failWrites = false
    assert.equal(store.getState().saveCraftDraft({ ...draft, crystalReveal, glowPaint: paint }).ok, true)
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [1, 1, 1])
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.deepEqual(store.getState().craftDraft.crystalReveal, crystalReveal)
    const board = evaluateCraftBoard(placements, ids[0], 'corner', puzzle, ids[1])
    const craft = (snapshot, mix) => store.getState().craftItemFromMaterials(ids, draft.ratios, snapshot, ids[0], mix, board, draft.targetTenths, 'classic', 'top', paint)
    assert.equal(craft(crystalReveal.liquidSnapshot, 336).reason, 'invalidSelection')
    failWrites = true
    assert.equal(craft(crystalReveal.liquidSnapshot, crystalReveal.mixTenths).reason, 'storage')
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [1, 1, 1])
    assert.deepEqual(store.getState().craftDraft.crystalReveal, crystalReveal)
    failWrites = false
    const result = craft(crystalReveal.liquidSnapshot, crystalReveal.mixTenths)
    assert.equal(result.ok, true)
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [0, 0, 0])
    assert.equal(store.getState().craftDraft, null)
    const item = store.getState().craftedItems[result.itemId]
    assert.equal(item.crystalSeed, draft.crystalSeed)
    assert.equal(item.liquidSnapshot, crystalReveal.liquidSnapshot)
    assert.equal(item.mixTenths, crystalReveal.mixTenths)
    assert.deepEqual(item.glowPoints, paint.points)
    assert.equal(item.runeBoard.ornament, 'butterfly')
    assert.equal(craft(crystalReveal.liquidSnapshot, crystalReveal.mixTenths).reason, 'invalidSelection')
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.equal(store.getState().craftedItems[result.itemId].crystalSeed, draft.crystalSeed)
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [0, 0, 0])
  } finally {
    if (vite) await vite.close()
    delete globalThis.localStorage
  }
})

test('new disconnected craft preserves its single rarity draw across retries and reloads', async () => {
  const saved = new Map()
  let failWrites = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (failWrites) throw new Error('storage full'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  let vite
  try {
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    const { evaluateCraftBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    let { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const ids = ['flower', 'wind', 'star']
    const placements = [
      { materialId: 'flower', anchor: [0, 0], turns: 0 },
      { materialId: 'wind', anchor: [0, 3], turns: 0 },
      { materialId: 'star', anchor: [3, 2], turns: 0 },
    ]
    const puzzle = { size: 4, openCells: [[0, 0], [1, 0], [2, 0], [0, 3], [1, 3], [3, 2]], marks: [], ornament: null, connections: { light: null, powder: null } }
    const draft = { materialIds: ids, ratios: [40, 30, 30], modifierId: ids[0], leaderShape: 'line', targetTenths: 343, crystalSeed: 12345, puzzle, placements }
    const crystalReveal = { liquidSnapshot: 'data:image/png;base64,aGVsbG8=', mixTenths: 335, rarity: 'rare' }
    store.setState({ inventory: { flower: 1, wind: 1, star: 1 } })
    assert.equal(store.getState().saveCraftDraft(draft).ok, true)
    failWrites = true
    assert.equal(store.getState().saveCraftDraft({ ...draft, crystalReveal }).reason, 'storage')
    failWrites = false
    assert.equal(store.getState().saveCraftDraft({ ...draft, crystalReveal }).ok, true)
    assert.equal(store.getState().saveCraftDraft({ ...draft, crystalReveal: { ...crystalReveal, rarity: 'legendary' } }).reason, 'invalidSelection')
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.deepEqual(store.getState().craftDraft.crystalReveal, crystalReveal)
    const board = evaluateCraftBoard(placements, ids[0], 'line', puzzle, ids[1])
    const result = store.getState().craftItemFromMaterials(ids, draft.ratios, crystalReveal.liquidSnapshot, ids[0], crystalReveal.mixTenths, board, draft.targetTenths, 'classic')
    assert.equal(result.ok, true)
    assert.equal(store.getState().craftedItems[result.itemId].rarity, 'rare')
    assert.equal(store.getState().craftedItems[result.itemId].connectionScore, 0)
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [0, 0, 0])
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.equal(store.getState().craftedItems[result.itemId].rarity, 'rare')
  } finally {
    if (vite) await vite.close()
    delete globalThis.localStorage
  }
})

test('new connection rewards and rarity are retained on the finished stone', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  let vite
  try {
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    const { evaluateCraftBoard, updateRuneConnections } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    let { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const ids = ['flower', 'wind', 'star']
    const placements = [
      { materialId: 'flower', anchor: [0, 0], turns: 0 },
      { materialId: 'wind', anchor: [0, 1], turns: 0 },
      { materialId: 'star', anchor: [2, 1], turns: 0 },
    ]
    const connections = updateRuneConnections({ light: null, powder: null }, [], placements, 'flower', 'line', 'wind', () => 0)
    const puzzle = { size: 4, openCells: Array.from({ length: 16 }, (_, i) => [i % 4, Math.floor(i / 4)]), marks: [], ornament: null, connections }
    const crystalReveal = { liquidSnapshot: 'data:image/png;base64,aGVsbG8=', mixTenths: 335, rarity: 'epic' }
    const glowPaint = { type: 'gold', points: [[300, 400], [350, 420]] }
    const draft = { materialIds: ids, ratios: [40, 30, 30], modifierId: ids[0], leaderShape: 'line', targetTenths: 343, crystalSeed: 12345, puzzle, placements, crystalReveal, glowPaint }
    store.setState({ inventory: { flower: 1, wind: 1, star: 1 } })
    assert.equal(store.getState().saveCraftDraft(draft).ok, true)
    const board = evaluateCraftBoard(placements, ids[0], 'line', puzzle, ids[1])
    const result = store.getState().craftItemFromMaterials(ids, draft.ratios, crystalReveal.liquidSnapshot, ids[0], crystalReveal.mixTenths, board, draft.targetTenths, 'classic', 'top', glowPaint)
    assert.equal(result.ok, true)
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    const stone = store.getState().craftedItems[result.itemId]
    assert.equal(stone.rarity, 'epic')
    assert.equal(stone.connectionScore, 2)
    assert.deepEqual(stone.runeBoard.connections, connections)
    assert.deepEqual(stone.glowPoints, glowPaint.points)
  } finally {
    if (vite) await vite.close()
    delete globalThis.localStorage
  }
})

test('crystal cuts are stable, varied and use the selected materials', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getCrystalShape, isInsideCrystal } = await vite.ssrLoadModule('/src/data/crystal.ts')
    const { default: CrystalStone } = await vite.ssrLoadModule('/src/components/CrystalStone.tsx')
    const { default: CraftedItemIcon } = await vite.ssrLoadModule('/src/components/CraftedItemIcon.tsx')
    assert.deepEqual(getCrystalShape(123), getCrystalShape(123))
    assert.notDeepEqual(getCrystalShape(123), getCrystalShape(124))
    assert.equal(isInsideCrystal(.5, .5, 123), true)
    assert.equal(isInsideCrystal(0, 0, 123), false)
    const markup = renderToStaticMarkup(React.createElement(CrystalStone, {
      seed: 123, materialIds: ['flower', 'wind', 'star'], id: 'test', animated: false,
    }))
    assert.match(markup, /#d66f9c/)
    assert.match(markup, /#6699df/)
    assert.match(markup, /#e3b24e/)
    assert.match(markup, /<polygon/)
    const legacy = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: ['flower', 'wind', 'star'], modifierMaterialId: 'flower', frame: 'classic',
    }))
    assert.match(legacy, /stone_frame_pearl_white\.png/)
    assert.doesNotMatch(legacy, /class="crystal-stone/)
  } finally { await vite.close() }
})

test('faceted crystals retain six distinct silhouettes and varied face lighting without decoration', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { FACETED_CRYSTAL_SEED_OFFSET: offset, createCrystalSeed, getCrystalShape, getFacetedCrystalLighting, isCrystalSeed, isInsideCrystal } = await vite.ssrLoadModule('/src/data/crystal.ts')
    const { default: CraftedItemIcon } = await vite.ssrLoadModule('/src/components/CraftedItemIcon.tsx')
    const seeds = [0, 7, 14, 21, 28, 35].map(value => offset + value)
    const shapes = seeds.map(seed => getCrystalShape(seed))
    assert.equal(new Set(shapes.map(shape => JSON.stringify(shape.outline))).size, 6)
    const aspects = shapes.map(({ outline }) => {
      const xs = outline.map(([x]) => x)
      const ys = outline.map(([, y]) => y)
      return (Math.max(...xs) - Math.min(...xs)) / (Math.max(...ys) - Math.min(...ys))
    })
    assert.ok(Math.max(...aspects) > 1.2)
    assert.ok(Math.min(...aspects) < .6)
    assert.equal(new Set(seeds.map(seed => getFacetedCrystalLighting(seed).brightFace)).size, 6)
    assert.equal(new Set(seeds.map(seed => getFacetedCrystalLighting(seed).darkFace)).size > 1, true)
    for (const seed of seeds) {
      assert.equal(isCrystalSeed(seed), true)
      const { center } = getCrystalShape(seed)
      assert.equal(isInsideCrystal(center[0] / 100, center[1] / 100, seed), true)
      const markup = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
        materialIds: ['star', 'magic', 'water'], modifierMaterialId: 'star', crystalSeed: seed,
      }))
      assert.match(markup, /crystal-stone crystal-faceted/)
      const faceFills = [...markup.matchAll(/fill="url\(#([^"]+-facet-(?:inner|outer)-\d+)\)"/g)].map(match => match[1])
      assert.ok(new Set(faceFills).size > 1)
      assert.doesNotMatch(markup, /stone-light-aura|crystal-sparkle|stone-glitter/)
    }
    assert.equal(isCrystalSeed(createCrystalSeed()), true)
    assert.equal(isCrystalSeed(offset * 2), false)
    const legacy = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: ['star', 'magic', 'water'], modifierMaterialId: 'star', crystalSeed: 123,
    }))
    assert.doesNotMatch(legacy, /crystal-faceted/)
    assert.match(legacy, /crystal-sparkle/)
  } finally { await vite.close() }
})

test('faceted crystals distinguish matching material colors from two or three different colors', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: FacetedCrystalStone } = await vite.ssrLoadModule('/src/components/FacetedCrystalStone.tsx')
    const render = materialIds => renderToStaticMarkup(React.createElement(FacetedCrystalStone, {
      seed: 4294967303, materialIds, id: 'test', animated: false,
    }))
    const single = render(['moon', 'magic', 'gem'])
    assert.match(single, /data-color-mode="single"/)
    assert.doesNotMatch(single, /id="test-facet-bands"/)
    for (const materials of [['flower', 'ether', 'water'], ['flower', 'water', 'ether'], ['star', 'magic', 'water']]) {
      const markup = render(materials)
      assert.match(markup, /data-color-mode="multi"/)
      const band = markup.match(/<linearGradient id="test-facet-bands".*?<\/linearGradient>/)?.[0]
      assert.ok(band)
      const colors = [...band.matchAll(/stop-color="([^"]+)"/g)].map(match => match[1])
      assert.equal(new Set(colors).size, new Set(materials.map(id => ({ flower: 'pink', ether: 'pink' })[id] ?? id)).size)
    }
  } finally { await vite.close() }
})

test('faceted crystals keep translucent rear faces and a contained glass highlight', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: FacetedCrystalStone } = await vite.ssrLoadModule('/src/components/FacetedCrystalStone.tsx')
    const render = (seed, materialIds) => renderToStaticMarkup(React.createElement(FacetedCrystalStone, {
      seed, materialIds, modifierMaterialId: materialIds[0], craftRatios: [40, 35, 25], id: 'test', animated: true,
    }))
    const rearFaces = []
    for (const materials of [['moon', 'magic', 'gem'], ['star', 'magic', 'water']]) {
      for (const seed of [4294967296, 4294967303, 4294967310, 4294967317, 4294967324, 4294967331]) {
        const markup = render(seed, materials)
        const rear = markup.match(/<g class="faceted-back-faces">([\s\S]*?)<\/g>/)?.[1]
        assert.ok(rear)
        assert.equal((rear.match(/<polygon/g) ?? []).length, 12)
        assert.ok([...rear.matchAll(/fill-opacity="([^"]+)"/g)].every(([, opacity]) => Number(opacity) > 0 && Number(opacity) < .2))
        assert.ok(markup.indexOf('clip-path="url(#test-faceted-clip)"') < markup.indexOf('class="faceted-back-faces"'))
        assert.ok(markup.indexOf('class="faceted-back-faces"') < markup.indexOf('fill="url(#test-facet-outer-0)"'))
        assert.match(markup, /class="faceted-glass-light"[^>]+fill="url\(#test-facet-glass-light\)"/)
        rearFaces.push(rear)
      }
    }
    assert.ok(new Set(rearFaces).size >= 6)
  } finally { await vite.close() }
})

test('crystal colors follow recipe priority and keep established tie ordering', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: FacetedCrystalStone } = await vite.ssrLoadModule('/src/components/FacetedCrystalStone.tsx')
    const { getCrystalShape } = await vite.ssrLoadModule('/src/data/crystal.ts')
    const band = (materialIds, craftRatios, modifierMaterialId) => {
      const markup = renderToStaticMarkup(React.createElement(FacetedCrystalStone, {
        seed: 4294967303, materialIds, craftRatios, modifierMaterialId, id: 'test', animated: false,
      }))
      const gradient = markup.match(/<linearGradient id="test-facet-bands".*?<\/linearGradient>/)?.[0]
      assert.ok(gradient)
      return [...gradient.matchAll(/<stop offset="([^"]+)" stop-color="([^"]+)"/g)]
        .map(([, offset, color]) => ({ offset: Number.parseFloat(offset), color }))
    }
    const ordered = band(['flower', 'wind', 'star'], [45, 35, 20], 'flower')
    const permuted = band(['star', 'flower', 'wind'], [20, 45, 35], 'flower')
    assert.deepEqual(ordered, permuted)
    const dominant = band(['flower', 'wind', 'star'], [60, 20, 20], 'flower')
    assert.ok(dominant[3].offset - dominant[2].offset > ordered[3].offset - ordered[2].offset)
    const tiedLeader = band(['flower', 'wind', 'star'], [40, 40, 20], 'wind')
    const windLeader = band(['flower', 'wind', 'star'], [20, 60, 20], 'wind')
    assert.equal(tiedLeader[2].color, windLeader[2].color)
    assert.notEqual(tiedLeader[2].color, dominant[2].color)
    const reorderedTie = band(['wind', 'flower', 'star'], [40, 40, 20], 'wind')
    assert.deepEqual(tiedLeader, reorderedTie)
    const secondaryTie = band(['flower', 'star', 'wind'], [60, 20, 20], 'flower')
    assert.notEqual(dominant[1].color, secondaryTie[1].color)
    const shadowAtEdge = [0, 7, 14, 21, 28, 35].map(value => {
      const seed = 4294967296 + value
      const markup = renderToStaticMarkup(React.createElement(FacetedCrystalStone, {
        seed, materialIds: ['flower', 'wind', 'star'], craftRatios: [45, 35, 20],
        modifierMaterialId: 'flower', id: 'test', animated: false,
      }))
      const start = markup.match(/class="faceted-shadow-refraction" d="M([^ ]+) ([^ ]+)/)
      assert.ok(start)
      return getCrystalShape(seed).outline.some(([x, y]) => Math.abs(x - Number(start[1])) < .001 && Math.abs(y - Number(start[2])) < .001)
    })
    assert.ok(shadowAtEdge.includes(true) && shadowAtEdge.includes(false))
  } finally { await vite.close() }
})

test('faceted crystals keep fixed internal sparkles while enabling refraction animation only when requested', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: FacetedCrystalStone } = await vite.ssrLoadModule('/src/components/FacetedCrystalStone.tsx')
    const { default: CraftedItemIcon } = await vite.ssrLoadModule('/src/components/CraftedItemIcon.tsx')
    const { getCrystalShape, isInsideCrystal } = await vite.ssrLoadModule('/src/data/crystal.ts')
    const render = (seed, animated, materialIds = ['star', 'magic', 'water']) =>
      renderToStaticMarkup(React.createElement(FacetedCrystalStone, { seed, materialIds, id: 'test', animated }))
    const sparkles = markup => [...markup.matchAll(/<g class="faceted-sparkles faceted-sparkles-\d"[^>]*>.*?<\/g>/g)].map(match => match[0])
    const still = render(4294967303, false)
    const animated = render(4294967303, true)
    assert.deepEqual(sparkles(still), sparkles(animated))
    assert.notDeepEqual(sparkles(still), sparkles(render(4294967304, false)))
    assert.equal(sparkles(still).length, 9)
    assert.ok((sparkles(still).join('').match(/<circle /g) ?? []).length > 42)
    assert.ok((sparkles(still).join('').match(/<path /g) ?? []).length >= 6)
    const sparkleMarkup = sparkles(still).join('')
    const speeds = [...sparkleMarkup.matchAll(/animation-duration:([\d.]+)s/g)].map(([, duration]) => duration)
    const lows = [...sparkleMarkup.matchAll(/--sparkle-low:([\d.]+)/g)].map(([, value]) => value)
    const highs = [...sparkleMarkup.matchAll(/--sparkle-high:([\d.]+)/g)].map(([, value]) => value)
    assert.equal(speeds.length, 117)
    assert.equal(new Set(speeds).size, speeds.length)
    assert.ok(new Set(lows).size > 20 && new Set(highs).size > 20)
    const faces = [...still.matchAll(/class="faceted-face-reflection"[^>]+style="--facet-start:([^;]+);--facet-end:([^"]+)"/g)]
      .map(([, start, end]) => [Number(start), Number(end)])
    assert.equal(faces.length, 8)
    assert.match(still, /class="faceted-face-reflections"[^>]+filter="url\(#test-facet-soft-refraction\)"/)
    assert.ok(faces.some(([start, end]) => start < end) && faces.some(([start, end]) => start > end))
    for (const value of [0, 7, 14, 21, 28, 35]) {
      const seed = 4294967296 + value
      const dots = [...sparkles(render(seed, false)).join('').matchAll(/<circle cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/g)]
        .map(([, x, y, radius]) => [Number(x), Number(y), Number(radius)])
      assert.ok(Math.max(...dots.map(dot => dot[2])) < .45)
      assert.ok(Math.min(...dots.map(dot => dot[2])) < .16 && Math.max(...dots.map(dot => dot[2])) > .3)
      const outline = getCrystalShape(seed).outline
      const midX = (Math.min(...outline.map(point => point[0])) + Math.max(...outline.map(point => point[0]))) / 2
      const midY = (Math.min(...outline.map(point => point[1])) + Math.max(...outline.map(point => point[1]))) / 2
      const visible = dots.filter(([x, y]) => isInsideCrystal(x / 100, y / 100, seed))
      const quadrants = [0, 0, 0, 0]
      for (const [x, y] of visible) quadrants[(x >= midX ? 1 : 0) + (y >= midY ? 2 : 0)]++
      assert.ok(quadrants.every(count => count > 0), `seed ${value}: ${quadrants}`)
    }
    const shadowPath = markup => markup.match(/class="faceted-shadow-refraction" d="([^"]+)"/)?.[1]
    assert.match(shadowPath(still), /Q/)
    assert.equal(shadowPath(still), shadowPath(animated))
    assert.notEqual(shadowPath(still), shadowPath(render(4294967304, false)))
    const stop = (markup, layer) => markup.match(new RegExp(`id="test-facet-${layer}"[^>]*><stop[^>]*stop-color="(#\\w{6})"`))?.[1]
    const lightness = color => {
      assert.ok(color)
      const channels = [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16) / 255)
        .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
      const luminance = .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2]
      return (luminance > .008856 ? 116 * Math.cbrt(luminance) - 16 : 903.3 * luminance) / 100
    }
    for (const seed of [0, 7, 14, 21, 28, 35]) {
      const markup = render(4294967296 + seed, false)
      assert.ok(lightness(stop(markup, 'shadow')) > .04)
      assert.ok(lightness(stop(markup, 'shadow')) < .2)
      assert.ok(lightness(stop(markup, 'light')) > .75)
    }
    const blur = layer => Number(still.match(new RegExp(`id="test-facet-${layer}"[^>]*><feGaussianBlur stdDeviation="([^"]+)"`))?.[1])
    assert.ok(blur('soft-shadow') > blur('soft-refraction'))
    assert.match(still, /class="faceted-gloss"[^>]*filter="url\(#test-facet-soft-refraction\)"/)
    assert.match(still, /clip-path="url\(#test-faceted-clip\)"/)
    assert.doesNotMatch(still, /stroke="#fff4e6"/)
    assert.match(animated, /crystal-faceted is-animated/)
    assert.doesNotMatch(still, /crystal-faceted is-animated/)
    assert.notEqual(still, render(4294967303, false, ['flower', 'leaf', 'fire']))
    const icon = animateGlow => renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      crystalSeed: 4294967303, materialIds: ['star', 'magic', 'water'], modifierMaterialId: 'star', animateGlow,
    }))
    assert.match(icon(true), /crystal-faceted is-animated/)
    assert.doesNotMatch(icon(false), /crystal-faceted is-animated/)
    const withPowder = extra => renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      crystalSeed: 4294967303, materialIds: ['star', 'magic', 'water'], modifierMaterialId: 'star',
      glowType: 'silver', glowPoints: [[500, 500]], animateGlow: true, ...extra,
    }))
    const moving = withPowder({})
    assert.match(moving, /crystal-faceted is-animated is-rocking/)
    assert.match(moving, /stone-glitter is-animated is-rocking/)
    for (const extra of [{ showPaintGuide: true }, { disableCrystalRock: true }]) {
      const editing = withPowder(extra)
      assert.match(editing, /crystal-faceted is-animated/)
      assert.doesNotMatch(editing, /is-rocking/)
    }
  } finally { await vite.close() }
})

test('crystal stardust is stable for its seed and stays inside the material-colored stone', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: CrystalStone } = await vite.ssrLoadModule('/src/components/CrystalStone.tsx')
    const render = (seed, animated = false) => renderToStaticMarkup(React.createElement(CrystalStone, {
      seed, materialIds: ['flower', 'wind', 'star'], id: 'test', animated,
    }))
    const dust = markup => [...markup.matchAll(/<g class="crystal-dust crystal-dust-\d">.*?<\/g>/g)].map(match => match[0])
    assert.deepEqual(dust(render(123)), dust(render(123, true)))
    assert.notDeepEqual(dust(render(123)), dust(render(124)))
    assert.equal(dust(render(123)).length, 3)
    assert.match(render(123), /clip-path="url\(#test-crystal\)"/)
    assert.match(render(123), /class="crystal-colored-rim"[^>]+stroke="url\(#test-crystal-colored-rim\)"/)
    assert.match(render(123, true), /crystal-stone is-animated/)
    assert.doesNotMatch(render(123), /crystal-stone is-animated/)
  } finally { await vite.close() }
})

test('new crystal crafting keeps ornaments and powder without frame or engraving requirements', async () => {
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
    const { FACETED_CRYSTAL_SEED_OFFSET } = await vite.ssrLoadModule('/src/data/crystal.ts')
    const { default: RuneBoardScreen } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    const { default: CraftedItemIcon } = await vite.ssrLoadModule('/src/components/CraftedItemIcon.tsx')
    const { TradeStoneIcon } = await vite.ssrLoadModule('/src/components/TradeStoneBag.tsx')
    const { getPersonPreferences, parseAppraiserRelationships } = await vite.ssrLoadModule('/src/data/appraiserRelationships.ts')
    const { buyerFeatureMatches } = await vite.ssrLoadModule('/src/data/trade.ts')
    const { parseRowenState } = await vite.ssrLoadModule('/src/data/rowen.ts')
    let { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const ids = ['flower', 'wind', 'star']
    for (let i = 0; i < 100; i++) {
      const generated = createRunePuzzle(i % 2 ? 'line' : 'corner')
      assert.deepEqual(generated.marks, [])
      assert.equal(generated.frameMark, undefined)
      assert.deepEqual(parseRunePuzzle(generated, i % 2 ? 'line' : 'corner'), generated)
    }
    const oldPuzzle = craftPuzzle({ ornament: { kind: 'butterfly', position: [0, 2] }, powder: { position: [3, 0], amount: 10 } })
    const placements = craftPlacements({ ornament: true })
    const draft = { materialIds: ids, ratios: [40, 30, 30], modifierId: ids[0], leaderShape: 'corner', targetTenths: 343, crystalSeed: FACETED_CRYSTAL_SEED_OFFSET + 14, puzzle: oldPuzzle, placements }
    store.setState({ inventory: { flower: 1, wind: 1, star: 1 } })
    assert.equal(store.getState().saveCraftDraft(draft).ok, true)
    const migrated = store.getState().craftDraft
    assert.deepEqual(migrated.placements, placements)
    assert.deepEqual(migrated.puzzle.marks, [])
    assert.equal(migrated.puzzle.frameMark, undefined)
    const board = evaluateCraftBoard(placements, ids[0], 'corner', migrated.puzzle, ids[1])
    assert.equal(board.version, 8)
    assert.deepEqual(board.effects, [])
    assert.equal(board.ornament, 'butterfly')
    assert.equal(board.powderAmount, 10)
    assert.deepEqual(parseCraftRuneBoard(board, ids, ids[0]), board)
    const screen = renderToStaticMarkup(React.createElement(RuneBoardScreen, {
      materialIds: ids, ratios: draft.ratios, modifierId: ids[0], secondaryId: ids[1],
      leaderShape: 'corner', ...migrated.puzzle, initialBoard: board, onBack() {}, onContinue() {},
    }))
    assert.doesNotMatch(screen, /data-rune-mark|data-rune-frame|각인/)
    assert.match(screen, /data-rune-ornament="butterfly"/)
    assert.match(screen, /data-rune-powder="10"/)
    const result = store.getState().craftItemFromMaterials(ids, draft.ratios, 'data:image/png;base64,aGVsbG8=', ids[0], 343, board, 343, 'classic')
    assert.equal(result.ok, true)
    const item = store.getState().craftedItems[result.itemId]
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [0, 0, 0])
    assert.equal(item.crystalSeed, draft.crystalSeed)
    assert.deepEqual(item.craftRatios, draft.ratios)
    assert.deepEqual(JSON.parse(saved.get('spiria.game-state.v1')).craftedItems[result.itemId].craftRatios, draft.ratios)
    const bandStops = markup => markup.match(/<linearGradient id="[^"]+-facet-bands".*?<\/linearGradient>/)?.[0]
      ?.replace(/id="[^"]+"/, '')
    const itemIcon = renderToStaticMarkup(React.createElement(TradeStoneIcon, { item, className: '' }))
    const previewIcon = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: ids, modifierMaterialId: ids[0], craftRatios: draft.ratios, crystalSeed: draft.crystalSeed,
    }))
    assert.ok(bandStops(itemIcon))
    assert.equal(bandStops(itemIcon), bandStops(previewIcon))
    const initialState = store.getInitialState()
    const previousState = {
      craftedItems: initialState.craftedItems, inventory: initialState.inventory, craftResult: initialState.craftResult,
    }
    try {
      initialState.craftedItems = { [item.id]: item }
      initialState.inventory = { [item.id]: 1 }
      initialState.craftResult = {
        spiritId: null, craftedItemId: item.id, requestText: '', success: true,
        candidateSpiritIds: [], materialIds: ids, resultMode: 'itemCraft', randomModifier: false,
      }
      const { default: InventoryScreen } = await vite.ssrLoadModule('/src/components/InventoryScreen.tsx')
      const { default: ItemCraftResultScreen } = await vite.ssrLoadModule('/src/components/ItemCraftResultScreen.tsx')
      const inventory = renderToStaticMarkup(React.createElement(InventoryScreen))
      const resultScreen = renderToStaticMarkup(React.createElement(ItemCraftResultScreen))
      for (const screen of [inventory, resultScreen]) {
        assert.equal(bandStops(screen), bandStops(previewIcon))
        assert.match(screen, /class="faceted-gloss"/)
      }
    } finally {
      Object.assign(initialState, previousState)
    }
    const oldBoard = { ...board, effects: ['ward'] }
    const iconProps = { materialIds: ids, modifierMaterialId: ids[0], runeBoard: oldBoard }
    assert.match(renderToStaticMarkup(React.createElement(CraftedItemIcon, iconProps)), /stone-engraving/)
    assert.doesNotMatch(renderToStaticMarkup(React.createElement(CraftedItemIcon, { ...iconProps, crystalSeed: 0 })), /stone-engraving/)
    assert.equal(buyerFeatureMatches(item, 'engraving', 'serena'), false)
    assert.equal(buyerFeatureMatches(item, 'frame', 'edwin'), false)
    assert.ok(getPersonPreferences('serena').every(preference => preference.feature !== 'frame' && preference.feature !== 'engraving'))
    const legacy = parseAppraiserRelationships({ serena: { affinity: 10, discoveredPreferenceIds: ['engraving:glow'], seenPreferenceIds: [] } })
    assert.deepEqual(legacy.serena.discoveredPreferenceIds, ['engraving:glow'])
    const rowen = parseRowenState({ request: { regionId: 'starlight_forest', frame: 'classic' } })
    assert.ok(rowen.request && 'materialId' in rowen.request)
    const state = JSON.parse(saved.get('spiria.game-state.v1'))
    const legacyId = `${result.itemId}_legacy`
    state.craftedItems[legacyId] = { ...state.craftedItems[result.itemId], id: legacyId }
    delete state.craftedItems[legacyId].craftRatios
    const invalidId = `${result.itemId}_invalid`
    state.craftedItems[invalidId] = { ...state.craftedItems[result.itemId], id: invalidId, craftRatios: [100, 0, 0] }
    saved.set('spiria.game-state.v1', JSON.stringify(state))
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.deepEqual(store.getState().craftedItems[result.itemId].runeBoard, { ...board, ornamentStyle: 'light' })
    assert.equal(store.getState().craftedItems[result.itemId].crystalSeed, draft.crystalSeed)
    assert.deepEqual(store.getState().craftedItems[result.itemId].craftRatios, draft.ratios)
    assert.equal(store.getState().craftedItems[legacyId].craftRatios, undefined)
    assert.equal(store.getState().craftedItems[invalidId].craftRatios, undefined)
    const reloadedIcon = renderToStaticMarkup(React.createElement(TradeStoneIcon, {
      item: store.getState().craftedItems[result.itemId], className: '',
    }))
    assert.equal(bandStops(itemIcon), bandStops(reloadedIcon))
  } finally {
    if (vite) await vite.close()
    delete globalThis.localStorage
  }
})

test('light effect generation guarantees one and offers two at twenty percent', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { createRunePuzzle, parseRunePuzzle, canPlaceOpenRune, runeCells } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    for (const shape of ['corner', 'line']) {
      let twoCount = 0
      for (let i = 0; i < 100; i++) {
        let calls = 0
        const puzzle = createRunePuzzle(shape, () => calls++ === 0 ? (i + .5) / 100 : .5)
        assert.ok(puzzle.ornament)
        assert.deepEqual(parseRunePuzzle(puzzle, shape), puzzle)
        if (!puzzle.ornamentExtra) continue
        twoCount++
        assert.notEqual(puzzle.ornament.kind, puzzle.ornamentExtra.kind)
        assert.notDeepEqual(puzzle.ornament.position, puzzle.ornamentExtra.position)
        const targets = [puzzle.ornament.position, puzzle.ornamentExtra.position]
        let obtainable = false
        for (const anchor of puzzle.openCells) for (let turns = 0; turns < 4; turns++) {
          const first = { materialId: 'leader', anchor, turns }
          if (!canPlaceOpenRune(first, [], 'leader', shape, puzzle.openCells, 4, 'second')) continue
          for (const next of puzzle.openCells) for (let rotation = 0; rotation < 4; rotation++) {
            const second = { materialId: 'second', anchor: next, turns: rotation }
            if (!canPlaceOpenRune(second, [first], 'leader', shape, puzzle.openCells, 4, 'second')) continue
            for (const last of puzzle.openCells) {
              const third = { materialId: 'third', anchor: last, turns: 0 }
              if (!canPlaceOpenRune(third, [first, second], 'leader', shape, puzzle.openCells, 4, 'second')) continue
              const cells = [first, second, third].flatMap(piece => runeCells(piece, 'leader', shape, 'second'))
              if (targets.every(target => cells.some(cell => cell.join(',') === target.join(',')))) obtainable = true
            }
          }
        }
        assert.ok(obtainable)
      }
      assert.equal(twoCount, 20)
    }
  } finally { await vite.close() }
})

test('two covered light effects require a choice and persist through crafting and reload', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  let vite
  try {
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    const { evaluateCraftBoard, parseCraftRuneBoard, parseRunePuzzle } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const { parseCraftDraft } = await vite.ssrLoadModule('/src/lib/craftDraft.ts')
    const { default: RuneBoardScreen } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    let { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const ids = ['flower', 'wind', 'star']
    const puzzle = {
      size: 4, openCells: [[0, 0], [0, 1], [1, 1], [2, 0], [3, 0], [3, 1], [0, 2], [1, 2]],
      marks: [], ornament: { kind: 'butterfly', position: [0, 0] },
      ornamentExtra: { kind: 'shell', position: [3, 0] }, powder: null,
    }
    const placements = craftPlacements()
    const draft = { materialIds: ids, ratios: [40, 30, 30], modifierId: ids[0], leaderShape: 'corner', targetTenths: 343, crystalSeed: 4294967310, puzzle, placements }
    const board = evaluateCraftBoard(placements, ids[0], 'corner', puzzle, ids[1])
    assert.equal(board.ornament, undefined)
    assert.equal(parseCraftRuneBoard(board, ids, ids[0]), null)
    assert.equal(parseRunePuzzle({ ...puzzle, ornamentExtra: { kind: 'shell', position: [0, 0] } }, 'corner'), null)
    assert.equal(parseRunePuzzle({ ...puzzle, ornamentExtra: { kind: 'butterfly', position: [3, 0] } }, 'corner'), null)
    assert.equal(parseCraftDraft({ ...draft, selectedOrnament: 'vine' }), null)
    const unselected = renderToStaticMarkup(React.createElement(RuneBoardScreen, {
      materialIds: ids, ratios: draft.ratios, modifierId: ids[0], secondaryId: ids[1], leaderShape: 'corner',
      ...puzzle, initialBoard: board, onBack() {}, onContinue() {},
    }))
    assert.match(unselected, /빛 효과를 하나 선택해 주세요/)
    assert.match(unselected, /data-rune-ornament="butterfly"/)
    assert.match(unselected, /data-rune-ornament="shell"/)
    assert.match(unselected.match(/<button[^>]*class="craft-action-button[^"]*"[^>]*>/)?.[0] ?? '', /disabled/)
    const chosen = evaluateCraftBoard(placements, ids[0], 'corner', puzzle, ids[1], 'shell')
    assert.equal(chosen.ornament, 'shell')
    assert.deepEqual(parseCraftRuneBoard(chosen, ids, ids[0]), chosen)
    assert.equal(parseCraftRuneBoard({ ...chosen, ornament: 'vine' }, ids, ids[0]), null)
    const one = evaluateCraftBoard([
      placements[0], { materialId: 'wind', anchor: [0, 2], turns: 0 }, placements[2],
    ], ids[0], 'corner', puzzle, ids[1])
    assert.equal(one.ornament, 'butterfly')
    assert.deepEqual(parseCraftRuneBoard(one, ids, ids[0]), one)
    store.setState({ inventory: { flower: 1, wind: 1, star: 1 } })
    assert.equal(store.getState().saveCraftDraft({ ...draft, selectedOrnament: 'shell' }).ok, true)
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.equal(store.getState().craftDraft.selectedOrnament, 'shell')
    assert.deepEqual(store.getState().craftDraft.puzzle.ornamentExtra, puzzle.ornamentExtra)
    assert.equal(store.getState().craftItemFromMaterials(ids, draft.ratios, 'data:image/png;base64,aGVsbG8=', ids[0], 343, board, 343, 'classic').reason, 'invalidSelection')
    const result = store.getState().craftItemFromMaterials(ids, draft.ratios, 'data:image/png;base64,aGVsbG8=', ids[0], 343, chosen, 343, 'classic')
    assert.equal(result.ok, true)
    assert.deepEqual(ids.map(id => store.getState().inventory[id]), [0, 0, 0])
    await vite.close()
    vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    ;({ default: store } = await vite.ssrLoadModule('/src/lib/store.ts'))
    assert.equal(store.getState().craftedItems[result.itemId].runeBoard.ornament, 'shell')
    assert.equal(store.getState().craftedItems[result.itemId].runeBoard.ornamentStyle, 'light')
  } finally {
    if (vite) await vite.close()
    delete globalThis.localStorage
  }
})

test('new light effects retain their appearance and preferences while legacy ornaments stay unchanged', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: CraftedItemIcon } = await vite.ssrLoadModule('/src/components/CraftedItemIcon.tsx')
    const { default: StoneLightEffect } = await vite.ssrLoadModule('/src/components/StoneLightEffect.tsx')
    const { default: OrnamentPositionPicker } = await vite.ssrLoadModule('/src/components/OrnamentPositionPicker.tsx')
    const { STONE_LIGHT_EFFECTS } = await vite.ssrLoadModule('/src/data/stoneOrnaments.ts')
    const { getCrystalShape, isInsideCrystal } = await vite.ssrLoadModule('/src/data/crystal.ts')
    const { buyerFeatureMatches, getAppraisal, getAppraisalBonusLabel, getAuctionBidderSpeech } = await vite.ssrLoadModule('/src/data/trade.ts')
    const ids = ['flower', 'wind', 'star']
    const board = { size: 4, placements: [], effects: [], paths: [], ornament: 'butterfly' }
    const legacyItem = { craftedMaterialIds: ids, modifierMaterialId: ids[0], crystalSeed: 0, runeBoard: board }
    const lightItem = { ...legacyItem, runeBoard: { ...board, ornamentStyle: 'light' } }
    assert.equal(getAppraisal(lightItem), getAppraisal(legacyItem))
    assert.equal(buyerFeatureMatches(lightItem, 'ornament', 'serena'), buyerFeatureMatches(legacyItem, 'ornament', 'serena'))
    const appraisal = { status: 'completed', buyerId: 'serena', bonusFeature: 'ornament' }
    assert.match(getAppraisalBonusLabel(lightItem, appraisal), /링 효과/)
    assert.match(getAppraisalBonusLabel(legacyItem, appraisal), /은빛 나비 장식/)
    assert.match(getAuctionBidderSpeech(lightItem, 'heart', 2), /링 효과/)
    assert.match(getAuctionBidderSpeech(legacyItem, 'heart', 2), /은빛 나비 장식/)
    const renderIcon = item => renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: ids, modifierMaterialId: ids[0], crystalSeed: 0, runeBoard: item.runeBoard, ornamentPosition: item.ornamentPosition,
    }))
    assert.match(renderIcon(legacyItem), /ornament_butterfly\.png/)
    assert.doesNotMatch(renderIcon(legacyItem), /stone-light-aura/)
    for (const kind of Object.keys(STONE_LIGHT_EFFECTS)) {
      for (const [position, rotation] of [['top', 0], ['right', 90], ['bottom', 180], ['left', 270]]) {
        const markup = renderIcon({ ...lightItem, runeBoard: { ...lightItem.runeBoard, ornament: kind }, ornamentPosition: position })
        assert.match(markup, /stone-light-aura/)
        assert.match(markup, /stone-light-front/)
        assert.match(markup, new RegExp(`rotate\\(${rotation} 50 50\\)`))
        const gradientIds = [...markup.matchAll(/<radialGradient id="([^"]+)"/g)].map(match => match[1])
        assert.equal(new Set(gradientIds).size, gradientIds.length)
        assert.ok(markup.includes(STONE_LIGHT_EFFECTS[kind].name))
        assert.doesNotMatch(markup, /ornament_.*\.png/)
      }
    }
    const seed = 4294967296 + 14
    const outline = getCrystalShape(seed).outline
    for (const kind of ['feather', 'shell', 'vine']) {
      for (const [position, index, rotation] of [
        ['top', 0, 0], ['right', 2, 90],
        ['bottom', 4, 180], ['left', 6, 270],
      ]) {
        const markup = renderToStaticMarkup(React.createElement(StoneLightEffect, { kind, position, crystalSeed: seed, layer: 'back' }))
        if (kind === 'shell') {
          const front = renderToStaticMarkup(React.createElement(StoneLightEffect, { kind, position, crystalSeed: seed, layer: 'front' }))
          for (const name of ['primary', 'secondary']) {
            const pattern = new RegExp(`<g transform="translate\\(([^ ]+) ([^)]+)\\)"><g class="light-focused-${name}"`)
            const match = markup.match(pattern)
            assert.ok(match)
            assert.ok(front.includes(match[0]))
            const [x, y] = match.slice(1).map(Number)
            assert.ok(isInsideCrystal(x / 100, y / 100, seed))
            const vertex = outline[(index + (name === 'secondary' ? 4 : 0)) % 8]
            assert.ok(Math.hypot(x - vertex[0], y - vertex[1]) > 1)
          }
        } else {
          assert.ok(markup.includes(`rotate(${rotation} 50 50)`))
        }
      }
      for (const value of [0, 7, 14, 21, 28, 35]) {
        const sampleSeed = 4294967296 + value
        const markup = renderToStaticMarkup(React.createElement(StoneLightEffect, { kind: 'shell', crystalSeed: sampleSeed, layer: 'back' }))
        const positions = [...markup.matchAll(/<g transform="translate\(([^ ]+) ([^)]+)\)"><g class="light-focused-(?:primary|secondary)"/g)]
          .map(([, x, y]) => [Number(x), Number(y)])
        assert.equal(positions.length, 2)
        assert.ok(positions.every(([x, y]) => isInsideCrystal(x / 100, y / 100, sampleSeed)))
        assert.ok(Math.abs(positions[0][0] - positions[1][0]) > 4)
        assert.ok(Math.abs(positions[0][1] - positions[1][1]) > 4)
      }
    }
    const colored = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: ['flower', 'water', 'star'], modifierMaterialId: 'water', craftRatios: [25, 40, 35],
      crystalSeed: seed, runeBoard: { ...lightItem.runeBoard, ornament: 'butterfly' },
    }))
    assert.match(colored, /class="light-ring-back"/)
    assert.match(colored, /class="light-ring-front"/)
    const aura = colored.match(/<svg[^>]*class="stone-light-aura"[\s\S]*?<\/svg>/)?.[0]
    assert.ok(aura)
    assert.match(aura, /<radialGradient[^>]*><stop offset="0%" stop-color="#6699df"/)
    assert.match(aura, /<radialGradient[^>]*><stop offset="0%" stop-color="#e3b24e"/)
    assert.match(aura, /stop-color="#d66f9c"/)
    const renderEffect = (kind, layer) => renderToStaticMarkup(React.createElement(StoneLightEffect, { kind, layer }))
    const ringFront = renderEffect('butterfly', 'front')
    assert.match(ringFront, /light-ring-mist/)
    assert.equal((ringFront.match(/class="light-ring-stream /g) ?? []).length, 3)
    assert.doesNotMatch(ringFront, /stroke=/)
    assert.equal((renderEffect('feather', 'back').match(/class="light-reflected-ray /g) ?? []).length, 5)
    assert.doesNotMatch(renderEffect('shell', 'front'), /fill="#fff"/)
    assert.equal((renderEffect('vine', 'back').match(/class="light-colored-particle /g) ?? []).length, 4)
    assert.equal((renderEffect('vine', 'front').match(/class="light-colored-particle /g) ?? []).length, 1)
    const picker = renderToStaticMarkup(React.createElement(OrnamentPositionPicker, {
      materialIds: ids, modifierMaterialId: ids[0], liquidSnapshot: '', frame: 'classic', crystalSeed: 0,
      runeBoard: board, onChange() {}, onDraggingChange() {},
    }))
    assert.match(picker, /링/)
    assert.match(picker, /stone-light-aura/)
    assert.doesNotMatch(picker, /ornament_butterfly\.png/)
  } finally { await vite.close() }
})

test('crafted stones use rarity-specific formation', async () => {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: ItemCraftResultScreen } = await vite.ssrLoadModule('/src/components/ItemCraftResultScreen.tsx')
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { createCraftedItem } = await vite.ssrLoadModule('/src/data/itemCrafting.ts')
    const { getCrystalShape } = await vite.ssrLoadModule('/src/data/crystal.ts')
    const { MATERIAL_COLOR_STOPS } = await vite.ssrLoadModule('/src/data/materialColors.ts')
    const materials = ['flower', 'wind', 'star']
    const item = { ...createCraftedItem(materials, [40, 30, 30], () => 0, 'flower'), crystalSeed: 0 }
    store.getInitialState().craftResult = {
      spiritId: null, craftedItemId: item.id, requestText: '', success: true, candidateSpiritIds: [],
      materialIds: materials, resultMode: 'itemCraft', randomModifier: false,
    }
    for (const [rarity, duration] of [['common', 2800], ['rare', 3400], ['epic', 4000], ['legendary', 4600]]) {
      store.getInitialState().craftedItems = { [item.id]: { ...item, rarity } }
      const markup = renderToStaticMarkup(React.createElement(ItemCraftResultScreen))
      assert.match(markup, new RegExp(`crystal-forming is-${rarity}`))
      assert.match(markup, new RegExp(`--formation-duration:${duration}ms`))
      assert.match(markup, /crystal-forming-facets/)
      assert.doesNotMatch(markup, /crystal-forming-outline/)
      assert.match(markup, /crystal-forming-body/)
      assert.equal((markup.match(/class="crystal-forming-body"/g) ?? []).length, 1)
    }
    store.getInitialState().craftedItems = { [item.id]: { ...item, liquidSnapshot: 'data:image/png;base64,aGVsbG8=' } }
    const markup = renderToStaticMarkup(React.createElement(ItemCraftResultScreen))
    const [x, y] = getCrystalShape(0).inner[0]
    assert.ok(markup.includes(`${50 + (x - 50) * .855},${50 + (y - 50) * .855}`))
    for (const modifierMaterialId of materials) {
      for (const rarity of ['common', 'legendary']) {
        store.getInitialState().craftedItems = { [item.id]: { ...item, modifierMaterialId, rarity } }
        const result = renderToStaticMarkup(React.createElement(ItemCraftResultScreen))
        const color = MATERIAL_COLOR_STOPS[modifierMaterialId][0]
        assert.ok(result.includes(`--formation-color:${color}`))
        const facets = result.match(/<svg[^>]*class="crystal-forming-facets"[\s\S]*?<\/svg>/)?.[0]
        assert.ok(facets)
        assert.deepEqual([...facets.matchAll(/stop-color="([^"]+)"/g)].map(([, value]) => value), [color, color, color])
      }
    }
    store.getInitialState().craftResult.crystalRevealed = true
    store.getInitialState().craftedItems = { [item.id]: { ...item, rarity: 'rare', mixTenths: 335, targetMixTenths: 343 } }
    const revealed = renderToStaticMarkup(React.createElement(ItemCraftResultScreen)).replace(/<!--.*?-->/g, '')
    assert.match(revealed, /<h1[^>]*style="color:#5FBFFF"[^>]*>향기로운 꽃바람별<\/h1>/)
    assert.match(revealed, /<span style="color:#5FBFFF">레어<\/span> · 꽃 · 바람 · 별/)
    assert.match(revealed, /혼합률 33\.5% · 목표 34\.3%/)
    for (const [rarity, color] of [['common', '#C2C7D1'], ['rare', '#5FBFFF'], ['epic', '#A894FF'], ['legendary', '#F2CB52']]) {
      store.getInitialState().craftedItems = { [item.id]: { ...item, rarity } }
      const screen = renderToStaticMarkup(React.createElement(ItemCraftResultScreen))
      const button = screen.match(/<button[^>]*>감정하러가기<\/button>/)?.[0]
      assert.ok(button)
      assert.match(button, new RegExp(`background-color:${color}`))
    }
    store.getInitialState().chapterOne = { ...store.getInitialState().chapterOne, phase: 'delivery', craftedItemId: item.id }
    const delivery = renderToStaticMarkup(React.createElement(ItemCraftResultScreen))
    const deliveryButton = delivery.match(/<button[^>]*>로웬에게 가기<\/button>/)?.[0]
    assert.ok(deliveryButton)
    assert.doesNotMatch(deliveryButton, /background-color:/)
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})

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
      assert.equal(Number.isInteger(item.crystalSeed), true)
      assert.equal(JSON.parse(saved.get('spiria.game-state.v1')).craftedItems[result.itemId].crystalSeed, item.crystalSeed)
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
      assert.equal(reloaded.getState().craftedItems[result.itemId].crystalSeed, store.getState().craftedItems[result.itemId].crystalSeed)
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
      glowType: 'silver', runeBoard: { size: 4, placements: [], effects: ['ward'], paths: [], ornament: 'butterfly', ornamentStyle: 'light' },
    } }
    state.inventory = { [id]: 1 }
    state.bagSelectedItemId = id
    state.stoneAppraisals = {}
    const html = renderToStaticMarkup(React.createElement(InventoryScreen)).replace(/<!--.*?-->/g, '')
    const detail = html.slice(html.indexOf('테스트 마법석</h1>'))
    const labels = ['레어</span>', '육각형</span>', '보호</span>', '실버 가루</span>', '링 효과</span>']
    const positions = labels.map(label => detail.indexOf(label))
    assert.ok(positions.every(index => index >= 0))
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b))
    assert.doesNotMatch(detail, />기타<\/span>|육각형 틀|세공 ·|세공 효과 ·|미감정|경매 출품 · 경매권 1장/)
    assert.doesNotMatch(detail, /재료 조합|경매권/)
    assert.match(html, /stone-light-aura.*is-animated/)
    assert.match(html, /stone-glitter/)
    assert.match(detail, />경매 출품<\/button>/)
    state.stoneAppraisals = { [id]: { status: 'completed', buyerId: 'edwin', basePrice: 100, finalPrice: 100, bonusFeature: null, bonusAmount: 0, outcome: 'different' } }
    const appraised = renderToStaticMarkup(React.createElement(InventoryScreen)).replace(/<!--.*?-->/g, '')
    assert.doesNotMatch(appraised, />감정 완료<\/span>/)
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
  const draft = { materialIds: ids, ratios: [40, 30, 30], modifierId: ids[0], leaderShape: 'corner', targetTenths: 343, crystalSeed: 0, puzzle, placements: [] }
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
    assert.equal(store.getState().craftedItems[result.itemId].crystalSeed, 0)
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
      const placement = getOrnamentPlacement('butterfly', item.frame ?? 'classic', position, item.crystalSeed)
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
    assert.deepEqual(starSoilWind, { baseName: '별모래석', candidateNames: ['빛나는 별모래석'] })
    const tiedPreview = craft.getCraftNamePreview(['star', 'soil', 'wind'], [40, 40, 20])
    assert.deepEqual(tiedPreview, {
      baseName: '별모래석',
      candidateNames: ['빛나는 별모래석', '단단한 별모래석'],
    })
    let tieRolls = 0
    assert.equal(craft.createCraftedItem(['star', 'soil', 'wind'], [40, 40, 20], () => {
      tieRolls += 1
      return 0.1
    }).name, '빛나는 별모래석')
    assert.equal(tieRolls, 1)
    assert.equal(craft.createCraftedItem(['star', 'soil', 'wind'], [40, 40, 20], () => 0.9).name, '단단한 별모래석')
    assert.equal(craft.createCraftedItem(['star', 'soil', 'wind'], [45, 35, 20], () => {
      throw new Error('A unique leader should not roll')
    }).name, '빛나는 별모래석')
    const reversedPreview = craft.getCraftNamePreview(['wind', 'soil', 'star'], [20, 40, 40])
    assert.deepEqual(reversedPreview, tiedPreview)
    assert.deepEqual(craft.getCraftNamePreview(['flower', 'leaf', 'ether'], [30, 30, 40]), {
      baseName: '꽃그늘석',
      candidateNames: ['몽환적인 꽃그늘석'],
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
    assert.equal(storeTieRolls, 1, 'only the crystal cut is rolled, not the previously selected tie winner')
    const tieItem = store.getState().craftedItems[tieResult.itemId]
    assert.equal(tieItem.name, '단단한 별모래석')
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
    assert.equal(comboItem.name, '몽환적인 꽃그늘석')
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
    assert.deepEqual(persistedNames, ['단단한 별모래석', '몽환적인 꽃그늘석', '빛나는 별모래석', '빛나는 별모래석'])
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
    assert.match(resultMarkup, /class="crystal-forming is-legendary"/)
    assert.match(resultMarkup, /crystal-forming-facets/)
    assert.match(resultMarkup, /class="crystal-stone crystal-faceted/)
    assert.doesNotMatch(resultMarkup, /stone-pour-mold/)
    assert.match(resultMarkup, /class="[^"]*invisible[^"]*"[^>]*>단단한 별모래석/)
    assert.doesNotMatch(resultMarkup, /가방에서 확인/)
    const { default: InventoryScreen } = await reloadVite.ssrLoadModule('/src/components/InventoryScreen.tsx')
    const inventoryMarkup = renderToStaticMarkup(React.createElement(InventoryScreen))
    assert.match(inventoryMarkup, /몽환적인 꽃그늘석/)
    assert.match(inventoryMarkup, /data-effect="glow"/)
    assert.match(inventoryMarkup, /style="color:#5FBFFF">몽환적인 꽃그늘석<\/span>/)
    assert.match(inventoryMarkup, /style="color:#F2CB52">단단한 별모래석<\/span>/)
    assert.match(inventoryMarkup, /style="color:#A894FF">빛나는 별모래석<\/span>/)
    assert.match(inventoryMarkup, /style="color:#C2C7D1">빛나는 별모래석<\/span>/)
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
    assert.match(markup, /결정 만들기/)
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
