import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const allRuneCells = Array.from({ length: 9 }, (_, index) => [index % 3, Math.floor(index / 3)])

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

test('release lets color coast briefly while the mix stays fixed, including after resuming', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const ids = ['wind', 'magic', 'ether']
    const board = {
      version: 3, size: 3, leaderId: 'wind', mark: { effect: 'ward', position: [0, 0] },
      placements: [
        { materialId: 'wind', anchor: [0, 0], turns: 0 },
        { materialId: 'magic', anchor: [2, 0], turns: 0 },
        { materialId: 'ether', anchor: [2, 1], turns: 0 },
      ], effects: ['ward'], paths: [],
    }
    const colors = [[255, 0, 0], [0, 255, 0], [0, 0, 255]]
    for (const liquid of [new CraftLiquid([40, 30, 30]), new CraftLiquid([40, 30, 30], board, ids)]) {
      liquid.stir(0.35, 0.48, 0.6, 0.48, 0.2, 0.7)
      liquid.step(0.04, 1.65)
      liquid.release()
      const mix = liquid.getMixPercentage()
      const before = new Uint8ClampedArray(size * size * 4)
      liquid.render(before, colors)
      const initialSpeed = Math.hypot(...liquid.getVelocityAt(0.5, 0.48))
      for (let frame = 0; frame < 10; frame++) {
        liquid.coast(1 / 60, 1.65)
        assert.equal(liquid.getMixPercentage(), mix)
      }
      const after = new Uint8ClampedArray(before.length)
      liquid.render(after, colors)
      assert.notDeepEqual(after, before, 'color continues moving after release')
      assert.ok(Math.hypot(...liquid.getVelocityAt(0.5, 0.48)) < initialSpeed, 'flow slows down')
      for (let frame = 0; frame < 60; frame++) liquid.coast(1 / 60, 1.65)
      const settled = new Uint8ClampedArray(before.length)
      liquid.render(settled, colors)
      assert.equal(liquid.coast(1 / 60, 1.65), false)
      const still = new Uint8ClampedArray(before.length)
      liquid.render(still, colors)
      assert.deepEqual(still, settled)
      assert.deepEqual(liquid.getVelocityAt(0.5, 0.48), [0, 0])
      assert.equal(liquid.getMixPercentage(), mix)
      liquid.stir(0.6, 0.48, 0.35, 0.48, 0.2, 0.7)
      assert.ok(Math.abs(liquid.getMixPercentage() - mix) < 1e-8, 'starting another drag does not jump the meter')
      assert.equal(liquid.step(0.04, 1.65), true)
      assert.ok(liquid.getMixPercentage() >= mix)
    }
  } finally {
    await vite.close()
  }
})

test('a short straight stir visibly advances mixing even when the initial pigments separate', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid, getMixTenths } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const ids = ['flower', 'leaf', 'soil']
    const board = {
      version: 3, size: 3, leaderId: 'flower', mark: { effect: 'ward', position: [0, 0] },
      placements: [
        { materialId: 'flower', anchor: [0, 0], turns: 0 },
        { materialId: 'leaf', anchor: [2, 0], turns: 0 },
        { materialId: 'soil', anchor: [2, 1], turns: 0 },
      ], effects: ['ward'], paths: [],
    }
    for (const y of [0.35, 0.5, 0.65]) {
      const liquid = new CraftLiquid([40, 30, 30], board, ids)
      liquid.stir(0.35, y, 0.43, y, 0.1, 0.7)
      assert.equal(liquid.step(0.04, 1.65), true)
      const mix = liquid.getMixPercentage()
      assert.ok(getMixTenths(mix) > 0, `straight drag at y=${y} must leave 0.0%`)
      liquid.stop()
      assert.equal(liquid.step(0.04, 1.65), false)
      assert.equal(liquid.getMixPercentage(), mix)
    }
  } finally {
    await vite.close()
  }
})

test('gentle stirring increases mixing more slowly and permits fine adjustments', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const ids = ['wind', 'magic', 'ether']
    const board = {
      version: 3, size: 3, leaderId: 'wind', mark: { effect: 'ward', position: [0, 0] },
      placements: [
        { materialId: 'wind', anchor: [0, 0], turns: 0 },
        { materialId: 'magic', anchor: [2, 0], turns: 0 },
        { materialId: 'ether', anchor: [2, 1], turns: 0 },
      ], effects: ['ward'], paths: [],
    }
    const run = (angularSpeed) => {
      const liquid = new CraftLiquid([40, 30, 30], board, ids)
      let largestStep = 0
      for (let frame = 0; frame < 120; frame++) {
        const angle = frame * angularSpeed / 60
        const nextAngle = (frame + 1) * angularSpeed / 60
        const before = liquid.getMixPercentage()
        liquid.stir(0.5 + 0.28 * Math.cos(angle), 0.5 + 0.28 * Math.sin(angle), 0.5 + 0.28 * Math.cos(nextAngle), 0.5 + 0.28 * Math.sin(nextAngle), 1 / 60, 0.7)
        liquid.step(1 / 60, 1.65)
        largestStep = Math.max(largestStep, liquid.getMixPercentage() - before)
      }
      return { mix: liquid.getMixPercentage(), largestStep }
    }
    const gentle = run(0.2)
    const fast = run(2)
    assert.ok(gentle.mix > 0 && fast.mix > gentle.mix * 2)
    assert.ok(gentle.largestStep < 0.05)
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

test('nearby drops snap to a valid cell without placing distant or blocked pieces', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { findRuneDropTarget } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    const cells = [
      { point: [0, 0], left: 0, right: 100, top: 0, bottom: 100 },
      { point: [1, 0], left: 106, right: 206, top: 0, bottom: 100 },
    ]
    assert.deepEqual(findRuneDropTarget(-40, 50, cells, () => true), [0, 0])
    assert.deepEqual(findRuneDropTarget(-80, 50, cells, () => true), [0, 0])
    assert.equal(findRuneDropTarget(-86, 50, cells, () => true), null)
    assert.deepEqual(findRuneDropTarget(103, 50, cells, () => true), [0, 0])
    assert.deepEqual(findRuneDropTarget(90, 50, cells, point => point[0] === 1), [1, 0])
    assert.deepEqual(findRuneDropTarget(50, 50, cells, () => false), [0, 0])
    assert.equal(findRuneDropTarget(50, 200, cells, () => true), null)
  } finally {
    await vite.close()
  }
})

test('a multi-cell block can snap using its visible footprint when the pointer is outside the board', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { findRuneDropPlacement } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    const cells = Array.from({ length: 9 }, (_, index) => {
      const x = index % 3, y = Math.floor(index / 3)
      return { point: [x, y], left: x * 106, right: x * 106 + 100, top: y * 106, bottom: y * 106 + 100 }
    })
    const horizontal = [[0, 0], [1, 0], [2, 0]]
    const validRow = ([x, y]) => x === 0 && y === 1
    assert.deepEqual(findRuneDropPlacement(-51, 156, cells, horizontal, [0, 0], 76.32, 76.32, validRow), [0, 1])
    assert.equal(findRuneDropPlacement(-400, 156, cells, horizontal, [0, 0], 76.32, 76.32, validRow), null)
    assert.equal(findRuneDropPlacement(-51, 156, cells, horizontal, [0, 0], 76.32, 76.32, () => false), null)
    const vertical = [[0, 0], [0, 1], [0, 2]]
    assert.deepEqual(findRuneDropPlacement(156, -51, cells, vertical, [0, 0], 76.32, 76.32,
      ([x, y]) => x === 1 && y === 0), [1, 0])
    assert.deepEqual(findRuneDropPlacement(-80, 156, cells, [[0, 0]], [0, 0], 76.32, 76.32, validRow), [0, 1])
    assert.equal(findRuneDropPlacement(-86, 156, cells, [[0, 0]], [0, 0], 76.32, 76.32, validRow), null)
    assert.equal(findRuneDropPlacement(50, 156, cells, [[0, 0]], [0, 0], 76.32, 76.32, () => false), null)
  } finally {
    await vite.close()
  }
})

test('four-wide puzzles require engraving and frame targets with 3/2/1-cell material blocks', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { createRunePuzzle, canPlaceOpenRune, evaluateCraftBoard, getSecondPriorityMaterialId, parseCraftRuneBoard, runeCells } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const { default: RuneBoardScreen } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    const { default: RuneBlock } = await vite.ssrLoadModule('/src/components/RuneBlock.tsx')
    const ids = ['wind', 'magic', 'ether']
    const canCoverTargets = (puzzle, shape, targets) => {
      const points = Array.from({ length: puzzle.size ** 2 }, (_, index) => [index % puzzle.size, Math.floor(index / puzzle.size)])
      for (const anchor of points) for (let turns = 0; turns < 4; turns++) {
        const leader = { materialId: ids[0], anchor, turns }
        if (!canPlaceOpenRune(leader, [], ids[0], shape, puzzle.openCells, puzzle.size, ids[1])) continue
        for (const secondAnchor of puzzle.openCells) for (let secondTurns = 0; secondTurns < 4; secondTurns++) {
          const secondary = { materialId: ids[1], anchor: secondAnchor, turns: secondTurns }
          if (!canPlaceOpenRune(secondary, [leader], ids[0], shape, puzzle.openCells, puzzle.size, ids[1])) continue
          for (const thirdAnchor of puzzle.openCells) {
            const third = { materialId: ids[2], anchor: thirdAnchor, turns: 0 }
            if (!canPlaceOpenRune(third, [leader, secondary], ids[0], shape, puzzle.openCells, puzzle.size, ids[1])) continue
            const occupied = [leader, secondary, third].flatMap(piece => runeCells(piece, ids[0], shape, ids[1]))
            if ([...targets, puzzle.marks[0].position, puzzle.frameMark.position]
              .every(target => occupied.some(point => point.join(',') === target.join(',')))) return true
          }
        }
      }
      return false
    }
    assert.equal(getSecondPriorityMaterialId(ids, [40, 30, 30], ids[0]), ids[1])
    assert.equal(getSecondPriorityMaterialId(ids, [25, 40, 35], ids[1]), ids[2])
    assert.deepEqual(runeCells({ materialId: ids[1], anchor: [1, 1], turns: 1 }, ids[0], 'corner', ids[1]), [[1, 1], [1, 2]])
    const verticalDomino = renderToStaticMarkup(React.createElement(RuneBlock, {
      materialId: ids[1], large: false, double: true, turns: 1,
    }))
    assert.match(verticalDomino, /data-rune-block="double"/)
    assert.match(verticalDomino, /viewBox="0 0 100 200"/)
    for (const shape of ['corner', 'line']) {
      const seen = new Set()
      for (let sample = 0; sample < 100; sample++) {
        for (const roll of [0, 0.4, 0.8]) {
          const randoms = [roll, (sample + 0.5) / 100]
          const puzzle = createRunePuzzle(shape, () => randoms.shift() ?? roll)
          const cells = Array.from({ length: puzzle.size ** 2 }, (_, index) => [index % puzzle.size, Math.floor(index / puzzle.size)])
          seen.add(puzzle.openCells.map(point => point.join(',')).join('|'))
          assert.equal(puzzle.openCells.length, 8)
          assert.equal(new Set(puzzle.openCells.map(point => point.join(','))).size, 8)
          assert.equal(puzzle.marks.length, 1)
          assert.ok(puzzle.frameMark)
          assert.notDeepEqual(puzzle.frameMark.position, puzzle.marks[0].position)
          assert.equal(puzzle.size, 4)
          assert.equal(Boolean(puzzle.ornament), roll < .3 || roll >= .6 && roll < .9)
          if (puzzle.ornament) assert.notDeepEqual(puzzle.ornament.position, puzzle.marks[0].position)
          let solution
          for (const anchor of cells) for (let turns = 0; turns < 4; turns++) {
            const leader = { materialId: ids[0], anchor, turns }
            if (!canPlaceOpenRune(leader, [], ids[0], shape, puzzle.openCells, puzzle.size, ids[1])) continue
            for (const secondAnchor of puzzle.openCells) for (let secondTurns = 0; secondTurns < 4; secondTurns++) {
              const secondary = { materialId: ids[1], anchor: secondAnchor, turns: secondTurns }
              if (!canPlaceOpenRune(secondary, [leader], ids[0], shape, puzzle.openCells, puzzle.size, ids[1])) continue
              for (const thirdAnchor of puzzle.openCells) {
                const third = { materialId: ids[2], anchor: thirdAnchor, turns: 0 }
                const pieces = [leader, secondary, third]
                if (!canPlaceOpenRune(third, pieces.slice(0, 2), ids[0], shape, puzzle.openCells, puzzle.size, ids[1])) continue
                const occupied = pieces.flatMap(piece => runeCells(piece, ids[0], shape, ids[1]))
                if (![puzzle.marks[0].position, puzzle.frameMark.position].every(target =>
                  occupied.some(point => point.join(',') === target.join(',')))) continue
                solution = pieces
                break
              }
              if (solution) break
            }
            if (solution) break
          }
          assert.ok(solution)
          if (sample === 0 && roll === .8) {
            assert.ok(canCoverTargets(puzzle, shape, [puzzle.ornament.position]))
            assert.ok(canCoverTargets(puzzle, shape, [puzzle.powder.position]))
            assert.ok(canCoverTargets(puzzle, shape, [puzzle.ornament.position, puzzle.powder.position]))
          }
          assert.equal(runeCells(solution[0], ids[0], shape, ids[1]).length, 3)
          assert.equal(runeCells(solution[1], ids[0], shape, ids[1]).length, 2)
          assert.equal(runeCells(solution[2], ids[0], shape, ids[1]).length, 1)
          const board = evaluateCraftBoard(solution, ids[0], shape, puzzle, ids[1])
          assert.equal(board.version, 7)
          assert.deepEqual(parseCraftRuneBoard(board, ids, ids[0]), board)
          assert.equal(parseCraftRuneBoard({ ...board, placements: solution.slice(0, 2) }, ids, ids[0]), null)
          const uncovered = puzzle.openCells.find(point => !solution.flatMap(piece => runeCells(piece, ids[0], shape, ids[1]))
            .some(cell => cell.join(',') === point.join(',')) && (!puzzle.ornament || point.join(',') !== puzzle.ornament.position.join(','))
            && (!puzzle.powder || point.join(',') !== puzzle.powder.position.join(','))
            && point.join(',') !== puzzle.marks[0].position.join(','))
          if (uncovered) assert.equal(parseCraftRuneBoard({ ...board, frameMark: { ...board.frameMark, position: uncovered } }, ids, ids[0]), null)
          const blocked = cells.find(point => !puzzle.openCells.some(open => open.join() === point.join()))
          assert.equal(canPlaceOpenRune({ materialId: ids[1], anchor: blocked, turns: 0 }, [], ids[0], shape, puzzle.openCells, puzzle.size, ids[1]), false)
          const markup = renderToStaticMarkup(React.createElement(RuneBoardScreen, {
            materialIds: ids, ratios: [40, 30, 30], modifierId: ids[0], secondaryId: ids[1], leaderShape: shape,
            ...puzzle, initialBoard: board, onBack: () => {}, onContinue: () => {},
          }))
          assert.match(markup, new RegExp(`data-rune-frame="${puzzle.frameMark.frame}"`))
          assert.match(markup, new RegExp(`data-rune-block="double" data-material="${ids[1]}"`))
          assert.doesNotMatch(markup, /data-frame-target|rune-frame-block/)
          assert.doesNotMatch(markup.match(/class="craft-action-button[^"]*"[^>]*>/)?.[0] ?? '', /disabled=""/)
        }
      }
      assert.ok(seen.size > 1)
    }
    for (const [roll, kind] of [[.01, 'butterfly'], [.26, 'feather'], [.51, 'shell'], [.76, 'vine']]) {
      let first = true
      const puzzle = createRunePuzzle('corner', () => {
        if (first) { first = false; return .1 }
        return roll
      })
      assert.equal(puzzle.ornament.kind, kind)
    }
  } finally {
    await vite.close()
  }
})

test('puzzle generation preserves powder probability and amounts alongside guaranteed light effects', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { createRunePuzzle, parseRunePuzzle } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    let powderCount = 0
    for (let i = 0; i < 100; i++) {
      let calls = 0
      const puzzle = createRunePuzzle('corner', () => {
        calls += 1
        return calls === 2 ? (i + .5) / 100 : ((calls * 37) % 97) / 97
      })
      assert.ok(puzzle.ornament)
      if (puzzle.powder) powderCount++
      assert.deepEqual(parseRunePuzzle(puzzle, 'corner'), puzzle)
    }
    assert.equal(powderCount, 60)
    for (const [roll, amount] of [[.01, 10], [.26, 30], [.51, 60], [.76, 90]]) {
      let calls = 0
      const powder = createRunePuzzle('corner', () => {
        calls++
        return calls === 1 ? .4 : calls === 2 ? 0 : roll
      }).powder
      assert.equal(powder.amount, amount)
      assert.equal('type' in powder, false)
    }
  } finally {
    await vite.close()
  }
})

test('powder cells show stars and change to the covered style under a block', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { evaluateCraftBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const { default: RuneBoardScreen } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    const ids = ['flower', 'wind', 'star']
    const puzzle = {
      size: 4, openCells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
      marks: [{ position: [0, 1], effect: 'ward' }], powder: { amount: 30, position: [1, 1], type: 'ripple' },
    }
    const props = { materialIds: ids, ratios: [40, 30, 30], modifierId: ids[0], leaderShape: 'corner',
      ...puzzle, onRemoveBlockedCell() {}, onBack() {}, onContinue() {} }
    const empty = renderToStaticMarkup(React.createElement(RuneBoardScreen, { ...props, initialBoard: null }))
    const board = evaluateCraftBoard([{ materialId: 'flower', anchor: [0, 0], turns: 0 }], ids[0], 'corner', puzzle)
    const covered = renderToStaticMarkup(React.createElement(RuneBoardScreen, { ...props, initialBoard: board }))
    assert.match(empty, /data-rune-powder="30" class="rune-powder "/)
    assert.match(covered, /data-rune-powder="30" class="rune-powder is-covered"/)
    const icon = covered.match(/<svg class="rune-powder-image"[\s\S]*?<\/svg>/)?.[0]
    assert.match(icon, /fill="currentColor"/)
    assert.match(icon, /<path /)
    assert.doesNotMatch(icon, /<circle /)
    assert.match(empty, /class="rune-remove-hint"/)
    assert.match(empty, /가루 30%/)
    assert.match(empty, /<strong>가루 30%<\/strong> 미획득/)
    assert.match(covered, /<strong>가루 30%<\/strong> 획득/)
    assert.doesNotMatch(empty, /사파이어/)
    const { default: StonePowderPainter } = await vite.ssrLoadModule('/src/components/StonePowderPainter.tsx')
    const painter = renderToStaticMarkup(React.createElement(StonePowderPainter, {
      materialIds: ids, modifierMaterialId: ids[0], liquidSnapshot: 'data:image/png;base64,aGVsbG8=',
      runeBoard: board, frame: 'classic', paint: null, capacity: 30, onChange() {}, onDraggingChange() {},
    }))
    for (const name of ['오로라', '실버', '골드', '사파이어', '루비']) assert.match(painter, new RegExp(`aria-label="${name} 가루"`))
  } finally {
    await vite.close()
  }
})

test('powder painter displays its capacity as a percentage', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: StonePowderPainter } = await vite.ssrLoadModule('/src/components/StonePowderPainter.tsx')
    const painter = renderToStaticMarkup(React.createElement(StonePowderPainter, {
      materialIds: ['flower', 'wind', 'star'], modifierMaterialId: 'flower', liquidSnapshot: '',
      frame: 'classic', paint: { type: 'gold', points: [[500, 500]] }, capacity: 20,
      onChange() {}, onDraggingChange() {},
    }))
    assert.match(painter, /남은 가루 18% \/ 획득 20%/)
  } finally { await vite.close() }
})

test('ornaments use the whole footprint but cannot replace the mandatory engraving', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { evaluateCraftBoard, parseCraftRuneBoard, parseRunePuzzle } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const { default: RuneBoardScreen } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    const ids = ['flower', 'wind', 'star']
    const puzzle = {
      size: 4, openCells: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
      marks: [{ position: [0, 1], effect: 'ward' }], ornament: { kind: 'butterfly', position: [1, 1] },
    }
    const piece = (materialId, anchor, turns = 0) => ({ materialId, anchor, turns })
    const both = [piece('flower', [0, 0]), piece('wind', [2, 0]), piece('star', [2, 1])]
    const engravingOnly = [piece('flower', [2, 1], 2), piece('wind', [0, 1]), piece('star', [0, 0])]
    const ornamentOnly = [piece('flower', [2, 1], 2), piece('wind', [1, 1]), piece('star', [0, 0])]
    for (const [placements, effects, ornament] of [[both, ['ward'], 'butterfly'], [engravingOnly, ['ward'], undefined], [ornamentOnly, [], 'butterfly']]) {
      const board = evaluateCraftBoard(placements, ids[0], 'corner', puzzle)
      assert.deepEqual(board.effects, effects)
      assert.equal(board.ornament, ornament)
      const parsed = parseCraftRuneBoard({ ...board, effects: ['glow'], ornament: 'vine' }, ids, ids[0])
      assert.deepEqual(parsed, effects.length ? board : null)
      const markup = renderToStaticMarkup(React.createElement(RuneBoardScreen, {
        materialIds: ids, ratios: [40, 30, 30], modifierId: ids[0], leaderShape: 'corner',
        ...puzzle, initialBoard: board, onBack() {}, onContinue() {},
      }))
      assert.equal(/class="craft-action-button[^"]*"[^>]*disabled|disabled=""[^>]*class="craft-action-button/.test(markup), !effects.length)
      assert.equal(markup.includes('<strong>은빛 나비 장식</strong> 획득'), Boolean(ornament))
      assert.match(markup, /class="rune-message" role="status"><div class="rune-status-line">필수: <strong>보호 각인<\/strong> (?:완료|필요), 틀 없음<\/div><div class="rune-status-line">선택: <strong>은빛 나비 장식<\/strong> (?:획득|미획득), 가루 없음 · 연결 \(\d점\)<\/div>/)
      assert.doesNotMatch(markup, /막힌 칸 터치 ·/)
      assert.equal((markup.match(/data-rune-cell="true"/g) ?? []).length, 16)
    }
    assert.equal(parseRunePuzzle({ ...puzzle, ornament: { ...puzzle.ornament, position: [0, 1] } }, 'corner'), null)
    assert.equal(parseRunePuzzle({ ...puzzle, ornament: { ...puzzle.ornament, kind: '__proto__' } }, 'corner'), null)
    assert.equal(parseRunePuzzle({ ...puzzle, size: 3 }, 'corner'), null)
    assert.equal(parseRunePuzzle({ ...puzzle, marks: [...puzzle.marks, puzzle.marks[0]] }, 'corner'), null)
    const board = evaluateCraftBoard(both, ids[0], 'corner', puzzle)
    assert.equal(parseCraftRuneBoard({ ...board, placements: [...both.slice(0, 2), piece('star', [0, 1])] }, ids, ids[0]), null)
    assert.equal(parseCraftRuneBoard({ ...board, placements: [...both.slice(0, 2), piece('star', [4, 1])] }, ids, ids[0]), null)
  } finally {
    await vite.close()
  }
})

test('all three blocks, engraving, and engraved frame target are required to continue', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: RuneBoardScreen } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    const { evaluateCraftBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const mark = { position: [1, 1], effect: 'stable' }
    const frameMark = { position: [2, 0], frame: 'rounded' }
    const puzzle = { size: 4, openCells: [[0, 0], [0, 1], [1, 1], [2, 0], [3, 0], [3, 1], [0, 2], [1, 2]],
      marks: [mark], frameMark, ornament: null }
    const pieces = [
      { materialId: 'wind', anchor: [0, 0], turns: 0 },
      { materialId: 'magic', anchor: [2, 0], turns: 0 },
      { materialId: 'ether', anchor: [3, 1], turns: 0 },
    ]
    const props = { materialIds: ['wind', 'magic', 'ether'], ratios: [40, 30, 30], modifierId: 'wind', secondaryId: 'magic',
      leaderShape: 'corner', ...puzzle, onBack: () => {}, onContinue: () => {} }
    const render = (placements, nextFrameMark = frameMark) => {
      const nextPuzzle = { ...puzzle, frameMark: nextFrameMark }
      const board = evaluateCraftBoard(placements, 'wind', 'corner', nextPuzzle, 'magic')
      return renderToStaticMarkup(React.createElement(RuneBoardScreen, { ...props, frameMark: nextFrameMark, initialBoard: board }))
    }
    const continueButton = markup => markup.match(/<button[^>]*class="craft-action-button[^"]*"[^>]*>[\s\S]*?<\/button>/)?.[0]
    const covered = render(pieces)
    assert.match(covered, /안정 각인/)
    assert.match(covered, /data-rune-frame="rounded"/)
    assert.match(covered, /data-rune-block="double" data-material="magic"/)
    assert.doesNotMatch(continueButton(covered), /disabled=""/)
    const uncoveredFrame = render(pieces, { ...frameMark, position: [0, 2] })
    assert.match(uncoveredFrame, /<strong>사각형 틀<\/strong> 필요/)
    assert.match(continueButton(uncoveredFrame), /disabled=""/)
    assert.doesNotMatch(uncoveredFrame, /data-frame-target|rune-frame-block/)
    const symbol = markup => markup.match(/<svg class="rune-symbol" data-effect="stable"[^>]*>[\s\S]*?<\/svg>/)?.[0]
      ?.replace(/rune-(shade|mask)-[a-zA-Z0-9]+/g, 'rune-$1')
    assert.ok(symbol(covered))
    const { default: CraftedItemIcon } = await vite.ssrLoadModule('/src/components/CraftedItemIcon.tsx')
    const icon = renderToStaticMarkup(React.createElement(CraftedItemIcon, {
      materialIds: props.materialIds, modifierMaterialId: props.modifierId,
      runeBoard: { effects: ['stable'], paths: [], placements: [], size: 3 },
    }))
    assert.equal(symbol(icon), symbol(covered))
    const incomplete = render(pieces.slice(0, 2))
    assert.match(continueButton(incomplete), /<button[^>]*\sdisabled=""/)
  } finally {
    await vite.close()
  }
})

test('multiple marks preserve one chosen engraving', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { rerollRuneMarks, evaluateMarkedBoard, parseCraftRuneBoard, runeCells, canPlaceOpenRune } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const { default: RuneBoardScreen } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    const originalMarks = [
      { effect: 'glow', position: [0, 0] },
      { effect: 'ward', position: [2, 0] },
      { effect: 'stable', position: [2, 2] },
    ]
    for (const random of [() => 0, () => 0.499, () => 0.999]) {
      const marks = originalMarks
      const rerolled = rerollRuneMarks(marks, random)
      assert.deepEqual(rerolled.map(mark => mark.position), marks.map(mark => mark.position))
      assert.deepEqual(new Set(rerolled.map(mark => mark.effect)), new Set(['glow', 'ward', 'stable']))
      assert.notDeepEqual(rerolled, marks)
    }
    const points = Array.from({ length: 9 }, (_, index) => [index % 3, Math.floor(index / 3)])
    for (let first = 0; first < 7; first++) for (let second = first + 1; second < 8; second++) for (let third = second + 1; third < 9; third++) {
      const positions = [points[first], points[second], points[third]]
      const possible = points.some(anchor => [0, 1, 2, 3].some(turns => {
        const leader = { materialId: 'wind', anchor, turns }
        if (!canPlaceOpenRune(leader, [], 'wind')) return false
        const occupied = runeCells(leader, 'wind').map(point => point.join(','))
        return positions.filter(point => !occupied.includes(point.join(','))).length <= 2
      }))
      assert.ok(possible, `all marks can be covered: ${positions}`)
    }

    const marks = [
      { effect: 'glow', position: [0, 0] },
      { effect: 'ward', position: [2, 0] },
      { effect: 'stable', position: [2, 2] },
    ]
    const pieces = [
      { materialId: 'wind', anchor: [0, 0], turns: 0 },
      { materialId: 'magic', anchor: [2, 0], turns: 0 },
      { materialId: 'ether', anchor: [2, 1], turns: 0 },
    ]
    const props = { materialIds: ['wind', 'magic', 'ether'], ratios: [40, 30, 30], modifierId: 'wind', leaderShape: 'corner', openCells: allRuneCells, marks, onBack: () => {}, onContinue: () => {} }
    const empty = renderToStaticMarkup(React.createElement(RuneBoardScreen, { ...props, initialBoard: null }))
    const wardMark = empty.match(/data-rune-mark="ward"[^>]*>[\s\S]*?<\/span>/)?.[0]
    assert.match(wardMark, /transform="scale\(0\.9\)"/)
    const unselected = renderToStaticMarkup(React.createElement(RuneBoardScreen, {
      ...props, initialBoard: evaluateMarkedBoard(pieces, 'wind', marks[2]),
    }))
    assert.match(unselected, /각인 선택 필요/)
    assert.match(unselected, /aria-label="광채 각인 선택"/)
    assert.match(unselected, /aria-label="보호 각인 선택"/)
    assert.match(unselected, /<button[^>]*disabled=""[^>]*class="craft-action-button/)
    assert.match(unselected, /class="rune-mark is-covered[^"]*is-dimmed"[^>]*data-rune-mark="glow"/)
    assert.match(unselected, /class="rune-mark is-covered[^"]*is-dimmed"[^>]*data-rune-mark="ward"/)
    const selected = evaluateMarkedBoard(pieces, 'wind', marks[1])
    const markup = renderToStaticMarkup(React.createElement(RuneBoardScreen, { ...props, initialBoard: selected }))
    assert.match(markup, /필수: <strong>보호 각인<\/strong> 완료.*연결 \(\d점\)/)
    assert.match(markup, /aria-label="보호 각인 선택" aria-pressed="true"/)
    assert.match(markup, /class="rune-mark is-covered[^"]*is-dimmed"[^>]*data-rune-mark="glow"/)
    assert.match(markup, /class="rune-mark is-covered\s*"[^>]*data-rune-mark="ward"/)
    assert.deepEqual(parseCraftRuneBoard(selected, props.materialIds, 'wind').effects, ['ward'])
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

test('leader shapes rotate, fit the board and preserve legacy soil placements', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { runeCells, canPlaceOpenRune, evaluateMarkedBoard, parseCraftRuneBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const { default: RuneBlock } = await vite.ssrLoadModule('/src/components/RuneBlock.tsx')
    const { default: RuneBoardScreen } = await vite.ssrLoadModule('/src/components/RuneBoardScreen.tsx')
    const ids = ['wind', 'soil', 'star']
    for (const [leader, ratios, shape] of [
      ['wind', [40, 30, 30], 'corner'], ['wind', [40, 30, 30], 'line'],
      ['soil', [30, 40, 30], 'corner'], ['soil', [30, 40, 30], 'line'],
    ]) {
      const screen = renderToStaticMarkup(React.createElement(RuneBoardScreen, {
        materialIds: ids, ratios, modifierId: leader, leaderShape: shape, openCells: allRuneCells, marks: [{ effect: 'ward', position: [0, 0] }],
        initialBoard: null, onBack: () => {}, onContinue: () => {},
      }))
      assert.match(screen, new RegExp(`data-rune-block="large" data-material="${leader}" data-shape="${shape}"`))
      const singles = ids.filter(id => id !== leader)
      const board = evaluateMarkedBoard([
        { materialId: leader, anchor: [0, 0], turns: 0 },
        { materialId: singles[0], anchor: shape === 'line' ? [0, 1] : [2, 0], turns: 0 },
        { materialId: singles[1], anchor: shape === 'line' ? [1, 1] : [2, 1], turns: 0 },
      ], leader, { effect: 'ward', position: [0, 0] }, shape)
      assert.deepEqual(parseCraftRuneBoard(board, ids, leader), board)
    }
    for (const [turns, anchor, expected] of [
      [0, [0, 0], [[0, 0], [1, 0], [2, 0]]],
      [1, [0, 0], [[0, 0], [0, 1], [0, 2]]],
      [2, [2, 0], [[2, 0], [1, 0], [0, 0]]],
      [3, [0, 2], [[0, 2], [0, 1], [0, 0]]],
    ]) {
      const line = { materialId: 'soil', anchor, turns }
      assert.deepEqual(runeCells(line, 'soil', 'line'), expected)
      assert.ok(canPlaceOpenRune(line, [], 'soil', 'line'))
      assert.equal(canPlaceOpenRune({ materialId: 'wind', anchor: expected[1], turns: 0 }, [line], 'soil', 'line'), false)
      const markup = renderToStaticMarkup(React.createElement(RuneBlock, { materialId: 'soil', large: true, turns, leaderShape: 'line' }))
      assert.match(markup, /data-shape="line"/)
      assert.ok(markup.includes(turns % 2 ? 'viewBox="0 0 100 300"' : 'viewBox="0 0 300 100"'))
    }
    assert.equal(canPlaceOpenRune({ materialId: 'soil', anchor: [1, 0], turns: 0 }, [], 'soil', 'line'), false)
    const pieces = [
      { materialId: 'soil', anchor: [0, 0], turns: 0 },
      { materialId: 'wind', anchor: [0, 1], turns: 0 },
      { materialId: 'star', anchor: [1, 1], turns: 0 },
    ]
    const board = evaluateMarkedBoard(pieces, 'soil', { effect: 'ward', position: [1, 0] }, 'line')
    assert.equal(board.leaderShape, 'line')
    assert.deepEqual(parseCraftRuneBoard(board, ids, 'soil'), board)
    assert.equal(parseCraftRuneBoard({ ...board, leaderShape: undefined }, ids, 'soil'), null)
    const legacy = {
      version: 3, size: 3, leaderId: 'soil', mark: { effect: 'ward', position: [1, 1] },
      placements: [pieces[0], { ...pieces[1], anchor: [2, 0] }, { ...pieces[2], anchor: [2, 1] }],
      effects: ['ward'], paths: [],
    }
    assert.deepEqual(parseCraftRuneBoard(legacy, ids, 'soil'), legacy)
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
          materialIds: ids, ratios: [40, 30, 30], modifierId: ids[leader], leaderShape: 'corner', openCells: allRuneCells, marks: [{ effect: 'ward', position: [2, 2] }],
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
      materialIds: ['wind', 'magic', 'ether'], ratios: [40, 30, 30], modifierId: 'wind', leaderShape: 'corner', openCells: allRuneCells, marks: [{ effect: 'glow', position: [2, 2] }],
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

test('stirring retains more leading color with smoother boundaries and the same mixing score', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const ids = ['wind', 'magic', 'ether']
    for (const [ratios, leader] of [[[40, 30, 30], 'wind'], [[40, 40, 20], 'magic'], [[20, 20, 60], 'ether']]) {
      const positions = [[2, 0], [2, 1]]
      const placements = ids.map(materialId => ({
        materialId, anchor: materialId === leader ? [0, 0] : positions.shift(), turns: 0,
      }))
      const board = { version: 3, size: 3, leaderId: leader, placements, paths: [], effects: [] }
      const liquid = new CraftLiquid(ratios, board, ids)
      const previous = new CraftLiquid(ratios, board, ids)
      previous.dyeMotionScale = 1
      previous.dyeCorrection = 0.65
      previous.leaderChannel = -1
      const render = sample => {
        const pixels = new Uint8ClampedArray(size * size * 4)
        sample.render(pixels, [[255, 0, 0], [0, 255, 0], [0, 0, 255]])
        return pixels
      }
      assert.deepEqual(render(liquid), render(previous), 'initial colors remain unchanged')
      for (let frame = 0; frame < 240; frame += 1) {
        const angle = frame * 0.12
        const radius = 0.1 + 0.3 * ((Math.sin(frame * 0.009) + 1) / 2)
        const points = [
          0.5 + radius * Math.cos(angle), 0.5 + radius * Math.sin(angle),
          0.5 + radius * Math.cos(angle + 0.12), 0.5 + radius * Math.sin(angle + 0.12),
        ]
        for (const sample of [liquid, previous]) {
          sample.stir(...points, 1 / 30, 0.7)
          sample.step(1 / 30, 1.65)
        }
      }
      assert.equal(liquid.getMixPercentage(), previous.getMixPercentage())
      const leaderChannel = ids.indexOf(leader)
      const stats = sample => {
        const pixels = render(sample)
        let sum = 0, distinct = 0, variation = 0, count = 0
        for (let y = 1; y < size - 1; y += 1) for (let x = 1; x < size - 1; x += 1) {
          if (Math.hypot(x - (size - 1) / 2, y - (size - 1) / 2) > (size - 1) / 2 - 3) continue
          const value = pixels[(y * size + x) * 4 + leaderChannel] / 255
          sum += value
          if (value > 0.6) distinct += 1
          variation += Math.abs(value - pixels[(y * size + x + 1) * 4 + leaderChannel] / 255)
          variation += Math.abs(value - pixels[((y + 1) * size + x) * 4 + leaderChannel] / 255)
          count += 1
        }
        return { mean: sum / count, distinct: distinct / count, variation: variation / count }
      }
      const current = stats(liquid)
      const old = stats(previous)
      assert.ok(current.mean > old.mean + 0.02, `${leader} retains a stronger visible presence`)
      assert.ok(current.distinct > old.distinct * 1.05, `${leader} covers a larger distinct area`)
      assert.ok(current.variation < old.variation * 0.75, 'color boundaries have less fine noise')
    }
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
    assert.ok(pixels.some((value, index) => index % 4 !== 3 && value > 0 && value < 255))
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
    const { getGoalApproachStrength, getRibbonReflections, getStirReflectionStrength } = await vite.ssrLoadModule('/src/lib/craftReflection.ts')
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
    assert.equal(getGoalApproachStrength(240, 500, 60), 0)
    assert.equal(getGoalApproachStrength(340, 500, 60), 0.5)
    assert.equal(getGoalApproachStrength(440, 500, 60), 1)
    assert.equal(getGoalApproachStrength(660, 500, 60), 0.5)
    pixels.fill(120)
    assert.deepEqual(getRibbonReflections(liquid, pixels, particles), [], 'uniform color has no artificial ribbon boundaries')
  } finally {
    await vite.close()
  }
})
