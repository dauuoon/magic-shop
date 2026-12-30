import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { createCraftedItem, getCraftNamePreview } from '../data/itemCrafting'
import type { CraftRatios, StoneFrame } from '../data/itemCrafting'
import { MATERIAL_COLOR_STOPS } from '../data/materialColors'
import { CRAFT_LIQUID_SIZE, CraftLiquid, getMixTenths } from '../lib/craftLiquid'
import type { RuneBoard } from '../lib/runeBoard'
import { getMagicStoneGoalHalfWidth, getMagicStoneRarity, rollMagicStoneRarity } from '../data/magicStoneBalance'
import { SPIRIT_RARITY_TOKENS } from '../data/rarity'
import { getRuneConnectionScore } from '../lib/runeConnectionScore'
import type { CrystalReveal } from '../lib/craftDraft'
import type { SpiritRarity } from '../types/game'
import useAppStore from '../lib/store'
import { createGlitterParticles, moveGlitterParticle } from '../lib/craftGlitter'
import { getGoalApproachStrength, getRibbonReflections, getStirReflectionStrength } from '../lib/craftReflection'
import { getRippleFrame } from '../lib/craftRipple'
import type { CraftRipple } from '../lib/craftRipple'
import { getStirrerQuadrant, STIRRER_IMAGES } from '../lib/craftStirrer'
import { startAwakeningSound } from '../lib/awakeningSound'
import type { StirrerQuadrant } from '../lib/craftStirrer'
import TopBar from './TopBar'
import CraftActionButton from './CraftActionButton'
import OrnamentPositionPicker from './OrnamentPositionPicker'
import StonePowderPainter from './StonePowderPainter'
import CrystalAwakening from './CrystalAwakening'
import type { OrnamentPosition } from '../data/stoneOrnaments'
import type { GlowPaint } from '../data/glowPowder'
import './CraftStirScreen.css'

type Props = {
  materialIds: [string, string, string]
  ratios: CraftRatios
  targetTenths: number
  frame: StoneFrame
  crystalSeed?: number
  runeBoard?: RuneBoard
  initialCrystalReveal?: CrystalReveal
  onCrystalReveal: (snapshot: CrystalReveal) => { ok: boolean; reason?: 'storage' | 'invalidSelection' }
  initialGlowPaint?: GlowPaint | null
  onGlowPaintChange?: (paint: GlowPaint | null) => boolean
  onBack: () => void
  onFinish: (liquidSnapshot: string, mixTenths: number, frame: StoneFrame, ornamentPosition: OrnamentPosition | undefined, glowPaint: GlowPaint | null) => { ok: boolean; reason?: string }
}

type StirMotion = {
  ripples: CraftRipple[]
  trail: { x: number; y: number; time: number }[]
  pointerX: number
  pointerY: number
  quadrant: StirrerQuadrant
}

const BUBBLES = [
  { x: -0.46, y: -0.22, size: 0.05, duration: 4800, offset: 0 },
  { x: 0.27, y: -0.43, size: 0.04, duration: 5400, offset: 1300 },
  { x: 0.48, y: 0.22, size: 0.055, duration: 6100, offset: 2900 },
  { x: -0.3, y: 0.46, size: 0.045, duration: 5100, offset: 3700 },
  { x: 0.05, y: 0.24, size: 0.038, duration: 5700, offset: 2100 },
] as const
const getColor = (materialId: string) => MATERIAL_COLOR_STOPS[materialId]?.[0] ?? '#a995c7'
const colorChannels = (hex: string): [number, number, number] => {
  const value = Number.parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

const vibrate = (duration: number) => {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(duration)
  }
}

export default function CraftStirScreen({ materialIds, ratios, targetTenths, frame, crystalSeed, runeBoard, initialCrystalReveal, onCrystalReveal, initialGlowPaint = null, onGlowPaintChange, onBack, onFinish }: Props) {
  const [glowPaint, setGlowPaint] = useState<GlowPaint | null>(initialGlowPaint)
  const backgroundRef = useRef<HTMLDivElement>(null)
  const legacyPowderCapacity = useRef(initialGlowPaint?.points.length ?? 0)
  const [isPainting, setIsPainting] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const motionRef = useRef<StirMotion>({
    ripples: [],
    trail: [],
    pointerX: 0,
    pointerY: 0,
    quadrant: 'topLeft',
  })
  const stirrerImagesRef = useRef<Partial<Record<StirrerQuadrant, HTMLImageElement>>>({})
  const [imagesStatus, setImagesStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const liquidRef = useRef<CraftLiquid | null>(null)
  if (!liquidRef.current) liquidRef.current = new CraftLiquid(ratios, runeBoard, materialIds)
  const materialIdsRef = useRef(materialIds)
  const ratiosRef = useRef(ratios)
  const pointerRef = useRef<{ id: number; lastX: number; lastY: number; stirX: number; stirY: number; stirTime: number; lastRippleAt: number; rippleDistance: number } | null>(null)
  const lastMovementRef = useRef(0)
  const stirSpeedRef = useRef(0)
  const soundReleaseRef = useRef<number | null>(null)
  const movementVersionRef = useRef(0)
  const steppedMovementVersionRef = useRef(0)
  const pendingStepTimeRef = useRef(0)
  const bubblingSoundRef = useRef<HTMLAudioElement | null>(null)
  const stirringSoundRef = useRef<HTMLAudioElement | null>(null)
  const stirringAudioActiveRef = useRef(!initialCrystalReveal)
  const goalSoundRef = useRef<HTMLAudioElement | null>(null)
  const goalSoundStartedAtRef = useRef<number | null>(null)
  const awakeningSoundRef = useRef<ReturnType<typeof startAwakeningSound> | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null)
  const audioGainRef = useRef<GainNode | null>(null)
  const audioFilterRef = useRef<BiquadFilterNode | null>(null)
  const finishLockRef = useRef(false)
  const [isStirring, setIsStirring] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [revealSnapshot, setRevealSnapshot] = useState(initialCrystalReveal ?? null)
  const [isCustomizing, setIsCustomizing] = useState(false)
  const [customizationStarted, setCustomizationStarted] = useState(false)
  const overlayOpen = Boolean(revealSnapshot)
  const [frameStep, setFrameStep] = useState<'powder' | 'ornament'>('powder')
  const [ornamentPosition, setOrnamentPosition] = useState<OrnamentPosition>()
  const [isOrnamentDragging, setIsOrnamentDragging] = useState(false)
  const [canFinish, setCanFinish] = useState(false)
  const [mixTenths, setMixTenths] = useState(0)
  const [goalSignal, setGoalSignal] = useState(0)
  const [goalApproach, setGoalApproach] = useState(0)
  const level = useAppStore((state) => state.level)
  const levelRef = useRef(level)
  const wasInGoalRef = useRef(false)
  const renderedMixRef = useRef<number | null>(null)
  const pendingRarityRef = useRef<{ mixTenths: number; rarity: SpiritRarity } | null>(null)

  materialIdsRef.current = materialIds
  ratiosRef.current = ratios
  levelRef.current = level

  useEffect(() => {
    if (backgroundRef.current) backgroundRef.current.inert = overlayOpen
  }, [overlayOpen])

  useEffect(() => {
    if (overlayOpen) return
    const audio = new Audio(`${import.meta.env.BASE_URL}assets/sound/bubbling.mp3`)
    audio.loop = true
    audio.volume = 0.32
    bubblingSoundRef.current = audio
    let active = true
    let starting = false
    const retry = () => {
      if (starting || !stirringAudioActiveRef.current) return
      starting = true
      void audio.play().then(() => {
        if (active && stirringAudioActiveRef.current) window.removeEventListener('pointerdown', retry)
        else audio.pause()
      }).catch((error: unknown) => {
        if (active) console.warn('솥 소리를 재생하지 못했습니다.', error)
      }).finally(() => { starting = false })
    }
    window.addEventListener('pointerdown', retry)
    retry()
    return () => {
      active = false
      bubblingSoundRef.current = null
      window.removeEventListener('pointerdown', retry)
      audio.pause()
      audio.src = ''
    }
  }, [overlayOpen])

  useEffect(() => {
    const audio = new Audio(`${import.meta.env.BASE_URL}assets/sound/stirring.mp3`)
    audio.preload = 'auto'
    audio.loop = true
    audio.volume = 0
    stirringSoundRef.current = audio
    return () => {
      stirringSoundRef.current = null
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
  }, [])

  useEffect(() => {
    const audio = new Audio(`${import.meta.env.BASE_URL}assets/sound/twinkle.mp3`)
    audio.preload = 'auto'
    audio.volume = 0.6
    goalSoundRef.current = audio
    return () => {
      goalSoundRef.current = null
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const directions: StirrerQuadrant[] = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight']
    const load = (direction: StirrerQuadrant) => new Promise<[StirrerQuadrant, HTMLImageElement]>((resolve, reject) => {
      const image = new Image()
      image.onload = () => {
        if (typeof image.decode !== 'function') {
          resolve([direction, image])
          return
        }
        void image.decode().then(() => resolve([direction, image])).catch(reject)
      }
      image.onerror = () => reject(new Error(`젓개 이미지를 불러오지 못했습니다: ${STIRRER_IMAGES[direction].file}`))
      image.src = `${import.meta.env.BASE_URL}assets/particle/${STIRRER_IMAGES[direction].file}`
    })
    void Promise.all(directions.map(load)).then((images) => {
      if (cancelled) return
      stirrerImagesRef.current = Object.fromEntries(images)
      setImagesStatus('ready')
    }).catch((error: unknown) => {
      if (cancelled) return
      console.error('젓개 이미지를 불러오지 못했습니다.', error)
      setImagesStatus('error')
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    liquidRef.current = new CraftLiquid(ratios, runeBoard, materialIds)
    renderedMixRef.current = null
    wasInGoalRef.current = false
    steppedMovementVersionRef.current = movementVersionRef.current
    pendingStepTimeRef.current = 0
    motionRef.current.ripples = []
    motionRef.current.trail = []
    setCanFinish(false)
    setMixTenths(0)
    setGoalApproach(0)
  }, [materialIds.join('|'), ratios.join('|')])

  useEffect(() => {
    if (overlayOpen) return
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return

    const surface = document.createElement('canvas')
    surface.width = CRAFT_LIQUID_SIZE
    surface.height = CRAFT_LIQUID_SIZE
    const surfaceContext = surface.getContext('2d')
    if (!surfaceContext) {
      console.error('솥 액체 화면을 초기화하지 못했습니다.')
      return
    }
    const pixels = surfaceContext.createImageData(CRAFT_LIQUID_SIZE, CRAFT_LIQUID_SIZE)
    const sheenPixels = surfaceContext.createImageData(CRAFT_LIQUID_SIZE, CRAFT_LIQUID_SIZE)
    const reflectionParticles = createGlitterParticles(160)
    let width = 0
    let height = 0
    let frameId = 0
    let previousTime = 0
    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      const pixelRatio = window.devicePixelRatio || 1
      width = bounds.width
      height = bounds.height
      canvas.width = Math.round(width * pixelRatio)
      canvas.height = Math.round(height * pixelRatio)
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      motionRef.current.pointerX = width / 2
      motionRef.current.pointerY = height / 2
    }

    const draw = (time: number) => {
      const motion = motionRef.current
      const ids = materialIdsRef.current
      const currentRatios = ratiosRef.current
      const liquid = liquidRef.current
      const dt = previousTime ? Math.min((time - previousTime) / 1000, 0.04) : 0
      previousTime = time
      const centerX = width / 2
      const centerY = height / 2
      const radius = Math.max(0, Math.min(width, height) / 2 - 3)
      const soilRatio = ids.reduce((sum, id, index) => sum + (id === 'soil' ? currentRatios[index] : 0), 0)
      const windRatio = ids.reduce((sum, id, index) => sum + (id === 'wind' ? currentRatios[index] : 0), 0)
      const damping = runeBoard ? 1.65 : 1.65 + soilRatio * 0.008 - windRatio * 0.006

      const audioContext = audioContextRef.current
      const gain = audioGainRef.current
      const filter = audioFilterRef.current
      const age = Math.max(0, time - lastMovementRef.current)
      const releaseAge = soundReleaseRef.current === null ? 0 : Math.max(0, time - soundReleaseRef.current)
      const soundStrength = Math.exp(-Math.max(0, age - 80, releaseAge) / 120)
      const stirringSound = stirringSoundRef.current
      if (stirringSound && !stirringSound.paused) {
        stirringSound.volume = (0.12 + stirSpeedRef.current * 0.24) * soundStrength
        if (stirringSound.volume < 0.004) stirringSound.pause()
      }
      const goalSound = goalSoundRef.current
      if (goalSound && !goalSound.paused && goalSoundStartedAtRef.current !== null) {
        const elapsed = time - goalSoundStartedAtRef.current
        goalSound.volume = 0.6 * Math.max(0, Math.min(1, (850 - elapsed) / 200))
        if (elapsed >= 850) goalSound.pause()
      }
      if (audioContext && audioContext.state !== 'closed' && gain && filter) {
        gain.gain.setTargetAtTime((0.012 + stirSpeedRef.current * 0.025 + soilRatio * 0.00015) * soundStrength, audioContext.currentTime, 0.06)
        const mix = liquid?.getMixAt(motion.pointerX / width, motion.pointerY / height) ?? 0
        filter.frequency.setTargetAtTime(180 + windRatio * 16 + mix * 300 + stirSpeedRef.current * 180, audioContext.currentTime, 0.08)
        if (age > 1000) stopSound()
      }

      context.clearRect(0, 0, width, height)
      if (radius > 0 && liquid) {
        const moved = pointerRef.current !== null && steppedMovementVersionRef.current !== movementVersionRef.current
        if (!moved && pointerRef.current && time - lastMovementRef.current > 80) liquid.stop()
        const isStirringFlow = moved && stepPendingMovement(damping)
        const isFlowing = isStirringFlow || (!pointerRef.current && liquid.coast(dt, damping))
        const currentMix = isStirringFlow || renderedMixRef.current === null
          ? liquid.getMixPercentage()
          : renderedMixRef.current
        setCanFinish(true)
        setMixTenths(getMixTenths(currentMix))
        liquid.render(pixels.data, ids.map((id) => colorChannels(getColor(id))))
        liquid.renderWithSheen(pixels.data, sheenPixels.data)
        liquid.renderWithMist(sheenPixels.data)
        surfaceContext.putImageData(sheenPixels, 0, 0)
        context.save()
        context.beginPath()
        context.arc(centerX, centerY, radius, 0, Math.PI * 2)
        context.clip()

        context.imageSmoothingEnabled = true
        context.drawImage(surface, centerX - radius, centerY - radius, radius * 2, radius * 2)
        const shading = context.createRadialGradient(centerX - radius * 0.22, centerY - radius * 0.34, 0, centerX, centerY, radius)
        shading.addColorStop(0, 'rgba(255,255,255,0.035)')
        shading.addColorStop(0.55, 'rgba(30,20,45,0.12)')
        shading.addColorStop(1, 'rgba(15,10,25,0.55)')
        context.fillStyle = shading
        context.fillRect(0, 0, width, height)

        const edgeShade = context.createRadialGradient(centerX, centerY, radius * 0.76, centerX, centerY, radius)
        edgeShade.addColorStop(0, 'rgba(20, 12, 24, 0)')
        edgeShade.addColorStop(1, 'rgba(20, 12, 24, 0.19)')
        context.fillStyle = edgeShade
        context.fillRect(0, 0, width, height)

        if (isFlowing) reflectionParticles.forEach((particle) => moveGlitterParticle(particle, liquid, dt))
        const reflectionStrength = lastMovementRef.current > 0
          ? getStirReflectionStrength(time - lastMovementRef.current)
          : 0
        if (reflectionStrength > 0.01) {
          context.save()
          context.lineCap = 'round'
          for (const sample of getRibbonReflections(liquid, pixels.data, reflectionParticles)) {
            const x = centerX + (sample.x - 0.5) * radius * 2
            const y = centerY + (sample.y - 0.5) * radius * 2
            const speed = Math.hypot(sample.vx, sample.vy)
            const length = radius * Math.min(0.065, 0.018 + speed * 0.08)
            const [nextVx, nextVy] = liquid.getVelocityAt(
              sample.x + sample.vx / speed * 0.02,
              sample.y + sample.vy / speed * 0.02,
            )
            const nextSpeed = Math.hypot(nextVx, nextVy)
            const endVx = nextSpeed > 0.001 ? nextVx / nextSpeed : sample.vx / speed
            const endVy = nextSpeed > 0.001 ? nextVy / nextSpeed : sample.vy / speed
            const highlight = sample.color.map((channel) => Math.round(channel + (255 - channel) * 0.65))
            context.strokeStyle = `rgba(${highlight.join(', ')}, ${reflectionStrength * sample.contrast * 0.45})`
            context.lineWidth = Math.max(1, radius * 0.005)
            context.beginPath()
            context.moveTo(x - sample.vx / speed * length / 2, y - sample.vy / speed * length / 2)
            context.quadraticCurveTo(x, y, x + endVx * length / 2, y + endVy * length / 2)
            context.stroke()
          }
          context.restore()
        }

        BUBBLES.forEach((bubble) => {
          const progress = ((time + bubble.offset) % bubble.duration) / bubble.duration
          const opacity = Math.sin(progress * Math.PI) ** 2 * 0.32
          const bubbleRadius = radius * bubble.size * (0.65 + progress * 0.35)
          const x = centerX + radius * bubble.x
          const y = centerY + radius * (bubble.y - progress * 0.035)
          const glow = context.createRadialGradient(x - bubbleRadius * 0.25, y - bubbleRadius * 0.3, 0, x, y, bubbleRadius)
          glow.addColorStop(0, `rgba(255, 246, 230, ${opacity})`)
          glow.addColorStop(0.55, `rgba(255, 246, 230, ${opacity * 0.12})`)
          glow.addColorStop(0.8, `rgba(255, 246, 230, ${opacity * 0.6})`)
          glow.addColorStop(1, 'rgba(255, 246, 230, 0)')
          context.fillStyle = glow
          context.beginPath()
          context.arc(x, y, bubbleRadius, 0, Math.PI * 2)
          context.fill()
        })

        motion.ripples = motion.ripples.filter((ripple) => getRippleFrame(ripple, soilRatio, windRatio).progress < 1)
        motion.ripples.forEach((ripple) => {
          ripple.age += dt
          const wave = getRippleFrame(ripple, soilRatio, windRatio)
          const x = ripple.x * width
          const y = ripple.y * height
          const waveRadius = wave.radius * radius
          const spread = Math.max(3, radius * 0.045) * (1 - wave.progress * 0.3)
          const outerRadius = waveRadius + spread
          const glow = context.createRadialGradient(x, y, 0, x, y, outerRadius)
          glow.addColorStop(0, 'rgba(255, 247, 232, 0)')
          glow.addColorStop(Math.max(0, (waveRadius - spread) / outerRadius), 'rgba(255, 247, 232, 0)')
          glow.addColorStop(waveRadius / outerRadius, `rgba(255, 247, 232, ${wave.opacity * 0.48})`)
          glow.addColorStop(1, 'rgba(255, 247, 232, 0)')
          context.beginPath()
          context.arc(x, y, outerRadius, 0, Math.PI * 2)
          context.fillStyle = glow
          context.fill()
        })
        motion.trail = motion.trail.filter((point) => time - point.time < 700)
        const trailStrength = getGoalApproachStrength(getMixTenths(currentMix), targetTenths, getMagicStoneGoalHalfWidth(levelRef.current))
        setGoalApproach(trailStrength)
        if (pointerRef.current && trailStrength > 0 && motion.trail.length > 1) {
          context.save()
          context.lineCap = 'round'
          context.lineJoin = 'round'
          context.shadowColor = '#ffe3a3'
          context.shadowBlur = radius * 0.07 * trailStrength
          for (let index = 1; index < motion.trail.length; index += 1) {
            const previous = motion.trail[index - 1]
            const point = motion.trail[index]
            const opacity = Math.max(0, 1 - (time - point.time) / 700) * trailStrength
            context.strokeStyle = `rgba(255, 242, 195, ${opacity * 0.85})`
            context.lineWidth = Math.max(1, radius * 0.012)
            context.beginPath()
            context.moveTo(previous.x * width, previous.y * height)
            context.lineTo(point.x * width, point.y * height)
            context.stroke()
          }
          context.restore()
        }
        const spoonX = motion.pointerX
        const spoonY = motion.pointerY
        const image = stirrerImagesRef.current[motion.quadrant]
        if (image) {
          const asset = STIRRER_IMAGES[motion.quadrant]
          const scale = radius * 0.32 / asset.handleWidth
          context.drawImage(image, spoonX - asset.contactX * scale, spoonY - asset.contactY * scale, image.naturalWidth * scale, image.naturalHeight * scale)
        }
        context.restore()
        renderedMixRef.current = currentMix
      }

      frameId = window.requestAnimationFrame(draw)
    }

    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    window.addEventListener('resize', resize)
    resize()
    frameId = window.requestAnimationFrame(draw)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', resize)
      window.cancelAnimationFrame(frameId)
    }
  }, [targetTenths, overlayOpen])

  useEffect(() => () => {
    awakeningSoundRef.current?.dispose()
    const source = audioSourceRef.current
    if (source) {
      try {
        source.stop()
      } catch {
        // The source may already have stopped after pointer release.
      }
    }
    const audioContext = audioContextRef.current
    if (audioContext && audioContext.state !== 'closed') void audioContext.close()
  }, [])

  const startSound = () => {
    if (typeof window === 'undefined' || !window.AudioContext) return
    let audioContext = audioContextRef.current
    if (!audioContext || audioContext.state === 'closed') {
      audioContext = new AudioContext()
      audioContextRef.current = audioContext
    }
    if (audioContext.state === 'suspended') {
      void audioContext.resume().catch((error: unknown) => console.warn('젓기 소리를 재생하지 못했습니다.', error))
    }

    const buffer = audioContext.createBuffer(1, audioContext.sampleRate, audioContext.sampleRate)
    const samples = buffer.getChannelData(0)
    for (let index = 0; index < samples.length; index += 1) samples[index] = (Math.random() * 2 - 1) * 0.35

    const source = audioContext.createBufferSource()
    const filter = audioContext.createBiquadFilter()
    const gain = audioContext.createGain()
    const ids = materialIdsRef.current
    const currentRatios = ratiosRef.current
    const windRatio = ids.reduce((sum, id, index) => sum + (id === 'wind' ? currentRatios[index] : 0), 0)
    source.buffer = buffer
    source.loop = true
    filter.type = 'lowpass'
    filter.frequency.value = 180 + windRatio * 16
    filter.Q.value = 0.55
    gain.gain.setValueAtTime(0.0001, audioContext.currentTime)
    source.connect(filter)
    filter.connect(gain)
    gain.connect(audioContext.destination)
    source.start()
    audioSourceRef.current = source
    audioGainRef.current = gain
    audioFilterRef.current = filter
    source.onended = () => {
      if (audioSourceRef.current === source) audioSourceRef.current = null
    }
  }

  const stopSound = (immediate = false) => {
    const source = audioSourceRef.current
    const gain = audioGainRef.current
    const audioContext = audioContextRef.current
    if (!source || !gain || !audioContext) return
    gain.gain.cancelScheduledValues(audioContext.currentTime)
    gain.gain.setTargetAtTime(0, audioContext.currentTime, 0.025)
    try {
      source.stop(audioContext.currentTime + (immediate ? 0 : 0.12))
    } catch {
      // The sound may already be stopping after pointer cancellation.
    }
    audioSourceRef.current = null
    audioGainRef.current = null
    audioFilterRef.current = null
  }

  const stopStirringAudio = () => {
    stirringAudioActiveRef.current = false
    bubblingSoundRef.current?.pause()
    stirringSoundRef.current?.pause()
    goalSoundRef.current?.pause()
    stopSound(true)
  }

  useEffect(() => {
    if (overlayOpen) stopStirringAudio()
  }, [overlayOpen])

  const addRipple = (x: number, y: number, strength: number) => {
    motionRef.current.ripples.push({ x, y, age: 0, strength })
    if (motionRef.current.ripples.length > 12) motionRef.current.ripples.shift()
  }

  const stepPendingMovement = (damping: number) => {
    if (steppedMovementVersionRef.current === movementVersionRef.current) return false
    steppedMovementVersionRef.current = movementVersionRef.current
    const seconds = Math.min(0.04, pendingStepTimeRef.current)
    pendingStepTimeRef.current = 0
    const liquid = liquidRef.current
    if (!liquid || !liquid.step(seconds, damping)) return false
    const mix = liquid.getMixPercentage()
    const inGoal = getMagicStoneRarity(getMixTenths(mix), targetTenths, levelRef.current) === 'legendary'
    if (!wasInGoalRef.current && inGoal) {
      setGoalSignal((signal) => signal + 1)
      vibrate(35)
      const audio = goalSoundRef.current
      if (audio) {
        audio.currentTime = 0
        audio.volume = 0.6
        goalSoundStartedAtRef.current = performance.now()
        void audio.play().then(() => {
          if (!stirringAudioActiveRef.current || goalSoundRef.current !== audio) audio.pause()
        }).catch((error: unknown) => {
          if (stirringAudioActiveRef.current) console.warn('목표 구간 효과음을 재생하지 못했습니다.', error)
        })
      }
    }
    wasInGoalRef.current = inGoal
    renderedMixRef.current = mix
    setMixTenths(getMixTenths(mix))
    return true
  }

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (overlayOpen || imagesStatus !== 'ready' || pointerRef.current || (event.pointerType === 'mouse' && event.button !== 0)) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const centerX = rect.width / 2
    const centerY = rect.height / 2
    const distance = Math.hypot(x - centerX, y - centerY)
    if (distance > Math.min(rect.width, rect.height) / 2) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const now = performance.now()
    liquidRef.current?.stop()
    pointerRef.current = { id: event.pointerId, lastX: x, lastY: y, stirX: x, stirY: y, stirTime: now, lastRippleAt: now - 120, rippleDistance: 0 }
    motionRef.current.trail = [{ x: x / rect.width, y: y / rect.height, time: now }]
    motionRef.current.pointerX = x
    motionRef.current.pointerY = y
    motionRef.current.quadrant = getStirrerQuadrant(motionRef.current.quadrant, x, y, rect.width, rect.height)
    setIsStirring(true)
    vibrate(14)
  }

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const pointer = pointerRef.current
    if (overlayOpen || !pointer || pointer.id !== event.pointerId) return
    const rect = event.currentTarget.getBoundingClientRect()
    const centerX = rect.width / 2
    const centerY = rect.height / 2
    let x = event.clientX - rect.left
    let y = event.clientY - rect.top
    const radius = Math.min(rect.width, rect.height) / 2 - 3
    const offsetX = x - centerX
    const offsetY = y - centerY
    const distance = Math.hypot(offsetX, offsetY)
    if (distance > radius) {
      x = centerX + offsetX / distance * radius
      y = centerY + offsetY / distance * radius
    }
    const deltaX = x - pointer.lastX
    const deltaY = y - pointer.lastY
    const distanceMoved = Math.hypot(deltaX, deltaY)
    const now = performance.now()
    pointer.rippleDistance += distanceMoved
    if (distanceMoved > 0) {
      motionRef.current.trail.push({ x: x / rect.width, y: y / rect.height, time: now })
      if (motionRef.current.trail.length > 80) motionRef.current.trail.shift()
    }
    if (Math.hypot(x - pointer.stirX, y - pointer.stirY) > 0.2) {
      pendingRarityRef.current = null
      const soilRatio = materialIds.reduce((sum, id, index) => sum + (id === 'soil' ? ratios[index] : 0), 0)
      const windRatio = materialIds.reduce((sum, id, index) => sum + (id === 'wind' ? ratios[index] : 0), 0)
      const baseResponse = runeBoard ? 0.7 : 0.48 + windRatio * 0.009 - soilRatio * 0.0025
      const approach = getGoalApproachStrength(getMixTenths(liquidRef.current?.getMixPercentage() ?? 0), targetTenths, getMagicStoneGoalHalfWidth(levelRef.current))
      const response = baseResponse * (1 + approach * .8)
      const elapsed = Math.max(0.008, (now - pointer.stirTime) / 1000)
      stirSpeedRef.current = Math.min(1, Math.hypot(x - pointer.stirX, y - pointer.stirY) / Math.min(rect.width, rect.height) / elapsed)
      soundReleaseRef.current = null
      liquidRef.current?.stir(
        pointer.stirX / rect.width, pointer.stirY / rect.height,
        x / rect.width, y / rect.height,
        elapsed, response,
      )
      pendingStepTimeRef.current += elapsed
      pointer.stirX = x
      pointer.stirY = y
      pointer.stirTime = now
      movementVersionRef.current += 1
      lastMovementRef.current = now
      if (stirringSoundRef.current) {
        const audio = stirringSoundRef.current
        audio.playbackRate = 0.8 + stirSpeedRef.current * 0.35
        if (audio.paused) {
          audio.currentTime = 0
          audio.volume = 0.12 + stirSpeedRef.current * 0.24
          void audio.play().then(() => {
            if (!stirringAudioActiveRef.current || stirringSoundRef.current !== audio) audio.pause()
          }).catch((error: unknown) => {
            if (stirringAudioActiveRef.current) console.warn('젓기 효과음을 재생하지 못했습니다.', error)
          })
        }
      }
      if (!audioSourceRef.current) startSound()
    }
    if (now - pointer.lastRippleAt >= 120 && pointer.rippleDistance >= Math.min(rect.width, rect.height) * 0.012) {
      const speed = pointer.rippleDistance / Math.max(0.12, (now - pointer.lastRippleAt) / 1000)
      const strength = Math.min(1, 0.35 + speed / Math.min(rect.width, rect.height))
      addRipple(x / rect.width, y / rect.height, strength)
      pointer.lastRippleAt = now
      pointer.rippleDistance = 0
    }
    pointer.lastX = x
    pointer.lastY = y
    motionRef.current.pointerX = x
    motionRef.current.pointerY = y
    motionRef.current.quadrant = getStirrerQuadrant(motionRef.current.quadrant, x, y, rect.width, rect.height)
  }

  const endPointer = (event: PointerEvent<HTMLCanvasElement>) => {
    if (pointerRef.current?.id !== event.pointerId) return
    const soilRatio = materialIds.reduce((sum, id, index) => sum + (id === 'soil' ? ratios[index] : 0), 0)
    const windRatio = materialIds.reduce((sum, id, index) => sum + (id === 'wind' ? ratios[index] : 0), 0)
    stepPendingMovement(runeBoard ? 1.65 : 1.65 + soilRatio * 0.008 - windRatio * 0.006)
    pointerRef.current = null
    liquidRef.current?.release()
    soundReleaseRef.current = performance.now()
    if (wasInGoalRef.current) setGoalSignal((signal) => signal + 1)
    motionRef.current.trail = []
    stopSound()
    setIsStirring(false)
  }

  const preview = getCraftNamePreview(materialIds, ratios)
  const confirmedName = runeBoard?.leaderId
    ? createCraftedItem(materialIds, ratios, Math.random, runeBoard.leaderId)?.name
    : undefined
  const goalHalfWidth = getMagicStoneGoalHalfWidth(level)
  const goalStart = Math.max(0, targetTenths - goalHalfWidth)
  const goalEnd = Math.min(1000, targetTenths + goalHalfWidth)
  const inGoal = mixTenths >= goalStart && mixTenths <= goalEnd
  const stirBonus = getMagicStoneRarity(mixTenths, targetTenths, level)
  const a = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
  const powderCapacity = runeBoard && 'powderMark' in runeBoard ? runeBoard.powderAmount ?? 0 : legacyPowderCapacity.current
  const hasPowder = powderCapacity > 0

  const finishCraft = (snapshot: CrystalReveal) => {
    if (finishLockRef.current) return
    finishLockRef.current = true
    const result = onFinish(snapshot.liquidSnapshot, snapshot.mixTenths, frame, ornamentPosition, glowPaint)
    if (!result.ok) {
      const errorText = result.reason === 'insufficientMaterials'
        ? '재료가 부족합니다. 필요한 재료를 확인해 주세요.'
        : result.reason === 'storage'
          ? '제작 결과를 저장하지 못했습니다. 저장 공간을 확인한 뒤 다시 시도해 주세요.'
          : '재료와 배합 비율을 다시 확인해 주세요.'
      setNotice(errorText)
      finishLockRef.current = false
      return
    }
    vibrate(28)
  }

  const handleFinish = () => {
    if (finishLockRef.current) return
    const liquid = liquidRef.current
    if (!liquid) {
      setNotice('솥을 준비하고 있어요. 잠시 후 다시 시도해 주세요.')
      return
    }
    const currentMix = liquid.getMixPercentage()
    let liquidSnapshot: string
    try {
      const snapshot = document.createElement('canvas')
      snapshot.width = CRAFT_LIQUID_SIZE
      snapshot.height = CRAFT_LIQUID_SIZE
      const snapshotContext = snapshot.getContext('2d')
      if (!snapshotContext) throw new Error('Canvas context is unavailable')
      const base = snapshotContext.createImageData(CRAFT_LIQUID_SIZE, CRAFT_LIQUID_SIZE)
      const shaded = snapshotContext.createImageData(CRAFT_LIQUID_SIZE, CRAFT_LIQUID_SIZE)
      liquid.render(base.data, materialIdsRef.current.map((id) => colorChannels(getColor(id))))
      liquid.renderWithSheen(base.data, shaded.data)
      liquid.renderWithMist(shaded.data)
      snapshotContext.putImageData(shaded, 0, 0)
      liquidSnapshot = snapshot.toDataURL('image/png')
      if (!liquidSnapshot.startsWith('data:image/png;base64,')) throw new Error('PNG encoding failed')
    } catch (error) {
      console.error('마법석 이미지를 만들지 못했습니다.', error)
      setNotice('마법석 이미지를 만들지 못했습니다. 다시 시도해 주세요.')
      return
    }
    const finalMix = getMixTenths(currentMix)
    if (!pendingRarityRef.current || pendingRarityRef.current.mixTenths !== finalMix) {
      pendingRarityRef.current = { mixTenths: finalMix, rarity: runeBoard?.version === 9
        ? rollMagicStoneRarity(finalMix, targetTenths, levelRef.current, getRuneConnectionScore(runeBoard))
        : getMagicStoneRarity(finalMix, targetTenths, levelRef.current) }
    }
    const snapshot = { liquidSnapshot, mixTenths: finalMix, rarity: pendingRarityRef.current.rarity }
    const saved = onCrystalReveal(snapshot)
    if (!saved.ok) {
      setNotice(saved.reason === 'storage'
        ? '마법석의 제작 상태를 저장하지 못했습니다. 저장 공간을 확인한 뒤 다시 시도해 주세요.'
        : '마법석의 제작 정보를 확인하지 못했습니다. 세공판을 확인한 뒤 다시 시도해 주세요.')
      return
    }
    stopStirringAudio()
    awakeningSoundRef.current = startAwakeningSound(true)
    setRevealSnapshot(snapshot)
  }

  const continueAfterReveal = () => {
    if (!revealSnapshot) return
    if (!hasPowder && !runeBoard?.ornament) {
      finishCraft(revealSnapshot)
      return
    }
    setCustomizationStarted(true)
    setIsCustomizing(true)
    setFrameStep(hasPowder ? 'powder' : 'ornament')
  }

  const closeFrame = () => {
    if (isOrnamentDragging || isPainting) return
    setIsCustomizing(false)
  }

  const confirmFrame = () => {
    if (finishLockRef.current || !revealSnapshot || isOrnamentDragging || isPainting) return
    if (frameStep === 'powder' && runeBoard?.ornament) {
      setFrameStep('ornament')
      return
    }
    finishCraft(revealSnapshot)
  }

  return (
    <div className="craft-stir-screen absolute inset-0 overflow-hidden bg-[#211d2b]">
      <div ref={backgroundRef} aria-hidden={overlayOpen || undefined}>
      <img src={a('assets/background/make2_back.png')} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover" draggable={false} />
      <TopBar title="솥 젓기" hideResources onBack={() => { stopSound(); onBack() }} />

      <div className="absolute inset-x-0 bottom-[98px] top-[120px] flex flex-col items-center px-5 text-center">
        <h1 className="relative z-[2] text-[22px] font-bold text-[#f4dfbb] drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]">드래그하여 저어 주세요</h1>

        <div className="relative mt-5 aspect-[1224/1134] w-[min(153vw,612px)] shrink-0 scale-100">
          <img src={a('assets/particle/pot_top.png')} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" draggable={false} />
          <canvas
            ref={canvasRef}
            role="application"
            aria-label="솥 안을 드래그해 배합물을 저으세요"
            data-suppress-tap-sfx="true"
            className="absolute left-[15%] top-[10.2%] z-[1] h-[75.56%] w-[70%] touch-none rounded-full"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endPointer}
            onPointerCancel={endPointer}
            onLostPointerCapture={endPointer}
          />
          <div aria-hidden className="craft-goal-rim" style={{ opacity: isStirring ? goalApproach : inGoal ? 1 : 0 }} />
          {goalSignal > 0 && inGoal && <div key={goalSignal} aria-hidden className="craft-goal-spark" />}
          {imagesStatus !== 'ready' && (
            <div role={imagesStatus === 'error' ? 'alert' : 'status'} className="pointer-events-none absolute bottom-[22%] left-1/2 z-[2] -translate-x-1/2 whitespace-nowrap rounded-full border border-white/15 bg-black/45 px-3 py-1 text-[11px] text-white/85">
              {imagesStatus === 'loading' ? '젓개 불러오는 중' : '젓개 이미지를 불러오지 못했습니다'}
            </div>
          )}
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] flex flex-col items-center">
          <div className="w-[90%] max-w-[380px] rounded-xl border border-white/10 bg-black/45 px-4 py-3">
            <div className="mb-2 flex items-center justify-between text-[15px] font-semibold text-[#f5e8d1]">
              <span>혼합도</span>
              <span className="text-[18px] tabular-nums">{(mixTenths / 10).toFixed(1)}%</span>
            </div>
            <div role="meter" aria-label="혼합도" aria-valuemin={0} aria-valuemax={100} aria-valuenow={mixTenths / 10} aria-valuetext={`혼합도 ${(mixTenths / 10).toFixed(1)}%, 목표 구간 ${(goalStart / 10).toFixed(1)}%에서 ${(goalEnd / 10).toFixed(1)}%`} className="relative h-4 rounded-full border border-white/20 bg-[#30263b]">
              <div className="absolute inset-y-0 rounded-full bg-gradient-to-r from-[#ad8cd5] to-[#f6dc9a]" style={{ width: `${mixTenths / 10}%` }} />
              <div className="absolute -inset-y-[2px] rounded-full border border-[#fff0b8]/80 bg-[#f7d888]/65 shadow-[0_0_10px_rgba(255,215,132,0.65)]" style={{ left: `${goalStart / 10}%`, width: `${(goalEnd - goalStart) / 10}%` }} />
              <div className="absolute top-1/2 h-6 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#8b6742] bg-[#fff8dd] shadow-[0_0_8px_rgba(255,245,204,0.9)]" style={{ left: `${mixTenths / 10}%` }} />
            </div>
            <div className="mt-2 text-center text-[12px] text-[#e9d8b6]/75" aria-live="polite">
              {runeBoard?.version === 9 && canFinish && stirBonus !== 'common' ? `${SPIRIT_RARITY_TOKENS[stirBonus].ko} 확률 상승 (+5%p)` : '빛나는 구간에서 손을 떼 보세요'}
            </div>
          </div>

          {preview && (
            <div aria-live="polite" className="mt-3 min-h-[20px] text-center text-[12px] font-semibold text-[#f2dfbe] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
              {confirmedName ?? (preview.candidateNames.length === 1 ? preview.candidateNames[0] : `${preview.baseName} (수식어는 완성 후 결정)`)}
            </div>
          )}
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-[34px] flex flex-col items-center">
        <CraftActionButton onClick={handleFinish} disabled={!canFinish || isStirring}>결정 만들기</CraftActionButton>
      </div>
      </div>

      {revealSnapshot && crystalSeed !== undefined && (
        <CrystalAwakening materialIds={materialIds} ratios={ratios}
          modifierMaterialId={runeBoard?.leaderId ?? materialIds[0]} liquidSnapshot={revealSnapshot.liquidSnapshot}
          crystalSeed={crystalSeed} frame={frame} name={confirmedName ?? preview?.candidateNames[0] ?? '마법석'}
          rarity={revealSnapshot.rarity ?? getMagicStoneRarity(revealSnapshot.mixTenths, targetTenths, level)}
          initiallyRevealed={false}
          audioPlayback={awakeningSoundRef.current ?? undefined}
          mixTenths={revealSnapshot.mixTenths} targetTenths={targetTenths} onContinue={continueAfterReveal}
          previewRuneBoard={customizationStarted ? runeBoard : undefined}
          previewPaint={customizationStarted ? glowPaint : null} ornamentPosition={ornamentPosition}
          customization={isCustomizing ? (
           <div className="frame-picker-content" onKeyDown={(event) => { if (event.key === 'Escape') closeFrame() }}>
             <h3 className="frame-picker-title">{frameStep === 'ornament' ? '빛 효과 위치 선택' : '가루 바르기'}</h3>
              {frameStep === 'ornament' && runeBoard?.ornament ? <OrnamentPositionPicker materialIds={materialIds}
               modifierMaterialId={runeBoard.leaderId ?? materialIds[0]} craftRatios={ratios} liquidSnapshot={revealSnapshot.liquidSnapshot}
                runeBoard={runeBoard} glowType={glowPaint?.type} glowPoints={glowPaint?.points} frame={frame} crystalSeed={crystalSeed} position={ornamentPosition} onChange={setOrnamentPosition}
                onDraggingChange={setIsOrnamentDragging} /> : frameStep === 'powder' ? <StonePowderPainter materialIds={materialIds}
               modifierMaterialId={runeBoard?.leaderId ?? materialIds[0]} craftRatios={ratios} liquidSnapshot={revealSnapshot.liquidSnapshot}
                runeBoard={runeBoard} frame={frame} crystalSeed={crystalSeed} paint={glowPaint} capacity={powderCapacity} onDraggingChange={setIsPainting}
                onChange={next => {
                  if (onGlowPaintChange && !onGlowPaintChange(next)) return false
                  setGlowPaint(next)
                  return true
                }} /> : null}
              {frameStep === 'ornament' && hasPowder && <button type="button" className="frame-picker-back" onClick={() => setFrameStep('powder')}>가루 다시 바르기</button>}
              <button type="button" onClick={confirmFrame} disabled={isOrnamentDragging || isPainting} className="frame-picker-confirm">{frameStep === 'powder' && runeBoard?.ornament ? '빛 효과 위치 정하기' : '완성하기'}</button>
              <button type="button" className="frame-picker-back" disabled={isOrnamentDragging || isPainting} onClick={closeFrame}>완료 화면으로</button>
            </div>
           ) : undefined} />
      )}

      {notice && (
        <div className="absolute inset-0 z-[80] flex items-center justify-center bg-black/60 px-6" role="alertdialog" aria-modal="true">
          <div className="w-full max-w-[320px] rounded-2xl border border-[#e3cfa9]/35 bg-[rgba(14,12,18,0.96)] px-5 py-5 text-center shadow-[0_18px_45px_rgba(0,0,0,0.55)]">
            <div className="text-[13px] tracking-[0.15em] text-[#e8d5b3]/80">제작 안내</div>
            <p className="mt-3 text-[14px] leading-[1.65] text-[#f1e4cd]">{notice}</p>
            <button type="button" onClick={() => setNotice(null)} className="mt-5 inline-flex h-10 min-w-[110px] items-center justify-center rounded-full border border-[#d6b88f]/45 bg-[rgba(104,78,44,0.56)] px-5 text-[13px] font-semibold text-[#f8e4c3]">
              확인
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
