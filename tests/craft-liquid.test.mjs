import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

test('liquid proportions, local motion, mixing and resting state persist', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { CraftLiquid, CRAFT_LIQUID_SIZE: size } = await vite.ssrLoadModule('/src/lib/craftLiquid.ts')
    const colors = [[255, 0, 0], [0, 255, 0], [0, 0, 255]]
    const liquid = new CraftLiquid([20, 60, 20])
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
    for (let frame = 0; frame < 60; frame += 1) liquid.step(1 / 60, 1.65)
    assert.deepEqual(render(), initial, 'stationary liquid does not mix on a timer')

    liquid.stir(0.35, 0.48, 0.55, 0.48, 0.2, 1)
    for (let frame = 0; frame < 30; frame += 1) liquid.step(1 / 60, 1.65)
    const stirred = render()
    assert.notDeepEqual(stirred, initial)
    const farPixel = (Math.floor(size * 0.8) * size + Math.floor(size * 0.5)) * 4
    assert.deepEqual(stirred.slice(farPixel, farPixel + 3), initial.slice(farPixel, farPixel + 3), 'distant color does not change all at once')
    assert.ok(stirred.some((value, index) => index % 4 !== 3 && value > 0 && value < 255), 'moving boundaries blend')

    for (let frame = 0; frame < 900; frame += 1) liquid.step(1 / 60, 1.65)
    const rested = render()
    for (let frame = 0; frame < 60; frame += 1) liquid.step(1 / 60, 1.65)
    assert.deepEqual(render(), rested, 'mixture stops changing once the flow has settled')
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
