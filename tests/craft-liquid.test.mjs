import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

test('board mixing starts at zero and measures progress from each layout', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const { evaluateMarkedBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const ids = ['wind', 'magic', 'ether']
    const layouts = [
      [[0, 0], [2, 0], [2, 1]],
      [[1, 0], [0, 0], [0, 2]],
      [[0, 1], [1, 0], [2, 0]],
    ]
    for (const [leader, second, third] of layouts) {
      const board = evaluateMarkedBoard([
        { materialId: ids[0], anchor: leader, turns: 0 },
        { materialId: ids[1], anchor: second, turns: 0 },
        { materialId: ids[2], anchor: third, turns: 0 },
      ], ids[0], { effect: 'ward', position: leader })
      const liquid = new CraftLiquid([40, 30, 30], board, ids)
      assert.equal(liquid.getMixPercentage(), 0)
      for (let frame = 0; frame < 60; frame++) {
        const angle = frame * Math.PI / 15
        const nextAngle = (frame + 1) * Math.PI / 15
        liquid.stir(0.5 + 0.2 * Math.cos(angle), 0.5 + 0.2 * Math.sin(angle), 0.5 + 0.2 * Math.cos(nextAngle), 0.5 + 0.2 * Math.sin(nextAngle), 1 / 60, 0.7)
        liquid.step(1 / 60, 1.65)
      }
      assert.ok(liquid.getMixPercentage() > 0 && liquid.getMixPercentage() < 100)
      liquid.measurement.dye.fill(1 / 3)
      assert.ok(liquid.getMixPercentage() > 99.99)
    }
  } finally {
    await vite.close()
  }
})

test('stopping freezes both the visible liquid and its measurement until stirred again', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const board = {
      version: 3, size: 3, leaderId: 'wind', mark: { effect: 'ward', position: [0, 0] },
      placements: [
        { materialId: 'wind', anchor: [0, 0], turns: 0 },
        { materialId: 'magic', anchor: [2, 0], turns: 0 },
        { materialId: 'ether', anchor: [2, 1], turns: 0 },
      ], effects: ['ward'], paths: [],
    }
    const liquid = new CraftLiquid([40, 30, 30], board, ['wind', 'magic', 'ether'])
    const colors = [[255, 0, 0], [0, 255, 0], [0, 0, 255]]
    liquid.stir(0.35, 0.48, 0.6, 0.48, 0.2, 0.7)
    liquid.step(0.04, 1.65)
    liquid.stop()
    const mix = liquid.getMixPercentage()
    const before = new Uint8ClampedArray(size * size * 4)
    liquid.render(before, colors)
    for (let frame = 0; frame < 60; frame++) assert.equal(liquid.step(1 / 60, 1.65), false)
    const after = new Uint8ClampedArray(before.length)
    liquid.render(after, colors)
    assert.deepEqual(after, before)
    assert.equal(liquid.getMixPercentage(), mix)
    assert.deepEqual(liquid.getVelocityAt(0.5, 0.5), [0, 0])
    liquid.stir(0.6, 0.48, 0.35, 0.48, 0.2, 0.7)
    assert.equal(liquid.step(0.04, 1.65), true)
    assert.notEqual(liquid.getMixPercentage(), mix)
  } finally {
    await vite.close()
  }
})

test('one random mark uses all positions and only occupied block cells activate it', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { createRuneMark, runeCells, canPlaceOpenRune, evaluateMarkedBoard, parseCraftRuneBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    for (let position = 0; position < 9; position++) {
      for (let effect = 0; effect < 3; effect++) {
        const values = [(position + 0.5) / 9, (effect + 0.5) / 3]
        assert.deepEqual(createRuneMark(() => values.shift()), {
          position: [position % 3, Math.floor(position / 3)], effect: ['ward', 'glow', 'stable'][effect],
        })
      }
    }
    const ids = ['wind', 'magic', 'ether']
    const anchors = [[0, 0], [1, 0], [1, 1], [0, 1]]
    for (let turns = 0; turns < 4; turns++) {
      const leader = { materialId: 'wind', anchor: anchors[turns], turns }
      const cells = runeCells(leader, 'wind')
      assert.equal(cells.length, 3)
      assert.ok(canPlaceOpenRune(leader, [], 'wind'))
      const corner = [[0, 0], [1, 0], [0, 1], [1, 1]].find(point => !cells.some(cell => cell.join() === point.join()))
      const other = { materialId: 'magic', anchor: [2, 0], turns: 0 }
      const last = { materialId: 'ether', anchor: [2, 2], turns: 0 }
      const pieces = [leader, other, last]
      assert.ok(pieces.every((piece, index) => canPlaceOpenRune(piece, pieces.slice(0, index), 'wind')))
      assert.equal(canPlaceOpenRune({ ...other, anchor: cells[0] }, [leader], 'wind'), false)
      assert.equal(canPlaceOpenRune({ ...other, anchor: [3, 0] }, [], 'wind'), false)
      const uncovered = evaluateMarkedBoard(pieces, 'wind', { position: corner, effect: 'ward' })
      assert.deepEqual(uncovered.effects, [])
      assert.equal(parseCraftRuneBoard(uncovered, ids, 'wind'), null)
      for (const effect of ['ward', 'glow', 'stable']) {
        const board = evaluateMarkedBoard(pieces, 'wind', { position: cells[0], effect })
        assert.deepEqual(board.effects, [effect])
        assert.deepEqual(parseCraftRuneBoard({ ...board, effects: ['glow', 'ward'], paths: [{}] }, ids, 'wind'), board)
        assert.equal(parseCraftRuneBoard({ ...board, size: 4 }, ids, 'wind'), null)
        assert.equal(parseCraftRuneBoard({ ...board, mark: { effect, position: [3, 0] } }, ids, 'wind'), null)
        assert.equal(parseCraftRuneBoard({ ...board, mark: { effect: 'invalid', position: cells[0] } }, ids, 'wind'), null)
        assert.equal(parseCraftRuneBoard({ ...board, placements: [leader, other, { ...last, anchor: cells[0] }] }, ids, 'wind'), null)
      }
    }
  } finally {
    await vite.close()
  }
})

test('all three blocks and the covered mark are required to continue', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: RuneBoardScreen } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    const { evaluateMarkedBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const mark = { position: [2, 2], effect: 'stable' }
    const pieces = [
      { materialId: 'wind', anchor: [0, 0], turns: 0 },
      { materialId: 'magic', anchor: [2, 0], turns: 0 },
      { materialId: 'ether', anchor: [2, 1], turns: 0 },
    ]
    const props = { materialIds: ['wind', 'magic', 'ether'], ratios: [40, 30, 30], modifierId: 'wind', mark, onBack: () => {}, onContinue: () => {} }
    const render = placements => renderToStaticMarkup(React.createElement(RuneBoardScreen, { ...props, initialBoard: evaluateMarkedBoard(placements, 'wind', mark) }))
    const continueButton = markup => markup.match(/<button[^>]*class="craft-action-button[^"]*"[^>]*>[\s\S]*?<\/button>/)?.[0]
    const uncovered = render(pieces)
    assert.match(uncovered, /각인 칸을 블록으로 덮어 주세요/)
    assert.match(continueButton(uncovered), /<button[^>]*\sdisabled=""/)
    assert.doesNotMatch(uncovered, /class="stone-engraving"/)
    const covered = render([...pieces.slice(0, 2), { ...pieces[2], anchor: [2, 2] }])
    assert.match(covered, /안정 각인이 적용됩니다/)
    assert.doesNotMatch(continueButton(covered), /disabled=""/)
    assert.match(covered, /class="rune-mark is-covered"[^>]*><span class="stone-engraving"/)
    const incomplete = render([{ ...pieces[0], anchor: [1, 1] }])
    assert.match(continueButton(incomplete), /<button[^>]*\sdisabled=""/)
  } finally {
    await vite.close()
  }
})

test('five-socket molds use the locked leader and are independent of material order', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getRuneMold, validateRuneMold, runeCells, canPlaceSocketRune, evaluateSocketBoard, parseCraftRuneBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const ids = ['wind', 'magic', 'ether']
    const mold = [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]]
    assert.deepEqual(getRuneMold(ids), mold)
    assert.deepEqual(getRuneMold(['ether', 'wind', 'magic']), mold)
    assert.ok(validateRuneMold(mold))
    assert.ok(validateRuneMold(getRuneMold(['flower', 'soil', 'star'])))
    assert.equal(validateRuneMold([[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]]), false)
    assert.equal(validateRuneMold([[0, 0], [0, 0], [0, 1], [1, 1], [0, 2]]), false)
    for (const leader of ['wind', 'magic', 'ether']) {
      const singles = ids.filter(id => id !== leader)
      const pieces = [
        { materialId: leader, anchor: [0, 0], turns: 0 },
        { materialId: singles[0], anchor: [1, 0], turns: 0 },
        { materialId: singles[1], anchor: [0, 2], turns: 0 },
      ]
      assert.deepEqual(ids.map(id => runeCells(pieces.find(piece => piece.materialId === id), leader).length), ids.map(id => id === leader ? 3 : 1))
      assert.ok(pieces.every((piece, index) => canPlaceSocketRune(piece, pieces.slice(0, index), ids, leader)))
      assert.equal(canPlaceSocketRune({ ...pieces[1], anchor: [0, 0] }, pieces, ids, leader), false)
      assert.equal(canPlaceSocketRune({ ...pieces[1], anchor: [2, 2] }, pieces, ids, leader), false)
      const board = evaluateSocketBoard(pieces, leader)
      assert.deepEqual(parseCraftRuneBoard(board, ids, leader), board)
      assert.equal(parseCraftRuneBoard(board, ids, singles[0]), null)
    }
    const rotating = { materialId: 'wind', anchor: [1, 0], turns: 1 }
    assert.ok(canPlaceSocketRune(rotating, [], ids, 'wind'))
    assert.notDeepEqual(runeCells(rotating, 'wind'), runeCells({ ...rotating, turns: 0 }, 'wind'))
    assert.ok(canPlaceSocketRune({ materialId: 'magic', anchor: [1, 1], turns: 0 }, [rotating], ids, 'wind'), 'the rotated L corner remains available')
    const board = evaluateSocketBoard([
      { materialId: 'wind', anchor: [0, 0], turns: 0 },
      { materialId: 'magic', anchor: [1, 0], turns: 0 },
      { materialId: 'ether', anchor: [0, 2], turns: 0 },
    ], 'wind')
    const liquid = new CraftLiquid([50, 20, 30], board, ids)
    const totals = [0, 0, 0]
    let count = 0
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (Math.hypot(x - (size - 1) / 2, y - (size - 1) / 2) > (size - 1) / 2 - 1) continue
      const index = (y * size + x) * 3
      for (let i = 0; i < 3; i++) totals[i] += liquid.dye[index + i]
      count++
    }
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(totals[i] / count - [0.5, 0.2, 0.3][i]) < 0.002)
  } finally {
    await vite.close()
  }
})

test('socket board renders procedural single and L blocks with material colors', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: RuneBoardScreen } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    for (const ids of [
      ['wind', 'magic', 'ether'],
      ['star', 'fire', 'leaf'],
      ['soil', 'water', 'moon'],
    ]) {
      for (let leader = 0; leader < ids.length; leader += 1) {
        const markup = renderToStaticMarkup(React.createElement(RuneBoardScreen, {
          materialIds: ids, ratios: [40, 30, 30], modifierId: ids[leader], mark: { effect: 'ward', position: [2, 2] },
          initialBoard: null, onBack: () => {}, onContinue: () => {},
        }))
        assert.equal((markup.match(/data-rune-cell=/g) ?? []).length, 9)
        assert.equal((markup.match(/data-rune-mark=/g) ?? []).length, 1)
        for (let index = 0; index < ids.length; index += 1) {
          assert.ok(markup.includes(`data-rune-block="${index === leader ? 'large' : 'single'}" data-material="${ids[index]}"`))
        }
        assert.doesNotMatch(markup, /assets\/block\/.*\.png/)
      }
    }
  } finally {
    await vite.close()
  }
})

test('block rotation changes the silhouette without rotating its lighting', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: RuneBlock } = await vite.ssrLoadModule('/src/components/RuneBlock.tsx')
    for (let turns = 0; turns < 4; turns++) {
      const markup = renderToStaticMarkup(React.createElement(RuneBlock, { materialId: 'wind', large: true, turns }))
      const rotation = `rotate(${turns * 90} 100 100)`
      assert.ok(markup.includes(`transform="${rotation}"`))
      assert.ok(markup.includes(`transform="translate(1 1) ${rotation}"`))
      assert.ok(markup.includes(`transform="translate(-1.5 -1.5) ${rotation}"`))
      assert.match(markup, /<rect width="200" height="200" fill="url\(#[^"]+\)"/)
      assert.doesNotMatch(markup, /style="[^"]*rotate/)
    }
  } finally {
    await vite.close()
  }
})

test('one-cell and three-cell blocks use matching bevel thickness and depth', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: RuneBlock } = await vite.ssrLoadModule('/src/components/RuneBlock.tsx')
    const render = large => renderToStaticMarkup(React.createElement(RuneBlock, { materialId: 'wind', large }))
    const single = render(false)
    const large = render(true)
    for (const color of ['#fff', '#1b1630']) {
      const strokeWidth = markup => Number(markup.match(new RegExp(`stroke="${color}"[^>]*stroke-width="([\\d.]+)"[^>]*transform="translate`))[1])
      assert.equal(strokeWidth(large) * 2, strokeWidth(single))
    }
    assert.match(single, /translate\(2 2\)/)
    assert.match(single, /translate\(-3 -3\)/)
    assert.match(large, /translate\(1 1\)/)
    assert.match(large, /translate\(-1\.5 -1\.5\)/)
  } finally {
    await vite.close()
  }
})

test('rotation control stays at the tray and is disabled while the block is placed', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: RuneBoardScreen } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    const { evaluateSocketBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const props = {
      materialIds: ['wind', 'magic', 'ether'], ratios: [40, 30, 30], modifierId: 'wind', mark: { effect: 'glow', position: [2, 2] },
      onBack: () => {}, onContinue: () => {},
    }
    const tray = renderToStaticMarkup(React.createElement(RuneBoardScreen, { ...props, initialBoard: null }))
    const board = evaluateSocketBoard([{ materialId: 'wind', anchor: [1, 0], turns: 1 }], 'wind')
    const placed = renderToStaticMarkup(React.createElement(RuneBoardScreen, { ...props, initialBoard: board }))
    const trayButton = tray.match(/<button[^>]*class="rune-rotate rune-rotate-tray"[^>]*>/)?.[0]
    const placedButton = placed.match(/<button[^>]*class="rune-rotate rune-rotate-tray"[^>]*>/)?.[0]
    assert.ok(trayButton)
    assert.doesNotMatch(trayButton, /disabled/)
    assert.ok(placedButton)
    assert.match(placedButton, /disabled/)
    assert.doesNotMatch(placed, /rune-rotate-placed/)
    assert.match(placed, /rotate\(90 100 100\)/)
    assert.doesNotMatch(placed, /rotate\(90deg\)/)
  } finally {
    await vite.close()
  }
})

test('rune layout controls effects and liquid positions while ratios determine pigment totals', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { evaluateRuneBoard, canPlaceRune, runeCells } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const ids = ['star', 'flower', 'wind']
    const pieces = [
      { materialId: 'star', anchor: [1, 1], turns: 0 },
      { materialId: 'flower', anchor: [2, 2], turns: 0 },
      { materialId: 'wind', anchor: [3, 3], turns: 3 },
    ]
    assert.ok(pieces.every((piece, index) => canPlaceRune(piece, pieces.slice(0, index), 'free')))
    assert.equal(runeCells({ materialId: 'water', anchor: [2, 2], turns: 0 }).length, 1)
    assert.equal(canPlaceRune({ materialId: 'flower', anchor: [0, 0], turns: 0 }, [], 'rock'), false)
    const shapeCombinations = [
      ['star', 'wind', 'moon'], ['star', 'wind', 'flower'], ['star', 'moon', 'water'],
      ['wind', 'moon', 'water'], ['flower', 'water', 'soil'],
    ]
    const fitsAll = (ids, placed = []) => {
      if (!ids.length) return true
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) for (let turns = 0; turns < 4; turns++) {
        const piece = { materialId: ids[0], anchor: [x, y], turns }
        if (canPlaceRune(piece, placed, 'free') && fitsAll(ids.slice(1), [...placed, piece])) return true
      }
      return false
    }
    for (const ids of shapeCombinations) assert.ok(fitsAll(ids), `${ids} can be placed on the basic board`)
    const board = evaluateRuneBoard(pieces, 'free')
    assert.deepEqual(board.effects, ['glow', 'ward', 'stable'])
    assert.equal(board.paths.length, 2)
    const moved = evaluateRuneBoard([pieces[0], pieces[1], { ...pieces[2], anchor: [0, 3], turns: 0 }], 'free')
    assert.notDeepEqual(board.effects, moved.effects)
    assert.equal(moved.paths.length, 0)
    const colors = [[255, 0, 0], [0, 255, 0], [0, 0, 255]]
    const render = liquid => {
      const pixels = new Uint8ClampedArray(size * size * 4)
      liquid.render(pixels, colors)
      return pixels
    }
    const first = new CraftLiquid([40, 30, 30], board, ids)
    const second = new CraftLiquid([20, 20, 60], board, ids)
    for (const [liquid, ratios] of [[first, [40, 30, 30]], [second, [20, 20, 60]]]) {
      const totals = [0, 0, 0]
      let count = 0
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if (Math.hypot(x - (size - 1) / 2, y - (size - 1) / 2) > (size - 1) / 2 - 1) continue
        const index = (y * size + x) * 3
        for (let i = 0; i < 3; i++) totals[i] += liquid.dye[index + i]
        count++
      }
      for (let i = 0; i < 3; i++) assert.ok(Math.abs(totals[i] / count - ratios[i] / 100) < 0.002)
    }
    assert.equal(first.getMixPercentage(), second.getMixPercentage())
    assert.notDeepEqual(render(first), render(second))
    assert.notDeepEqual(render(first), render(new CraftLiquid([40, 30, 30], moved, ids)))
    assert.ok(first.gold.some(value => value > 0.1))
    const before = render(first)
    for (const liquid of [first, second]) {
      liquid.stir(0.35, 0.48, 0.55, 0.48, 0.2, 0.7)
      for (let i = 0; i < 30; i++) liquid.step(1 / 60, 1.65)
    }
    assert.equal(first.getMixPercentage(), second.getMixPercentage())
    assert.notDeepEqual(render(first), before)
  } finally {
    await vite.close()
  }
})

test('socket-board liquid follows the original flow and continues briefly after stirring', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { evaluateSocketBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const ids = ['leaf', 'moon', 'ether']
    const board = evaluateSocketBoard([
      { materialId: 'leaf', anchor: [0, 0], turns: 0 },
      { materialId: 'moon', anchor: [1, 0], turns: 0 },
      { materialId: 'ether', anchor: [0, 2], turns: 0 },
    ], 'leaf')
    const liquid = new CraftLiquid([50, 25, 25], board, ids)
    const reference = new CraftLiquid([50, 25, 25], board, ids, false)
    for (const sample of [liquid, reference]) {
      sample.stir(0.35, 0.48, 0.55, 0.48, 0.2, 0.7)
      sample.step(1 / 60, 1.65)
    }
    assert.deepEqual(liquid.dye, reference.dye, 'visible dye uses the unmodified board flow')
    const afterDrag = liquid.dye.slice()
    for (let frame = 0; frame < 10; frame += 1) liquid.step(1 / 60, 1.65)
    assert.notDeepEqual(liquid.dye, afterDrag, 'the liquid gradually settles after release')
    const pixels = new Uint8ClampedArray(size * size * 4)
    liquid.render(pixels, [[255, 0, 0], [0, 255, 0], [0, 0, 255]])
    const cell = Math.floor(size / 2) * size + Math.floor(size / 2)
    for (let channel = 0; channel < 3; channel += 1) {
      assert.ok(Math.abs(pixels[cell * 4 + channel] - liquid.dye[cell * 3 + channel] * 255) <= 0.5)
    }
  } finally {
    await vite.close()
  }
})

test('liquid proportions, local motion, mixing and resting state persist', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size, canFinishMix, formatMixPercentage } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    assert.equal(canFinishMix(9.999), false)
    assert.equal(formatMixPercentage(9.999), '9.9')
    assert.equal(canFinishMix(10), true)
    assert.equal(formatMixPercentage(10), '10.0')
    assert.equal(canFinishMix(NaN), false)
    const colors = [[255, 0, 0], [0, 255, 0], [0, 0, 255]]
    const liquid = new CraftLiquid([20, 60, 20])
    assert.equal(liquid.getMixPercentage(), 0, 'separate starting colors are 0% mixed')
    const render = () => {
      const pixels = new Uint8ClampedArray(size * size * 4)
      liquid.render(pixels, colors)
      return pixels
    }
    const initial = render()
    const counts = [0, 0, 0]
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (Math.hypot(x - (size - 1) / 2, y - (size - 1) / 2) > size * 0.46) continue
        const index = (y * size + x) * 4
        counts[initial[index] ? 0 : initial[index + 1] ? 1 : 2] += 1
      }
    }
    const total = counts.reduce((sum, count) => sum + count, 0)
    for (const [index, expected] of [0.2, 0.6, 0.2].entries()) {
      assert.ok(Math.abs(counts[index] / total - expected) < 0.02)
    }
    for (const ratios of [[40, 40, 20], [20, 40, 40], [40, 20, 40], [20, 20, 60]]) {
      const sample = new CraftLiquid(ratios)
      const pixels = new Uint8ClampedArray(size * size * 4)
      sample.render(pixels, colors)
      const portions = [0, 0, 0]
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if (Math.hypot(x - (size - 1) / 2, y - (size - 1) / 2) > size * 0.46) continue
          const index = (y * size + x) * 4
          portions[pixels[index] ? 0 : pixels[index + 1] ? 1 : 2] += 1
        }
      }
      for (let i = 0; i < 3; i += 1) {
        assert.ok(Math.abs(portions[i] / total - ratios[i] / 100) < 0.02, `${ratios} reflects material ${i}`)
      }
      for (let i = 0; i < 3; i += 1) {
        for (let j = i + 1; j < 3; j += 1) {
          if (ratios[i] === ratios[j]) assert.ok(Math.abs(portions[i] - portions[j]) / total < 0.02)
        }
      }
    }
    const equal = new CraftLiquid([100 / 3, 100 / 3, 100 / 3])
    const equalPixels = new Uint8ClampedArray(size * size * 4)
    equal.render(equalPixels, colors)
    const equalCounts = [0, 0, 0]
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (Math.hypot(x - (size - 1) / 2, y - (size - 1) / 2) > size * 0.46) continue
        const index = (y * size + x) * 4
        equalCounts[equalPixels[index] ? 0 : equalPixels[index + 1] ? 1 : 2] += 1
      }
    }
    for (const count of equalCounts) assert.ok(Math.abs(count / total - 1 / 3) < 0.02)
    for (let frame = 0; frame < 60; frame += 1) liquid.step(1 / 60, 1.65)
    assert.deepEqual(render(), initial, 'stationary liquid does not mix on a timer')

    liquid.stir(0.35, 0.48, 0.55, 0.48, 0.2, 1)
    for (let frame = 0; frame < 30; frame += 1) {
      liquid.step(1 / 60, 1.65)
      if (frame < 3) {
        const pixels = render()
        for (let cell = 0; cell < size * size; cell += 1) {
          const sum = pixels[cell * 4] + pixels[cell * 4 + 1] + pixels[cell * 4 + 2]
          assert.ok(Math.abs(sum - 255) <= 2, `edge color remains filled on frame ${frame}, cell ${cell}`)
        }
      }
    }
    const stirred = render()
    assert.ok(liquid.getMixPercentage() > 0 && liquid.getMixPercentage() < 100, 'local mixing is partial')
    assert.notDeepEqual(stirred, initial)
    const farPixel = (Math.floor(size * 0.8) * size + Math.floor(size * 0.5)) * 4
    assert.deepEqual(stirred.slice(farPixel, farPixel + 3), initial.slice(farPixel, farPixel + 3), 'distant color does not change all at once')
    assert.ok(stirred.some((value, index) => index % 4 !== 3 && value > 0 && value < 255), 'moving boundaries blend')

    for (let frame = 0; frame < 900; frame += 1) liquid.step(1 / 60, 1.65)
    const rested = render()
    const restedMix = liquid.getMixPercentage()
    for (let frame = 0; frame < 60; frame += 1) liquid.step(1 / 60, 1.65)
    assert.deepEqual(render(), rested, 'mixture stops changing once the flow has settled')
    assert.equal(liquid.getMixPercentage(), restedMix, 'mix percentage remains stable when rested')
    assert.notDeepEqual(rested, initial, 'mixed colors remain after resting')
    liquid.stir(0.55, 0.48, 0.35, 0.48, 0.2, 1)
    liquid.step(1 / 60, 1.65)
    assert.notDeepEqual(render(), initial, 'reversing direction continues from the existing mixture')

    const inertia = new CraftLiquid([20, 20, 60])
    const center = (Math.round((size - 1) / 2) * size + Math.round((size - 1) / 2)) * 2
    inertia.stir(0.4, 0.5, 0.5, 0.5, 0.1, 1)
    assert.ok(inertia.velocity[center] > 0)
    inertia.stir(0.5, 0.5, 0.495, 0.5, 0.005, 1)
    assert.ok(inertia.velocity[center] > 0, 'a brief reversal does not instantly reverse the flow')
    for (let count = 0; count < 10; count += 1) inertia.stir(0.5, 0.5, 0.495, 0.5, 0.005, 1)
    assert.ok(inertia.velocity[center] < 0, 'continued movement eventually reverses the flow')

    const uniform = new CraftLiquid([20, 60, 20])
    for (let cell = 0; cell < size * size; cell += 1) {
      uniform.dye[cell * 3] = 0.2
      uniform.dye[cell * 3 + 1] = 0.6
      uniform.dye[cell * 3 + 2] = 0.2
    }
    assert.ok(uniform.getMixPercentage() > 99.999, 'uniform material distribution is 100% mixed')
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size / 2; x += 1) {
        const index = (y * size + x) * 3
        uniform.dye[index] = 1
        uniform.dye[index + 1] = 0
        uniform.dye[index + 2] = 0
      }
    }
    assert.ok(Math.abs(uniform.getMixPercentage() - 51.85185) < 0.001, 'partial mixture uses the measured composition')
    assert.equal(new CraftLiquid([40, 30, 30]).getMixPercentage(), 0, 'a new recipe resets mixing')

    const stirredToCompletion = new CraftLiquid([40, 30, 30])
    let earlyMix = 0
    for (let frame = 0; frame < 900 && (frame <= 179 || !canFinishMix(stirredToCompletion.getMixPercentage())); frame += 1) {
      const angle = frame * 0.12
      const radius = 0.1 + 0.3 * ((Math.sin(frame * 0.009) + 1) / 2)
      stirredToCompletion.stir(
        0.5 + radius * Math.cos(angle), 0.5 + radius * Math.sin(angle),
        0.5 + radius * Math.cos(angle + 0.12), 0.5 + radius * Math.sin(angle + 0.12),
        1 / 30, 1,
      )
      stirredToCompletion.step(1 / 30, 1.65)
      if (frame === 89) {
        earlyMix = stirredToCompletion.getMixPercentage()
        assert.ok(earlyMix > 0 && earlyMix < 12, 'early stirring retains distinct material colors')
      }
      if (frame === 179) {
        assert.ok(stirredToCompletion.getMixPercentage() > earlyMix + 4, 'repeated stirring gradually blends the colors')
      }
    }
    assert.ok(canFinishMix(stirredToCompletion.getMixPercentage()), 'normal stirring can reach the completion threshold')
  } finally {
    await vite.close()
  }
})

test('a drag pulls a narrow color ribbon in the direction of travel', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const liquid = new CraftLiquid([40, 30, 30])
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const index = (y * size + x) * 3
        liquid.dye[index] = x < size * 0.42 ? 1 : 0
        liquid.dye[index + 1] = 1 - liquid.dye[index]
        liquid.dye[index + 2] = 0
      }
    }
    for (let frame = 0; frame < 18; frame += 1) {
      const x = 0.32 + frame * 0.014
      liquid.stir(x, 0.5, x + 0.014, 0.5, 1 / 60, 1)
      liquid.step(1 / 60, 1.65)
    }
    const colorAt = (x, y) => liquid.dye[(Math.round(y * (size - 1)) * size + Math.round(x * (size - 1))) * 3]
    assert.ok(colorAt(0.52, 0.5) > 0.9, 'the original color travels far in the drag direction')
    assert.ok(colorAt(0.52, 0.7) < 0.05, 'the color does not spread across the distant liquid')
    assert.ok(liquid.getMixPercentage() < 5, 'a single pass preserves a readable boundary')
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (Math.hypot(x - (size - 1) / 2, y - (size - 1) / 2) > (size - 1) / 2 - 1) continue
        const index = (y * size + x) * 3
        const channels = liquid.dye.slice(index, index + 3)
        assert.ok(channels.every(value => value >= 0 && value <= 1))
        assert.ok(Math.abs(channels.reduce((sum, value) => sum + value, 0) - 1) < 1e-5)
      }
    }
  } finally {
    await vite.close()
  }
})

test('color-preserving sheen moves independently of mixing calculations', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const liquid = new CraftLiquid([40, 30, 30])
    const base = new Uint8ClampedArray(size * size * 4)
    const display = new Uint8ClampedArray(base.length)
    const colors = [[201, 124, 158], [115, 155, 210], [118, 169, 111]]
    liquid.render(base, colors)
    const before = base.slice()
    liquid.renderWithSheen(base, display)
    const pixelAt = (fraction, within) => {
      const start = [0, 0.4, 0.7][fraction]
      const span = [0.4, 0.3, 0.3][fraction]
      const angle = (start + span * within) * Math.PI * 2 - Math.PI
      const x = Math.round((size - 1) * (0.5 + 0.32 * Math.cos(angle)))
      const y = Math.round((size - 1) * (0.5 + 0.32 * Math.sin(angle)))
      return (y * size + x) * 4
    }
    for (let material = 0; material < 3; material += 1) {
      const edge = pixelAt(material, 0.05)
      const middle = pixelAt(material, 0.5)
      assert.deepEqual([...base.slice(edge, edge + 3)], colors[material])
      assert.deepEqual([...base.slice(middle, middle + 3)], colors[material])
      assert.ok(display[middle] - base[middle] > display[edge] - base[edge] + 15, 'each material has a visible brightness gradient')
      for (let channel = 0; channel < 3; channel += 1) {
        assert.ok(Math.abs(display[middle + channel] / base[middle + channel] - display[middle] / base[middle]) < 0.015, 'sheen preserves the material hue')
      }
    }
    assert.deepEqual(base, before, 'sheen rendering leaves material colors untouched')
    assert.equal(liquid.getMixPercentage(), 0)
    const initialSheen = liquid.sheen.slice()
    liquid.stir(0.35, 0.5, 0.6, 0.5, 0.1, 1)
    liquid.step(1 / 30, 1.65)
    assert.notDeepEqual(liquid.sheen, initialSheen, 'sheen moves with the liquid')
    const mix = liquid.getMixPercentage()
    liquid.render(base, colors)
    const stirred = base.slice()
    liquid.renderWithSheen(base, display)
    assert.deepEqual(base, stirred)
    assert.equal(liquid.getMixPercentage(), mix, 'visual shading does not change mixing')
    for (let cell = 0; cell < size * size; cell += 1) {
      liquid.dye[cell * 3] = 1 / 3
      liquid.dye[cell * 3 + 1] = 1 / 3
      liquid.dye[cell * 3 + 2] = 1 / 3
      liquid.sheen[cell] = 0.58
    }
    liquid.render(base, colors)
    liquid.renderWithSheen(base, display)
    const center = (Math.floor(size / 2) * size + Math.floor(size / 2)) * 4
    assert.ok(display[center] - base[center] < 10, 'a uniform mixture retains only a weak sheen')
    for (let channel = 0; channel < 3; channel += 1) {
      assert.ok(Math.abs(display[center + channel] / base[center + channel] - display[center] / base[center]) < 0.015, 'mixed color retains its hue')
    }
  } finally {
    await vite.close()
  }
})

test('mist follows the liquid and only changes its rendered appearance', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const liquid = new CraftLiquid([40, 30, 30])
    const reference = new CraftLiquid([40, 30, 30])
    const pixels = new Uint8ClampedArray(size * size * 4)
    liquid.render(pixels, [[100, 145, 210], [180, 110, 190], [220, 130, 170]])
    const before = pixels.slice()
    const mix = liquid.getMixPercentage()
    liquid.renderWithMist(pixels)
    const differences = []
    for (let cell = 0; cell < size * size; cell += 1) {
      differences.push(pixels[cell * 4] - before[cell * 4])
      assert.equal(pixels[cell * 4 + 3], before[cell * 4 + 3])
    }
    assert.ok(Math.max(...differences) >= 10, 'visible soft wisps lighten the colors')
    assert.ok(differences.some(value => value === 0), 'the mist does not cover the whole surface')
    assert.equal(liquid.getMixPercentage(), mix)
    let sharpestCenterEdge = 0
    for (let y = 1; y < size - 1; y += 1) for (let x = 1; x < size - 1; x += 1) {
      if (Math.hypot(x - size / 2, y - size / 2) > size * 0.25) continue
      const cell = y * size + x
      sharpestCenterEdge = Math.max(sharpestCenterEdge, Math.hypot(
        liquid.mist[cell + 1] - liquid.mist[cell],
        liquid.mist[cell + size] - liquid.mist[cell],
      ))
    }
    assert.ok(sharpestCenterEdge < 0.2, 'central wisps have soft transitions rather than sharp ripples')
    for (const [x, y, previous] of [
      [30, 15, 0.0000114], [56, 15, 0.0694142], [80, 15, 0.2885583],
      [30, 96, 0.5983410], [56, 96, 0.6014795], [80, 96, 0.1798609],
    ]) {
      assert.ok(Math.abs(liquid.mist[y * size + x] - previous) < 0.000001, 'upper and lower wisps retain their previous appearance')
    }
    const initialMist = liquid.mist.slice()
    for (const sample of [liquid, reference]) {
      sample.stir(0.35, 0.48, 0.6, 0.48, 0.2, 0.7)
      for (let frame = 0; frame < 20; frame += 1) sample.step(1 / 60, 1.65)
    }
    assert.notDeepEqual(liquid.mist, initialMist, 'wisps move with the fluid')
    assert.deepEqual(liquid.dye, reference.dye, 'mist does not change the underlying colors')
    assert.equal(liquid.getMixPercentage(), reference.getMixPercentage())
  } finally {
    await vite.close()
  }
})

test('wisps remain visible after extended stirring and stay still once rested', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const { evaluateSocketBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const ids = ['wind', 'magic', 'ether']
    const board = evaluateSocketBoard([
      { materialId: 'wind', anchor: [0, 0], turns: 0 },
      { materialId: 'magic', anchor: [1, 0], turns: 0 },
      { materialId: 'ether', anchor: [0, 2], turns: 0 },
    ], 'wind')
    const liquid = new CraftLiquid([40, 30, 30], board, ids)
    const range = () => {
      const values = []
      for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
        if (Math.hypot(x - size / 2, y - size / 2) < size * 0.35) values.push(liquid.mist[y * size + x])
      }
      values.sort((a, b) => a - b)
      const low = values[Math.floor(values.length * 0.1)]
      const high = values[Math.floor(values.length * 0.9)]
      return { high, contrast: high - low }
    }
    const initial = range()
    for (let frame = 0; frame < 1800; frame += 1) {
      const angle = frame * 0.12
      const radius = 0.1 + 0.24 * (Math.sin(frame * 0.009) + 1) / 2
      liquid.stir(
        0.5 + radius * Math.cos(angle), 0.5 + radius * Math.sin(angle),
        0.5 + radius * Math.cos(angle + 0.12), 0.5 + radius * Math.sin(angle + 0.12),
        1 / 30, 0.7,
      )
      liquid.step(1 / 30, 1.65)
    }
    const stirred = range()
    assert.ok(stirred.high >= initial.high * 0.5, 'bright wisps remain after a minute of stirring')
    assert.ok(stirred.contrast >= initial.contrast * 0.4, 'the wisps do not fade into a uniform haze')
    const mix = liquid.getMixPercentage()
    const pixels = new Uint8ClampedArray(size * size * 4).fill(100)
    liquid.renderWithMist(pixels)
    assert.equal(liquid.getMixPercentage(), mix, 'rendering does not change mixing')
    for (let frame = 0; frame < 600; frame += 1) liquid.step(1 / 30, 1.65)
    const rested = liquid.mist.slice()
    for (let frame = 0; frame < 30; frame += 1) liquid.step(1 / 30, 1.65)
    assert.deepEqual(liquid.mist, rested, 'wisps stop when the liquid settles')
  } finally {
    await vite.close()
  }
})

test('advection retains clearer boundaries than the previous interpolation', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const improved = new CraftLiquid([40, 30, 30])
    const previous = new CraftLiquid([40, 30, 30])
    const firstOrder = new Float32Array(size * size * 3)
    for (let frame = 0; frame < 120; frame += 1) {
      const angle = frame * 0.12
      const radius = 0.1 + 0.3 * ((Math.sin(frame * 0.009) + 1) / 2)
      const fromX = 0.5 + radius * Math.cos(angle)
      const fromY = 0.5 + radius * Math.sin(angle)
      const toX = 0.5 + radius * Math.cos(angle + 0.12)
      const toY = 0.5 + radius * Math.sin(angle + 0.12)
      improved.stir(fromX, fromY, toX, toY, 1 / 30, 1)
      previous.stir(fromX, fromY, toX, toY, 1 / 30, 1)
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if (Math.hypot(x - (size - 1) / 2, y - (size - 1) / 2) > (size - 1) / 2 - 1) continue
          const cell = y * size + x
          const sourceX = x - previous.velocity[cell * 2] / 30
          const sourceY = y - previous.velocity[cell * 2 + 1] / 30
          for (let channel = 0; channel < 3; channel += 1) {
            firstOrder[cell * 3 + channel] = previous.sample(previous.dye, 3, sourceX, sourceY, channel)
          }
        }
      }
      improved.step(1 / 30, 1.65)
      previous.step(1 / 30, 1.65)
      previous.dye.set(firstOrder)
    }
    assert.ok(
      improved.getMixPercentage() < previous.getMixPercentage() * 0.9,
      'the same motion produces at least 10% less early blending than first-order interpolation',
    )
  } finally {
    await vite.close()
  }
})

test('stirring ripples expand smoothly and fade without restarting', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getRippleFrame } = await vite.ssrLoadModule('/src/lib/craftRipple.ts')
    const ripple = { x: 0.5, y: 0.5, age: 0, strength: 0.8 }
    const start = getRippleFrame(ripple, 20, 20)
    const early = getRippleFrame({ ...ripple, age: 0.15 }, 20, 20)
    const later = getRippleFrame({ ...ripple, age: 0.8 }, 20, 20)
    const end = getRippleFrame({ ...ripple, age: 2 }, 20, 20)
    assert.equal(start.opacity, 0)
    assert.ok(early.opacity > later.opacity && later.opacity > 0)
    assert.ok(start.radius < early.radius && early.radius < later.radius)
    assert.equal(end.opacity, 0)
    assert.equal(end.progress, 1)
    assert.ok(getRippleFrame({ ...ripple, age: 0.8 }, 20, 60).opacity > getRippleFrame({ ...ripple, age: 0.8 }, 60, 20).opacity)
  } finally {
    await vite.close()
  }
})

test('gold particles follow liquid flow without changing the mixture', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const { createGlitterParticles, moveGlitterParticle } = await vite.ssrLoadModule('/src/lib/craftGlitter.ts')
    const particles = createGlitterParticles()
    assert.equal(particles.length, 360)
    assert.deepEqual(particles, createGlitterParticles(), 'particles are stable across renders')
    assert.ok(particles.every(particle => Math.hypot(particle.x - 0.5, particle.y - 0.5) <= 0.47))
    const liquid = new CraftLiquid([40, 30, 30])
    const particle = { x: 0.5, y: 0.5, size: 1, phase: 0 }
    moveGlitterParticle(particle, liquid, 0.04)
    assert.equal(particle.x, 0.5, 'particles remain still when the liquid rests')
    liquid.stir(0.4, 0.5, 0.5, 0.5, 0.1, 1)
    moveGlitterParticle(particle, liquid, 0.04)
    assert.ok(particle.x > 0.5, 'particles move with the local flow')
    assert.equal(liquid.getMixPercentage(), 0, 'particles do not affect mixing or crafting')
  } finally {
    await vite.close()
  }
})

test('water reflections follow moving color boundaries and fade without changing the liquid', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const { getRibbonReflections, getStirReflectionStrength } = await vite.ssrLoadModule('/src/lib/craftReflection.ts')
    const { createGlitterParticles } = await vite.ssrLoadModule('/src/lib/craftGlitter.ts')
    const particles = createGlitterParticles(160)
    const liquid = new CraftLiquid([40, 30, 30])
    const pixels = new Uint8ClampedArray(size * size * 4)
    liquid.render(pixels, [[220, 40, 40], [40, 200, 60], [40, 60, 220]])
    const original = pixels.slice()
    assert.deepEqual(getRibbonReflections(liquid, pixels, particles), [], 'still liquid has no moving ribbon highlights')
    liquid.stir(0.35, 0.5, 0.55, 0.5, 0.1, 1)
    const mixBefore = liquid.getMixPercentage()
    const samples = getRibbonReflections(liquid, pixels, particles)
    assert.ok(samples.length > 0, 'moving color boundaries produce highlights')
    assert.ok(samples.every(({ x, y }) => Math.hypot(x - 0.5, y - 0.5) <= 0.46))
    assert.deepEqual(pixels, original, 'reflection sampling does not alter rendered colors')
    assert.equal(liquid.getMixPercentage(), mixBefore, 'reflection sampling does not alter mixing')
    assert.equal(getStirReflectionStrength(0), 1)
    assert.ok(getStirReflectionStrength(500) < 1 && getStirReflectionStrength(500) > getStirReflectionStrength(1000))
    assert.ok(getStirReflectionStrength(3000) < 0.01, 'stirring highlights fade after release')
    pixels.fill(120)
    assert.deepEqual(getRibbonReflections(liquid, pixels, particles), [], 'uniform color has no artificial ribbon boundaries')
  } finally {
    await vite.close()
  }
})
