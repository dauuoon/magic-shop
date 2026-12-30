import { useEffect, useRef } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react'
import { motion, useIsPresent, useReducedMotion } from 'framer-motion'
import { isInsideCrystal } from '../data/crystal'
import type { CraftedItemDef } from '../data/itemCrafting'
import useAppStore from '../lib/store'
import { clampBagBody, initialBagPosition, limitBagVelocity, moveHeldBagBody, stepBagBodies } from '../lib/stoneBagPhysics'
import type { BagBody, BagBounds, BagContactPoint, BagLayout } from '../lib/stoneBagPhysics'
import CraftedItemIcon from './CraftedItemIcon'

const spillDelay = (index: number) => (index % 3) * 28 + Math.floor(index / 3) * 40
const spillDuration = (index: number) => 390 + index * 43 % 140
const COLLISION_RADIUS_FACTOR = .20
const FULL_SIZE_STONE_LIMIT = 30

export function BagStoneArt({ item, showLightEffect = true, animated = true, rock = false }: {
  item: CraftedItemDef; showLightEffect?: boolean; animated?: boolean; rock?: boolean
}) {
  return <CraftedItemIcon materialIds={item.craftedMaterialIds} modifierMaterialId={item.modifierMaterialId}
    craftRatios={item.craftRatios} liquidSnapshot={item.liquidSnapshot} crystalSeed={item.crystalSeed}
    frame={item.frame} runeBoard={item.runeBoard} ornamentPosition={item.ornamentPosition}
    glowType={item.glowType} glowPoints={item.glowPoints} animateGlow={animated} disableCrystalRock={!rock} showLightEffect={showLightEffect}
    simplifyFacets={!animated} className="h-full w-full" />
}

export function playBagSound(kind: 'fabric' | 'collision' | 'fall' | 'lift' | 'lower' | 'detail', strength = 1) {
  const file = kind === 'fabric' ? 'slide.mp3' : kind === 'collision' || kind === 'fall' ? 'magicstone_drop.mp3'
    : kind === 'detail' ? (Math.random() < .5 ? 'twinkle.mp3' : 'twinkle2.mp3')
      : kind === 'lift' ? 'twinkle2.mp3' : 'drop.mp3'
  const sound = new Audio(`${import.meta.env.BASE_URL}assets/sound/${file}`)
  sound.volume = Math.min(1, (kind === 'collision' ? .12 + strength * .38 : kind === 'fall' ? .25 : kind === 'fabric' ? .22 : .32))
  sound.playbackRate = .95 + Math.random() * .1
  void sound.play().catch((error: unknown) => console.warn('가방 효과음을 재생하지 못했습니다.', error))
}

type Props = {
  items: CraftedItemDef[]
  layout: BagLayout
  counts: Record<string, number>
  selectedId: string | null
  onSelect: (id: string) => void
  onSaveError: (failed: boolean) => void
}

type Drag = {
  id: string
  pointerId: number
  startX: number
  startY: number
  offsetX: number
  offsetY: number
  lastX: number
  lastY: number
  lastTime: number
  vx: number
  vy: number
  spin: number
  moved: boolean
}

export default function StoneBagSurface({ items, layout, counts, selectedId, onSelect, onSaveError }: Props) {
  const isPresent = useIsPresent()
  const reducedMotion = useReducedMotion()
  const stage = useRef<HTMLDivElement>(null)
  const impactLayer = useRef<HTMLDivElement>(null)
  const nodes = useRef(new Map<string, HTMLButtonElement>())
  const bodies = useRef<BagBody[]>(items.map((item, index) => ({
    id: item.id, ...(layout[item.id] ?? initialBagPosition(item.id, index)), vx: 0, vy: 0, spin: 0,
  })))
  const drag = useRef<Drag | null>(null)
  const frame = useRef(0)
  const spillTimers = useRef<number[]>([])
  const lastFrame = useRef(0)
  const contacts = useRef(new Set<string>())
  const lastImpactAt = useRef(new Map<string, number>())
  const lastCollisionSoundAt = useRef(0)
  const dirty = useRef(false)
  const selectRef = useRef(onSelect)
  const saveErrorRef = useRef(onSaveError)
  selectRef.current = onSelect
  saveErrorRef.current = onSaveError

  const bounds = (): BagBounds | null => {
    const node = stage.current
    if (!node?.clientWidth || !node.clientHeight) return null
    const crowding = Math.max(.5, Math.min(1, Math.sqrt(FULL_SIZE_STONE_LIMIT / items.length)))
    const size = Math.min(node.clientWidth * .245, node.clientHeight * .22) * 1.65 * crowding
    return { width: node.clientWidth, height: node.clientHeight, radius: size * COLLISION_RADIUS_FACTOR, edgeRadius: size * .37 }
  }

  const draw = (size: BagBounds) => {
    stage.current?.style.setProperty('--bag-stone-size', `${size.radius / COLLISION_RADIUS_FACTOR / size.width * 100}%`)
    for (const [index, body] of bodies.current.entries()) {
      const node = nodes.current.get(body.id)
      if (!node) continue
      node.style.left = '0'
      node.style.top = '0'
      node.style.setProperty('--bag-x', `${body.x * size.width}px`)
      node.style.setProperty('--bag-y', `${body.y * size.height}px`)
      node.style.setProperty('--spill-x', `${(.5 - body.x) * size.width + (index % 3 - 1) * 18}px`)
      node.style.setProperty('--spill-y', `${(.42 - body.y) * size.height + (index % 4 - 1.5) * 12}px`)
      node.style.zIndex = String(body.order + 1)
      node.style.setProperty('--bag-angle', `${body.angle}deg`)
      const tiltX = Math.max(-4, Math.min(4, -body.vy / 85))
      const tiltY = Math.max(-4, Math.min(4, body.vx / 85))
      setStoneTilt(node, tiltX, tiltY)
    }
  }

  const save = () => {
    if (!dirty.current) return
    const next = { ...useAppStore.getState().stoneBagLayout }
    for (const { id, x, y, angle, order } of bodies.current) next[id] = { x, y, angle: ((angle + 180) % 360 + 360) % 360 - 180, order }
    const result = useAppStore.getState().saveStoneBagLayout(next)
    saveErrorRef.current(!result.ok)
    if (result.ok) dirty.current = false
  }

  const collisionImpact = (impact: number, pair: string, point: BagContactPoint) => {
    const now = performance.now()
    if (now - (lastImpactAt.current.get(pair) ?? -Infinity) < 180) return
    lastImpactAt.current.set(pair, now)
    const layer = impactLayer.current
    if (!layer) return
    const strong = impact >= 85
    const sparkCount = strong ? 5 : 2
    while (layer.children.length >= 8
      || (layer.querySelectorAll('i').length + sparkCount > 32)) layer.firstElementChild?.remove()
    const effect = document.createElement('span')
    effect.className = `bag-impact-sparkle${strong ? ' is-strong' : ''}`
    effect.style.left = `${point.x}px`
    effect.style.top = `${point.y}px`
    for (let index = 0; index < sparkCount; index++) {
      const spark = document.createElement('i')
      spark.style.setProperty('--spark-angle', `${index * (360 / sparkCount) + Math.random() * 30}deg`)
      spark.style.setProperty('--spark-distance', `${(strong ? 17 : 10) + Math.random() * (strong ? 11 : 6)}px`)
      effect.append(spark)
    }
    layer.append(effect)
    window.setTimeout(() => effect.remove(), 480)

    if (strong && now - lastCollisionSoundAt.current >= 140) {
      lastCollisionSoundAt.current = now
      playBagSound('collision', Math.min(1, impact / 420))
    }
  }

  const animate = (now: number) => {
    frame.current = 0
    const size = bounds()
    if (!size) return
    const dt = lastFrame.current ? Math.min(.04, (now - lastFrame.current) / 1000) : 0
    lastFrame.current = now
    if (bodies.current.some(body => body.vx !== 0 || body.vy !== 0 || body.spin !== 0)) dirty.current = true
    stepBagBodies(bodies.current, size, dt, drag.current?.moved ? drag.current.id : undefined, contacts.current, collisionImpact)
    draw(size)
    const moving = bodies.current.some(body => body.vx !== 0 || body.vy !== 0 || body.spin !== 0)
    if (moving) frame.current = requestAnimationFrame(animate)
    else {
      lastFrame.current = 0
      if (!drag.current) save()
    }
  }

  const startAnimation = () => {
    if (!frame.current) frame.current = requestAnimationFrame(animate)
  }

  const stopSpillSounds = () => {
    spillTimers.current.forEach(timer => window.clearTimeout(timer))
    spillTimers.current = []
  }

  useEffect(() => {
    const resize = () => {
      const size = bounds()
      if (!size) return
      const before = bodies.current.map(({ x, y }) => [x, y])
      bodies.current.forEach(body => clampBagBody(body, size))
      for (let i = 0; i < 20; i++) stepBagBodies(bodies.current, size, 0)
      if (bodies.current.some((body, index) => Math.abs(body.x - before[index][0]) > .0001 || Math.abs(body.y - before[index][1]) > .0001)) {
        dirty.current = true
        save()
      }
      contacts.current.clear()
      draw(size)
    }
    resize()
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('resize', resize)
      cancelAnimationFrame(frame.current)
      save()
    }
  }, [])

  useEffect(() => {
    // 첫 돌부터 마지막 돌이 닿는 순간까지만, 랜덤한 간격으로 재생합니다.
    const landing = (index: number) => spillDelay(index) + spillDuration(index) * .75
    const lastLanding = Math.max(0, ...items.map((_, index) => landing(index)))
    const started = performance.now()
    let at = landing(0)
    for (let count = 0; count < items.length && at <= lastLanding; count++) {
      spillTimers.current.push(window.setTimeout(() => {
        // 화면이 버벅여 타이머가 밀리면, 돌이 멈춘 뒤에 울리지 않도록 건너뜁니다.
        if (performance.now() - started <= lastLanding + 80) playBagSound('fall')
      }, at))
      at += 50 + Math.random() * 90
    }
    return stopSpillSounds
  }, [])

  useEffect(() => {
    if (isPresent) return
    stopSpillSounds()
    cancelAnimationFrame(frame.current)
    frame.current = 0
    lastFrame.current = 0
    if (drag.current) nodes.current.get(drag.current.id)?.classList.remove('is-held')
    drag.current = null
    save()
  }, [isPresent])

  const hit = (x: number, y: number, size: BagBounds) => {
    const iconSize = size.radius / COLLISION_RADIUS_FACTOR
    return [...bodies.current].sort((a, b) => b.order - a.order).find(body => {
      const item = items.find(entry => entry.id === body.id)
      if (!item) return false
      const dx = x - body.x * size.width
      const dy = y - body.y * size.height
      const angle = -body.angle * Math.PI / 180
      const localX = (dx * Math.cos(angle) - dy * Math.sin(angle)) / (iconSize * .9) + .5
      const localY = (dx * Math.sin(angle) + dy * Math.cos(angle)) / (iconSize * .9) + .5
      return item.crystalSeed !== undefined ? isInsideCrystal(localX, localY, item.crystalSeed)
        : Math.hypot(localX - .5, localY - .5) <= .48
    })
  }

  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0 || selectedId || drag.current) return
    const rect = stage.current?.getBoundingClientRect()
    const size = bounds()
    if (!rect || !size || !rect.width || !rect.height) return
    const localX = (event.clientX - rect.left) * size.width / rect.width
    const localY = (event.clientY - rect.top) * size.height / rect.height
    const enteringBody = [...bodies.current].sort((a, b) => b.order - a.order).find(body => {
      const art = nodes.current.get(body.id)?.querySelector<HTMLElement>('.bag-stone.is-entering .bag-stone-art')
      if (!art || !art.getAnimations().some(animation => animation.playState === 'running')
        || Number(getComputedStyle(art).opacity) === 0) return false
      const artRect = art.getBoundingClientRect()
      return Math.hypot((event.clientX - artRect.left) / artRect.width - .5,
        (event.clientY - artRect.top) / artRect.height - .5) <= .45
    })
    const body = enteringBody ?? hit(localX, localY, size)
    if (!body) return
    stopSpillSounds()
    for (const node of stage.current?.querySelectorAll('.bag-stone.is-entering') ?? []) {
      node.querySelectorAll('.bag-stone-art').forEach(art => art.getAnimations().forEach(animation => animation.finish()))
      node.classList.remove('is-entering')
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      id: body.id, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      offsetX: localX - body.x * size.width, offsetY: localY - body.y * size.height,
      lastX: event.clientX, lastY: event.clientY, lastTime: event.timeStamp, vx: 0, vy: 0, spin: 0, moved: false,
    }
    body.vx = body.vy = body.spin = 0
  }

  const pointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    const size = bounds()
    const rect = stage.current?.getBoundingClientRect()
    if (!current || current.pointerId !== event.pointerId || !size || !rect || !rect.width || !rect.height) return
    if (!current.moved && Math.hypot(event.clientX - current.startX, event.clientY - current.startY) < 8) return
    const body = bodies.current.find(entry => entry.id === current.id)
    if (!body) return
    if (!current.moved) {
      current.moved = true
      body.order = Math.max(...bodies.current.map(entry => entry.order)) + 1
      nodes.current.get(body.id)?.classList.add('is-held')
      playBagSound('fabric')
    }
    const elapsed = Math.max(.008, (event.timeStamp - current.lastTime) / 1000)
    const [vx, vy] = limitBagVelocity((event.clientX - current.lastX) * size.width / rect.width / elapsed,
      (event.clientY - current.lastY) * size.height / rect.height / elapsed)
    const velocityBlend = Math.min(1, elapsed / .06)
    current.vx += (vx - current.vx) * velocityBlend
    current.vy += (vy - current.vy) * velocityBlend
    current.spin = Math.max(-240, Math.min(240,
      (current.offsetX * current.vy - current.offsetY * current.vx) / ((size.edgeRadius ?? size.radius) ** 2) * 180 / Math.PI * .4))
    const turn = current.spin * Math.min(elapsed, .04)
    const radians = turn * Math.PI / 180
    const offsetX = current.offsetX * Math.cos(radians) - current.offsetY * Math.sin(radians)
    current.offsetY = current.offsetX * Math.sin(radians) + current.offsetY * Math.cos(radians)
    current.offsetX = offsetX
    body.angle += turn
    current.lastX = event.clientX
    current.lastY = event.clientY
    current.lastTime = event.timeStamp
    moveHeldBagBody(body, bodies.current, size,
      ((event.clientX - rect.left) * size.width / rect.width - current.offsetX) / size.width,
      ((event.clientY - rect.top) * size.height / rect.height - current.offsetY) / size.height,
      current.vx, current.vy, contacts.current, collisionImpact)
    dirty.current = true
    draw(size)
    startAnimation()
  }

  const pointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    drag.current = null
    const body = bodies.current.find(entry => entry.id === current.id)
    nodes.current.get(current.id)?.classList.remove('is-held')
    if (!body) return
    if (!current.moved && event.type === 'pointerup') {
      playBagSound('lift')
      selectRef.current(body.id)
      return
    }
    if (current.moved) {
      if (event.type === 'pointerup' && event.timeStamp - current.lastTime < 120) {
        ;[body.vx, body.vy] = limitBagVelocity(current.vx, current.vy)
        body.spin = current.spin
      }
      save()
      startAnimation()
    }
  }

  const keyMove = (event: KeyboardEvent<HTMLButtonElement>, id: string) => {
    const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const direction = directions[event.key]
    const size = bounds()
    const body = bodies.current.find(entry => entry.id === id)
    if (!direction || !size || !body) return
    event.preventDefault()
    body.x += direction[0] * 12 / size.width
    body.y += direction[1] * 12 / size.height
    body.vx = direction[0] * 100
    body.vy = direction[1] * 100
    clampBagBody(body, size)
    stepBagBodies(bodies.current, size, 0, id, contacts.current, collisionImpact)
    body.vx = body.vy = 0
    dirty.current = true
    draw(size)
    save()
    startAnimation()
  }

  return <div ref={stage} className="stone-bag-surface" aria-label="마법석 보관 공간" data-suppress-tap-sfx="true"
    onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd}
    onPointerCancel={pointerEnd} onLostPointerCapture={pointerEnd}>
    <div ref={impactLayer} className="bag-impact-layer" aria-hidden="true" />
    {items.map((item, index) => {
      const body = bodies.current[index]
      return <button key={item.id} ref={node => { if (node) nodes.current.set(item.id, node); else nodes.current.delete(item.id) }}
        type="button" className={`bag-stone bag-light-controlled${reducedMotion ? '' : ' is-entering'}`} aria-label={`${item.name} 자세히 보기`}
        style={{ zIndex: body.order + 1, '--bag-initial-x': `${body.x * 100}%`, '--bag-initial-y': `${body.y * 100}%`,
          '--bag-angle': `${body.angle}deg`, '--spill-delay': `${spillDelay(index)}ms`,
          '--spill-duration': `${spillDuration(index)}ms` } as CSSProperties}
        onKeyDown={event => keyMove(event, item.id)} onClick={event => {
          if (event.detail === 0) { stopSpillSounds(); playBagSound('lift'); selectRef.current(item.id) }
        }}>
        {selectedId !== item.id && <motion.span layoutId={`bag-stone-${item.id}`} className="bag-stone-art">
          <BagStoneArt item={item} showLightEffect={false} animated={false} />
        </motion.span>}
        {(counts[item.id] ?? 0) > 1 && <span className="bag-stone-count">×{counts[item.id]}</span>}
      </button>
    })}
  </div>
}

export function setStoneTilt(node: HTMLElement, x: number, y: number) {
  node.style.setProperty('--bag-tilt-x', `${x}deg`)
  node.style.setProperty('--bag-tilt-y', `${y}deg`)
  node.style.setProperty('--bag-refraction-x', `${y * .18}px`)
  node.style.setProperty('--bag-refraction-y', `${-x * .18}px`)
  node.style.setProperty('--bag-glass-light', String(Math.max(.28, Math.min(1, .65 + (x + y) / 70))))
}
