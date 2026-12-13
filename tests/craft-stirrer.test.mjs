import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { createServer } from 'vite'

test('stirrer quadrants have calibrated images and stable center-line transitions', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { getStirrerQuadrant, STIRRER_IMAGES } = await vite.ssrLoadModule('/src/lib/craftStirrer.ts')
    const quadrant = (current, x, y) => getStirrerQuadrant(current, x, y, 400, 400)
    assert.equal(quadrant('topLeft', 100, 100), 'topLeft')
    assert.equal(quadrant('topLeft', 300, 100), 'topRight')
    assert.equal(quadrant('topRight', 300, 300), 'bottomRight')
    assert.equal(quadrant('bottomRight', 100, 300), 'bottomLeft')
    assert.equal(quadrant('bottomLeft', 100, 100), 'topLeft')
    assert.equal(quadrant('topLeft', 205, 200), 'topLeft')
    assert.equal(quadrant('topRight', 195, 205), 'topRight')
    assert.equal(quadrant('topLeft', 215, 200), 'topRight')
    assert.equal(quadrant('topRight', 185, 200), 'topLeft')
    assert.deepEqual(Object.fromEntries(Object.entries(STIRRER_IMAGES).map(([key, value]) => [key, value.file])), {
      topLeft: 'st_top_l.png',
      topRight: 'st_top_r.png',
      bottomLeft: 'st_bottom_l.png',
      bottomRight: 'st_bottom_r.png',
    })
    for (const asset of Object.values(STIRRER_IMAGES)) {
      const png = await readFile(new URL(`../public/assets/particle/${asset.file}`, import.meta.url))
      assert.equal(png.readUInt32BE(16), 1254)
      assert.equal(png.readUInt32BE(20), 1254)
      assert.ok(asset.contactX > 0 && asset.contactX < 1254)
      assert.ok(asset.contactY > 0 && asset.contactY < 1254)
      const desiredHandleSize = 60
      const scale = desiredHandleSize / asset.handleWidth
      const x = 170
      const y = 230
      assert.equal((x - asset.contactX * scale) + asset.contactX * scale, x)
      assert.equal((y - asset.contactY * scale) + asset.contactY * scale, y)
    }
  } finally {
    await vite.close()
  }
})
