export type BagPosition = { x: number; y: number; angle: number; order: number }
export type BagLayout = Record<string, BagPosition>
export type BagBody = BagPosition & { id: string; vx: number; vy: number; spin: number }
export type BagBounds = { width: number; height: number; radius: number; edgeRadius?: number }
export type BagContactPoint = { x: number; y: number }

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const MAX_SPEED = 520
const INITIAL_POSITIONS: ReadonlyArray<readonly [number, number]> = [
  [.32, .34], [.48, .37], [.64, .34], [.37, .44], [.53, .47], [.69, .44],
  [.28, .54], [.44, .57], [.60, .54], [.34, .64], [.50, .67], [.66, .64],
]

export function parseBagLayout(value: unknown): BagLayout {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const result: BagLayout = {}
  for (const [id, entry] of Object.entries(value)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
    const { x, y, angle, order } = entry as Record<string, unknown>
    if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > 1
      || typeof y !== 'number' || !Number.isFinite(y) || y < 0 || y > 1
      || typeof angle !== 'number' || !Number.isFinite(angle) || Math.abs(angle) > 3600
      || typeof order !== 'number' || !Number.isSafeInteger(order) || order < 0) continue
    result[id] = { x, y, angle, order }
  }
  return result
}

export function initialBagPosition(id: string, index: number): BagPosition {
  let hash = 0
  for (const char of id) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0
  const [x, y] = index < INITIAL_POSITIONS.length ? INITIAL_POSITIONS[index]
    : [.18 + (index * .618) % 1 * .64, .18 + (index * .414) % 1 * .64]
  return {
    x: x + ((hash % 13) - 6) / 500,
    y: y + (((hash >>> 4) % 13) - 6) / 600,
    angle: ((hash >>> 9) % 31) - 15,
    order: index,
  }
}

export function clampBagBody(body: BagBody, bounds: BagBounds) {
  const rx = Math.min(.5, (bounds.edgeRadius ?? bounds.radius) / bounds.width)
  const ry = Math.min(.5, (bounds.edgeRadius ?? bounds.radius) / bounds.height)
  if (body.x < rx || body.x > 1 - rx) {
    body.x = clamp(body.x, rx, 1 - rx)
    body.vx *= -.2
  }
  if (body.y < ry || body.y > 1 - ry) {
    body.y = clamp(body.y, ry, 1 - ry)
    body.vy *= -.2
  }
}

export function limitBagVelocity(vx: number, vy: number): [number, number] {
  const speed = Math.hypot(vx, vy)
  const factor = speed > MAX_SPEED ? MAX_SPEED / speed : 1
  return [vx * factor, vy * factor]
}

export function moveHeldBagBody(
  body: BagBody, bodies: BagBody[], bounds: BagBounds, x: number, y: number, vx: number, vy: number,
  contacts: Set<string>, onImpact: (impact: number, pair: string, point: BagContactPoint) => void,
) {
  const startX = body.x
  const startY = body.y
  body.x = x
  body.y = y
  clampBagBody(body, bounds)
  const targetX = body.x
  const targetY = body.y
  const distance = Math.hypot((targetX - startX) * bounds.width, (targetY - startY) * bounds.height)
  const steps = Math.min(64, Math.max(1, Math.ceil(distance / (bounds.radius * .35))))
  for (let i = 1; i <= steps; i++) {
    body.x = startX + (targetX - startX) * i / steps
    body.y = startY + (targetY - startY) * i / steps
    body.vx = vx
    body.vy = vy
    stepBagBodies(bodies, bounds, 0, body.id, contacts, onImpact)
  }
  body.vx = body.vy = 0
}

export function stepBagBodies(
  bodies: BagBody[], bounds: BagBounds, seconds: number, heldId?: string,
  contacts?: Set<string>, onImpact?: (impact: number, pair: string, point: BagContactPoint) => void,
): number {
  const dt = clamp(seconds, 0, .04)
  let loudestImpact = 0
  const notified = new Set<string>()
  const touching = new Set<string>()
  for (const body of bodies) {
    if (body.id !== heldId) {
      body.x += body.vx * dt / bounds.width
      body.y += body.vy * dt / bounds.height
      body.angle += body.spin * dt
      const friction = Math.exp(-6 * dt)
      body.vx *= friction
      body.vy *= friction
      body.spin *= Math.exp(-9 * dt)
      if (Math.hypot(body.vx, body.vy) < 2) body.vx = body.vy = 0
      if (Math.abs(body.spin) < 1) body.spin = 0
    }
    clampBagBody(body, bounds)
  }
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i]
      const b = bodies[j]
      const dx = (b.x - a.x) * bounds.width
      const dy = (b.y - a.y) * bounds.height
      const distance = Math.hypot(dx, dy)
      const overlap = bounds.radius * 2 - distance
      if (overlap <= 0) continue
      const key = JSON.stringify([a.id, b.id].sort())
      touching.add(key)
      const nx = distance > .001 ? dx / distance : 1
      const ny = distance > .001 ? dy / distance : 0
      const aWeight = a.id === heldId ? 0 : 1
      const bWeight = b.id === heldId ? 0 : 1
      const weight = aWeight + bWeight
      if (!weight) continue
      a.x -= nx * overlap * aWeight / weight / bounds.width
      a.y -= ny * overlap * aWeight / weight / bounds.height
      b.x += nx * overlap * bWeight / weight / bounds.width
      b.y += ny * overlap * bWeight / weight / bounds.height
      const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
      if (relative < -3) {
        loudestImpact = Math.max(loudestImpact, -relative)
        if (contacts && onImpact && !contacts.has(key) && !notified.has(key)) {
          notified.add(key)
          onImpact(-relative, key, {
            x: (a.x + b.x) * .5 * bounds.width,
            y: (a.y + b.y) * .5 * bounds.height,
          })
        }
        const impulse = -relative * 1.05 / weight
        a.vx -= impulse * nx * aWeight
        a.vy -= impulse * ny * aWeight
        b.vx += impulse * nx * bWeight
        b.vy += impulse * ny * bWeight
        const tangent = (b.vx - a.vx) * -ny + (b.vy - a.vy) * nx
        a.spin = clamp(a.spin + tangent * .25 * aWeight, -200, 200)
        b.spin = clamp(b.spin - tangent * .25 * bWeight, -200, 200)
      }
      clampBagBody(a, bounds)
      clampBagBody(b, bounds)
    }
  }
  if (contacts) {
    const nextContacts = new Set<string>()
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i]
      const b = bodies[j]
      if (Math.hypot((b.x - a.x) * bounds.width, (b.y - a.y) * bounds.height) > bounds.radius * 2 + 4) continue
      const key = JSON.stringify([a.id, b.id].sort())
      if (contacts.has(key) || touching.has(key)) nextContacts.add(key)
    }
    contacts.clear()
    for (const key of nextContacts) contacts.add(key)
  }
  for (const body of bodies) [body.vx, body.vy] = limitBagVelocity(body.vx, body.vy)
  return loudestImpact
}
