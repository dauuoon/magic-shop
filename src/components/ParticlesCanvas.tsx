import { useEffect, useRef } from 'react'
import type { Weather } from '../data/gameDay'

type Particle = {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  life: number
  maxLife: number
  crystal: boolean
}

type Props = {
  density?: number
  baseAlpha?: number // baseline opacity at glow core
  swingAlpha?: number // additional opacity that oscillates
  sizeScale?: number // scales particle size and gradient radius
  weather?: Weather
}

export default function ParticlesCanvas({ density = 0.00006, baseAlpha = 0.1, swingAlpha = 0.4, sizeScale = 1, weather = 'clear' }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const anim = useRef<number>()

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    let particles: Particle[] = []

    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      const { clientWidth, clientHeight } = canvas
      canvas.width = Math.floor(clientWidth * dpr)
      canvas.height = Math.floor(clientHeight * dpr)
      ctx.scale(dpr, dpr)

      const count = Math.floor(clientWidth * clientHeight * density * (weather === 'wind' ? 1.8 : weather === 'rain' ? 1.4 : 1))
      particles = Array.from({ length: count }, (_, index) => spawn(clientWidth, clientHeight, index, count, true))
    }

    const spawn = (w: number, h: number, index: number, count: number, stagger = false): Particle => {
      const rows = Math.max(1, Math.round(Math.sqrt(count * h / w)))
      const row = Math.floor(index * rows / count)
      const rowStart = Math.ceil(row * count / rows)
      const columns = Math.ceil((row + 1) * count / rows) - rowStart
      const maxLife = weather === 'rain' ? 110 + Math.random() * 80 : 260 + Math.random() * 240
      return {
        x: weather === 'wind' ? (index - rowStart + 0.15 + Math.random() * 0.7) * w / columns : Math.random() * w,
        y: weather === 'wind' ? (row + 0.15 + Math.random() * 0.7) * h / rows : Math.random() * h,
        vx: weather === 'rain' ? 0.06 + Math.random() * 0.1 : (Math.random() - 0.5) * 0.12,
        vy: weather === 'rain' ? 3 + Math.random() * 1.5 : weather === 'wind' ? 0.3 + Math.random() * 0.5 : (Math.random() - 0.5) * 0.12,
        size: weather === 'wind' ? 0.45 + Math.random() ** 1.5 * 2.2 : Math.random() * 0.9 + 0.4,
        life: stagger && weather !== 'clear' ? Math.random() * maxLife : 0,
        maxLife,
        crystal: weather === 'wind' && index % 8 === 0,
      }
    }

    let w = 0, h = 0
    const draw = () => {
      const cw = canvas.clientWidth
      const ch = canvas.clientHeight
      if (cw !== w || ch !== h) {
        w = cw; h = ch
        ctx.setTransform(1,0,0,1,0,0)
        const dpr = window.devicePixelRatio || 1
        canvas.width = Math.floor(cw * dpr)
        canvas.height = Math.floor(ch * dpr)
        ctx.scale(dpr, dpr)
      }

      ctx.clearRect(0, 0, cw, ch)
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i]
        p.x += p.vx + (weather === 'wind' ? Math.sin(p.life / 45 + p.y / 70) * 0.35 : 0)
        p.y += p.vy
        p.life++
        if (p.x < 0) p.x = cw
        if (p.x > cw) p.x = 0
        if (p.y < 0) p.y = ch
        if (p.y > ch) p.y = 0
        if (p.life > p.maxLife) particles[i] = spawn(cw, ch, i, particles.length)

        const phase = Math.sin((p.life / p.maxLife) * Math.PI)
        if (weather === 'rain') {
          ctx.strokeStyle = `rgba(190, 213, 225, ${Math.max(0, phase) * (0.5 + p.size * 0.28)})`
          ctx.lineWidth = 0.65 + p.size * 0.5
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x - 0.5, p.y - (10 + p.size * 6))
          ctx.stroke()
          continue
        }
        if (weather === 'wind') {
          const opacity = Math.max(0, phase) * Math.min(0.9, 0.3 + p.size * 0.25)
          if (p.crystal) {
            const radius = Math.max(3, p.size * 2) * sizeScale
            ctx.strokeStyle = `rgba(255, 247, 224, ${opacity})`
            ctx.lineWidth = 0.8
            ctx.beginPath()
            for (let arm = 0; arm < 6; arm++) {
              const angle = arm * Math.PI / 3
              const x = Math.cos(angle), y = Math.sin(angle)
              ctx.moveTo(p.x, p.y)
              ctx.lineTo(p.x + x * radius, p.y + y * radius)
              for (const side of [-1, 1]) {
                ctx.moveTo(p.x + x * radius * 0.65, p.y + y * radius * 0.65)
                ctx.lineTo(p.x + x * radius * 0.45 - y * radius * 0.2 * side, p.y + y * radius * 0.45 + x * radius * 0.2 * side)
              }
            }
            ctx.stroke()
            continue
          }
          ctx.fillStyle = `rgba(255, 247, 224, ${opacity})`
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size * sizeScale, 0, Math.PI * 2)
          ctx.fill()
          continue
        }
        const alpha = baseAlpha + swingAlpha * phase
        const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 5 * sizeScale)
        gradient.addColorStop(0, `rgba(255, 230, 180, ${alpha})`)
        gradient.addColorStop(1, 'rgba(255, 230, 180, 0)')
        ctx.fillStyle = gradient
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.size * 1.4 * sizeScale, 0, Math.PI * 2)
        ctx.fill()
      }

      anim.current = requestAnimationFrame(draw)
    }

    resize()
    draw()
    window.addEventListener('resize', resize)
    return () => {
      if (anim.current) cancelAnimationFrame(anim.current)
      window.removeEventListener('resize', resize)
    }
  }, [density, baseAlpha, swingAlpha, sizeScale, weather])

  return <canvas ref={ref} className="absolute inset-0 w-full h-full" />
}
