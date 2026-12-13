import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { CRAFTING_MATERIALS } from '../data/items'
import { getCraftNamePreview, getStirPresetRatios, STIR_RATIO_PRESETS } from '../data/itemCrafting'
import type { CraftRatios } from '../data/itemCrafting'
import { MATERIAL_COLOR_STOPS } from '../data/materialColors'
import { CRAFT_LIQUID_SIZE, CraftLiquid } from '../lib/craftLiquid'
import { getRippleFrame } from '../lib/craftRipple'
import type { CraftRipple } from '../lib/craftRipple'
import { getStirrerQuadrant, STIRRER_IMAGES } from '../lib/craftStirrer'
import type { StirrerQuadrant } from '../lib/craftStirrer'
import TopBar from './TopBar'

type Props = {
  materialIds: [string, string, string]
  ratios: CraftRatios
  onRatiosChange: (ratios: CraftRatios) => void
  onBack: () => void
  onFinish: () => { ok: boolean; reason?: string }
}

type StirMotion = {
  ripples: CraftRipple[]
  pointerX: number
  pointerY: number
  quadrant: StirrerQuadrant
  movementDirection: number
}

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

export default function CraftStirScreen({ materialIds, ratios, onRatiosChange, onBack, onFinish }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const motionRef = useRef<StirMotion>({
    ripples: [],
    pointerX: 0,
    pointerY: 0,
    quadrant: 'topLeft',
    movementDirection: 0,
  })
  const stirrerImagesRef = useRef<Partial<Record<StirrerQuadrant, HTMLImageElement>>>({})
  const [imagesStatus, setImagesStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const liquidRef = useRef<CraftLiquid | null>(null)
  if (!liquidRef.current) liquidRef.current = new CraftLiquid(ratios)
  const materialIdsRef = useRef(materialIds)
  const ratiosRef = useRef(ratios)
  const pointerRef = useRef<{ id: number; lastX: number; lastY: number; lastTime: number; lastRippleAt: number; rippleDistance: number } | null>(null)
  const lastMovementRef = useRef(0)
  const audioContextRef = useRef<AudioContext | null>(null)
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null)
  const audioGainRef = useRef<GainNode | null>(null)
  const audioFilterRef = useRef<BiquadFilterNode | null>(null)
  const finishLockRef = useRef(false)
  const [isStirring, setIsStirring] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  materialIdsRef.current = materialIds
  ratiosRef.current = ratios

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
    liquidRef.current = new CraftLiquid(ratios)
    motionRef.current.ripples = []
  }, [materialIds.join('|'), ratios.join('|')])

  useEffect(() => {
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
      const damping = 1.65 + soilRatio * 0.008 - windRatio * 0.006

      const audioContext = audioContextRef.current
      const gain = audioGainRef.current
      const filter = audioFilterRef.current
      if (audioContext && audioContext.state !== 'closed' && gain && filter) {
        const age = Math.max(0, time - lastMovementRef.current)
        const strength = Math.exp(-Math.max(0, age - 80) / 160)
        gain.gain.setTargetAtTime((0.025 + soilRatio * 0.00015) * strength, audioContext.currentTime, 0.06)
        const mix = liquid?.getMixAt(motion.pointerX / width, motion.pointerY / height) ?? 0
        filter.frequency.setTargetAtTime(180 + windRatio * 16 + mix * 300, audioContext.currentTime, 0.08)
        if (age > 1000) stopSound()
      }

      context.clearRect(0, 0, width, height)
      if (radius > 0 && liquid) {
        liquid.step(dt, damping)
        liquid.render(pixels.data, ids.map((id) => colorChannels(getColor(id))))
        surfaceContext.putImageData(pixels, 0, 0)
        context.save()
        context.beginPath()
        context.arc(centerX, centerY, radius, 0, Math.PI * 2)
        context.clip()

        context.imageSmoothingEnabled = true
        context.drawImage(surface, centerX - radius, centerY - radius, radius * 2, radius * 2)
        const shading = context.createRadialGradient(centerX - radius * 0.22, centerY - radius * 0.34, 0, centerX, centerY, radius)
        shading.addColorStop(0, 'rgba(255,255,255,0.12)')
        shading.addColorStop(0.55, 'rgba(30,20,45,0.12)')
        shading.addColorStop(1, 'rgba(15,10,25,0.55)')
        context.fillStyle = shading
        context.fillRect(0, 0, width, height)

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
        const spoonX = motion.pointerX
        const spoonY = motion.pointerY
        const movementAge = Math.max(0, time - lastMovementRef.current)
        const wakeStrength = lastMovementRef.current ? Math.exp(-movementAge / 300) : 0
        if (wakeStrength > 0.01) {
          context.save()
          context.translate(spoonX, spoonY)
          context.rotate(motion.movementDirection)
          context.beginPath()
          context.ellipse(-radius * 0.055, 0, radius * 0.09, radius * 0.045, 0, Math.PI * 0.55, Math.PI * 1.45)
          context.lineWidth = Math.max(0.8, radius * 0.008)
          context.strokeStyle = `rgba(255, 246, 224, ${wakeStrength * 0.5})`
          context.stroke()
          context.restore()
        }

        const image = stirrerImagesRef.current[motion.quadrant]
        if (image) {
          const asset = STIRRER_IMAGES[motion.quadrant]
          const scale = radius * 0.32 / asset.handleWidth
          context.drawImage(image, spoonX - asset.contactX * scale, spoonY - asset.contactY * scale, image.naturalWidth * scale, image.naturalHeight * scale)
          context.beginPath()
          context.ellipse(spoonX, spoonY, radius * 0.05, radius * 0.018, 0, 0, Math.PI)
          context.lineWidth = Math.max(0.8, radius * 0.006)
          context.strokeStyle = 'rgba(255, 245, 220, 0.6)'
          context.stroke()
        }
        context.restore()
      }

      frameId = window.requestAnimationFrame(draw)
    }

    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    frameId = window.requestAnimationFrame(draw)
    return () => {
      observer.disconnect()
      window.cancelAnimationFrame(frameId)
    }
  }, [])

  useEffect(() => () => {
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

  const stopSound = () => {
    const source = audioSourceRef.current
    const gain = audioGainRef.current
    const audioContext = audioContextRef.current
    if (!source || !gain || !audioContext) return
    gain.gain.cancelScheduledValues(audioContext.currentTime)
    gain.gain.setTargetAtTime(0, audioContext.currentTime, 0.025)
    try {
      source.stop(audioContext.currentTime + 0.12)
    } catch {
      // The sound may already be stopping after pointer cancellation.
    }
    audioSourceRef.current = null
    audioGainRef.current = null
    audioFilterRef.current = null
  }

  const addRipple = (x: number, y: number, strength: number) => {
    motionRef.current.ripples.push({ x, y, age: 0, strength })
    if (motionRef.current.ripples.length > 12) motionRef.current.ripples.shift()
  }

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (imagesStatus !== 'ready' || pointerRef.current || (event.pointerType === 'mouse' && event.button !== 0)) return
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
    pointerRef.current = { id: event.pointerId, lastX: x, lastY: y, lastTime: now, lastRippleAt: now - 120, rippleDistance: 0 }
    motionRef.current.pointerX = x
    motionRef.current.pointerY = y
    motionRef.current.quadrant = getStirrerQuadrant(motionRef.current.quadrant, x, y, rect.width, rect.height)
    setIsStirring(true)
    vibrate(14)
  }

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const pointer = pointerRef.current
    if (!pointer || pointer.id !== event.pointerId) return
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
    if (distanceMoved > 0.2) {
      const soilRatio = materialIds.reduce((sum, id, index) => sum + (id === 'soil' ? ratios[index] : 0), 0)
      const windRatio = materialIds.reduce((sum, id, index) => sum + (id === 'wind' ? ratios[index] : 0), 0)
      const response = 0.48 + windRatio * 0.009 - soilRatio * 0.0025
      liquidRef.current?.stir(
        pointer.lastX / rect.width, pointer.lastY / rect.height,
        x / rect.width, y / rect.height,
        (now - pointer.lastTime) / 1000, response,
      )
      motionRef.current.movementDirection = Math.atan2(deltaY, deltaX)
      lastMovementRef.current = now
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
    pointer.lastTime = now
    motionRef.current.pointerX = x
    motionRef.current.pointerY = y
    motionRef.current.quadrant = getStirrerQuadrant(motionRef.current.quadrant, x, y, rect.width, rect.height)
  }

  const endPointer = (event: PointerEvent<HTMLCanvasElement>) => {
    if (pointerRef.current?.id !== event.pointerId) return
    pointerRef.current = null
    setIsStirring(false)
  }

  const preview = getCraftNamePreview(materialIds, ratios)
  const isRecipePreset = ['star', 'soil', 'wind'].every((id) => materialIds.includes(id))
  const a = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`

  const handleFinish = () => {
    if (finishLockRef.current) return
    finishLockRef.current = true
    const result = onFinish()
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

  return (
    <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_50%_37%,#51415e_0%,#211d2b_57%,#100e17_100%)]">
      <TopBar title="솥 젓기" hideResources onBack={() => { stopSound(); onBack() }} />

      <div className="absolute inset-x-0 top-[105px] flex flex-col items-center px-5 text-center">
        <h1 className="text-[20px] font-bold text-[#f4dfbb] drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]">천천히 저어 주세요</h1>

        <div className="relative mt-5 h-[min(138vw,510px)] w-[min(138vw,510px)] rounded-full border-[11px] border-[#302631] bg-[linear-gradient(145deg,#dbc7a1,#79614c_30%,#2d2530_72%,#15131b)] p-[10px] shadow-[0_25px_55px_rgba(0,0,0,0.55),inset_0_3px_8px_rgba(255,255,255,0.24)]">
          <div className="absolute inset-[8px] rounded-full border-[5px] border-[#bca17d]/85 shadow-[inset_0_0_0_3px_rgba(25,20,27,0.8),0_0_20px_rgba(224,190,133,0.14)]" />
          <canvas
            ref={canvasRef}
            role="application"
            aria-label="솥 안을 드래그해 배합물을 저으세요"
            data-suppress-tap-sfx="true"
            className="relative z-[1] h-full w-full touch-none rounded-full border border-[#17141d] shadow-[inset_0_7px_18px_rgba(0,0,0,0.75)]"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endPointer}
            onPointerCancel={endPointer}
            onLostPointerCapture={endPointer}
          />
          {!isStirring && (
            <div className="pointer-events-none absolute bottom-[27px] left-1/2 z-[2] -translate-x-1/2 whitespace-nowrap rounded-full border border-white/15 bg-black/45 px-3 py-1 text-[11px] text-white/85">
              {imagesStatus === 'loading' ? '젓개 불러오는 중' : imagesStatus === 'error' ? '젓개 이미지를 불러오지 못했습니다' : '드래그하여 젓기'}
            </div>
          )}
        </div>

        <div className="mt-5 flex w-full max-w-[360px] items-center justify-center gap-2">
          {materialIds.map((id, index) => {
            const material = CRAFTING_MATERIALS.find((entry) => entry.id === id)
            return (
              <div key={id} className="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-black/25 px-2 py-2 text-[12px] font-semibold text-[#f5e8d1]">
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full shadow-[0_0_8px_rgba(255,255,255,0.25)]" style={{ backgroundColor: getColor(id) }} />
                <span className="truncate">{material?.name ?? id} {ratios[index]}%</span>
              </div>
            )
          })}
        </div>

        {isRecipePreset && (
          <div className="mt-3 flex w-full max-w-[360px] gap-2" aria-label="배합 비교 프리셋">
            {STIR_RATIO_PRESETS.map((preset) => {
              const presetRatios = getStirPresetRatios(materialIds, preset.id)
              const selected = presetRatios?.every((ratio, index) => ratio === ratios[index]) ?? false
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => { if (presetRatios) onRatiosChange(presetRatios) }}
                  className={`min-h-[42px] flex-1 rounded-xl border px-2 text-[11px] font-bold leading-tight transition-colors ${selected ? 'border-[#f2d18a] bg-[#775d43]/80 text-[#fff1d2]' : 'border-white/15 bg-black/25 text-white/75'}`}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>
        )}

        {preview && (
          <div aria-live="polite" className="mt-3 min-h-[20px] text-center text-[12px] font-semibold text-[#f2dfbe]">
            {preview.candidateNames.length === 1 ? preview.candidateNames[0] : `${preview.candidateNames.join(' / ')} 중 하나`}
          </div>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-[34px] flex flex-col items-center px-6">
        <button
          type="button"
          onClick={handleFinish}
          className="relative h-[58px] w-full max-w-[300px] overflow-hidden rounded-2xl border-2 border-[#e5c986] shadow-[0_8px_24px_rgba(0,0,0,0.4)] active:scale-[0.98]"
        >
          <img src={a('assets/particle/btn_bg_purple.png')} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" draggable={false} />
          <span className="relative z-[1] text-[17px] font-extrabold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]">완성하기</span>
        </button>
      </div>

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
