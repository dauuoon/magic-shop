import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('scores distinct orthogonal connections between complete rune pieces', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getRuneConnectionScore } = await vite.ssrLoadModule('/src/lib/runeConnectionScore.ts')
    const { evaluateMarkedBoard, evaluateSocketBoard, evaluateRuneBoard } = await vite.ssrLoadModule('/src/lib/runeBoard.ts')
    const piece = (materialId, x, y, turns = 0) => ({ materialId, anchor: [x, y], turns })
    const mark = { position: [0, 0], effect: 'ward' }

    // Two cells of the corner touch magic, but that is still only one piece-to-piece edge.
    const oneEdge = evaluateMarkedBoard([piece('wind', 0, 0), piece('magic', 1, 0), piece('ether', 2, 2)], 'wind', mark)
    const before = structuredClone(oneEdge)
    assert.equal(getRuneConnectionScore(oneEdge), 1)
    assert.deepEqual(oneEdge, before)

    // A chain connects all three even when its endpoints do not touch.
    const chain = evaluateMarkedBoard([piece('wind', 0, 0), piece('magic', 2, 1), piece('ether', 2, 2)], 'wind', mark)
    assert.equal(getRuneConnectionScore(chain), 2)
    // Both singleton pieces can instead connect through the leader.
    const line = evaluateMarkedBoard([piece('wind', 0, 0), piece('magic', 0, 1), piece('ether', 2, 1)], 'wind', mark, 'line')
    assert.equal(getRuneConnectionScore(line), 2)
    const triangle = evaluateRuneBoard([piece('moon', 0, 0), piece('flower', 0, 1), piece('soil', 1, 1)], 'free')
    assert.equal(getRuneConnectionScore(triangle), 2)
    // Rotated line and the version 5 representation use the same geometry.
    const rotated = evaluateMarkedBoard([piece('wind', 2, 0, 1), piece('magic', 1, 0), piece('ether', 0, 0)], 'wind', mark, 'line', [[2, 0], [2, 1], [2, 2], [1, 0], [0, 0], [0, 1]])
    assert.equal(getRuneConnectionScore(rotated), 2)
    assert.equal(getRuneConnectionScore({ ...rotated, version: 6, size: 4, ornament: 'butterfly' }), 2)

    // A piece's own adjacent cells and diagonal contacts do not count.
    const disconnected = evaluateRuneBoard([piece('moon', 0, 0), piece('flower', 2, 1), piece('soil', 0, 3)], 'free')
    assert.equal(getRuneConnectionScore(disconnected), 0)
    assert.equal(getRuneConnectionScore(evaluateSocketBoard([piece('wind', 0, 0), piece('magic', 1, 0), piece('ether', 2, 2)], 'wind')), 1)
    const oldMarked = { ...oneEdge, version: 3 }
    delete oldMarked.leaderShape
    assert.equal(getRuneConnectionScore(oldMarked), 1)
    assert.equal(getRuneConnectionScore(evaluateRuneBoard([piece('moon', 0, 0), piece('flower', 2, 0), piece('soil', 3, 0)], 'free')), 2)
  } finally {
    await vite.close()
  }
})

test('scores partial placements and returns zero for unusable board data', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getRuneConnectionScore } = await vite.ssrLoadModule('/src/lib/runeConnectionScore.ts')
    const placements = [
      { materialId: 'wind', anchor: [0, 0], turns: 0 },
      { materialId: 'magic', anchor: [1, 0], turns: 0 },
      { materialId: 'ether', anchor: [2, 2], turns: 0 },
    ]
    const board = { version: 4, size: 3, leaderId: 'wind', leaderShape: 'corner', placements }
    const unusable = [
      undefined, null, {}, { size: 3, placements: [] },
      { ...board, version: 99 },
      { ...board, leaderId: 'missing' },
      { ...board, leaderShape: undefined },
      { ...board, placements: [placements[0], placements[1], placements[1]] },
      { ...board, placements: [placements[0], placements[1], { ...placements[2], anchor: [0, 0] }] },
      { ...board, placements: [placements[0], placements[1], { ...placements[2], anchor: [3, 0] }] },
      { ...board, placements: [placements[0], placements[1], { ...placements[2], turns: Infinity }] },
      { size: 3, placements: [{ ...placements[0], materialId: '__proto__' }, placements[1], placements[2]] },
    ]
    for (const value of unusable) assert.equal(getRuneConnectionScore(value), 0)
    assert.equal(getRuneConnectionScore({ ...board, placements: placements.slice(0, 2) }), 1)
  } finally {
    await vite.close()
  }
})

test('detects only newly connected pieces, including multiple contacts and rotated leaders', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getNewRuneConnections } = await vite.ssrLoadModule('/src/lib/runeConnectionScore.ts')
    const piece = (materialId, x, y, turns = 0) => ({ materialId, anchor: [x, y], turns })
    const neighbors = [piece('magic', 0, 0), piece('ether', 2, 0)]
    const middle = piece('soil', 1, 0)
    assert.deepEqual(getNewRuneConnections(neighbors, middle, 'wind', 'corner'), ['magic', 'ether'])
    assert.deepEqual(getNewRuneConnections([...neighbors, middle], piece('soil', 0, 1), 'wind', 'corner'), [])
    assert.deepEqual(getNewRuneConnections([neighbors[0]], piece('soil', 1, 1), 'wind', 'corner'), [])
    assert.deepEqual(getNewRuneConnections([neighbors[0]], piece('soil', 1, 0), 'wind', 'corner'), ['magic'])

    const leader = piece('wind', 0, 0)
    assert.deepEqual(getNewRuneConnections([leader, piece('magic', 1, 2)], piece('wind', 0, 0, 1), 'wind', 'line'), ['magic'])
  } finally {
    await vite.close()
  }
})
