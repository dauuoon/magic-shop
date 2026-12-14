import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'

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
