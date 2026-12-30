import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import useAppStore from '../lib/store'
import { DEFAULT_SCENE_PROJECT, getEditorProject, resolveSceneAsset, subscribeToEditorProject } from '../lib/screenEditor'
import type { GameScreen, SceneProject } from '../lib/screenEditor'
import type { Weather } from '../data/gameDay'
import { controlAudio } from '../lib/audioSettings'

const WEATHER_BGM: Record<Weather, string> = {
  clear: `${import.meta.env.BASE_URL}assets/sound/bgm1_default.mp3`,
  rain: `${import.meta.env.BASE_URL}assets/sound/bgm1_rain.mp3`,
  wind: `${import.meta.env.BASE_URL}assets/sound/bgm1_wind.mp3`,
}
const BGM_MAGIC = `${import.meta.env.BASE_URL}assets/sound/magic_bgm.mp3`
const BGM_EXPEDITION = `${import.meta.env.BASE_URL}assets/sound/expedition_bgm.mp3`
const BGM_EXPEDITION_HIDDEN = `${import.meta.env.BASE_URL}assets/sound/expedition_hidden_bgm.mp3`
const MAP_AMBIENCE: Record<string, string> = {
  map1: 'bug.mp3',
  map2: 'wind.mp3',
  map3: 'ice.mp3',
  map4: 'fire.mp3',
  map5: 'water.mp3',
}

export function prepareBgmTrack(audio: HTMLAudioElement, source: string | null, volume: number) {
  if (audio.getAttribute('src') !== source) {
    audio.pause()
    if (source) audio.setAttribute('src', source)
    else {
      audio.removeAttribute('src')
      audio.load()
    }
  }
  audio.volume = volume
}

export function getBgmSelection(screen: GameScreen, hiddenStage: boolean, project: SceneProject, weather: Weather = 'clear') {
  const page = screen === 'main' ? project.pages.find(entry => entry.id === 'main')
    : project.pages.find(entry => entry.gameScreen === screen)
  const defaultPage = DEFAULT_SCENE_PROJECT.pages.find(entry => entry.gameScreen === screen)
  const hasCustomBgm = screen === 'main' ? Boolean(page) : Boolean(page && page.bgm !== defaultPage?.bgm)
  const isMap = screen in MAP_AMBIENCE
  const isExpedition = screen === 'expedition' || isMap
  const hasScreenMusic = isExpedition || screen === 'sale' || screen === 'auction'
  const music = !hasScreenMusic ? WEATHER_BGM[weather]
    : hasCustomBgm ? page?.bgm ? resolveSceneAsset(page.bgm) : null
      : isExpedition ? isMap && hiddenStage ? BGM_EXPEDITION_HIDDEN : BGM_EXPEDITION
        : BGM_MAGIC
  const baseVolume = !hasScreenMusic || hasCustomBgm ? 0.35 : isExpedition ? 0.5 : 0.25
  const volume = screen === 'bag' ? baseVolume * .65 : baseVolume
  const ambience = screen === 'auction' ? `${import.meta.env.BASE_URL}assets/sound/auction-ambience.mp3`
    : !hasCustomBgm && isMap ? `${import.meta.env.BASE_URL}assets/sound/${MAP_AMBIENCE[screen]}` : null
  return { music, volume, ambience }
}

function playWithRetry(audio: HTMLAudioElement) {
  let active = true
  const removeRetry = () => {
    window.removeEventListener('pointerdown', retry)
    window.removeEventListener('keydown', retry)
  }
  const play = () => {
    if (!audio.paused) return
    void audio.play().catch((error: unknown) => {
      if (!active) return
      console.warn('배경음을 재생하지 못했습니다.', error)
      window.addEventListener('pointerdown', retry, { once: true })
      window.addEventListener('keydown', retry, { once: true })
    })
  }
  const retry = () => {
    removeRetry()
    play()
  }
  play()
  return () => { active = false; removeRetry() }
}

export default function BgmPlayer({ enabled }: { enabled: boolean }) {
  const musicRef = useRef<HTMLAudioElement | null>(null)
  const ambienceRef = useRef<HTMLAudioElement | null>(null)
  const weatherPosition = useRef<{ source: string; time: number } | null>(null)
  const [temporarilyPaused, setTemporarilyPaused] = useState(false)
  const screen = useAppStore(state => state.screen)
  const activeHiddenStage = useAppStore(state => state.activeHiddenStage)
  const weather = useAppStore(state => state.gameDay.weather)
  const project = useSyncExternalStore(subscribeToEditorProject, getEditorProject, getEditorProject)
  const { music, volume, ambience } = getBgmSelection(screen, activeHiddenStage !== null, project, weather)

  useEffect(() => {
    const musicAudio = controlAudio(new Audio(), 'music')
    const ambienceAudio = controlAudio(new Audio(), 'sfx')
    musicAudio.loop = true
    ambienceAudio.loop = true
    musicRef.current = musicAudio
    ambienceRef.current = ambienceAudio
    return () => {
      for (const audio of [musicAudio, ambienceAudio]) {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
      }
      musicRef.current = null
      ambienceRef.current = null
    }
  }, [])

  useEffect(() => {
    const audio = musicRef.current
    if (!audio) return
    const weatherSource = WEATHER_BGM[weather]
    if (weatherPosition.current?.source !== weatherSource) weatherPosition.current = null
    const changeTrack = (nextVolume: number) => {
      const currentSource = audio.getAttribute('src')
      if (currentSource !== music && currentSource === weatherSource) {
        weatherPosition.current = { source: weatherSource, time: audio.currentTime }
      }
      prepareBgmTrack(audio, music, nextVolume)
      if (currentSource !== music && music === weatherSource && weatherPosition.current) {
        audio.currentTime = weatherPosition.current.time
      }
    }
    if (!enabled || temporarilyPaused) {
      audio.pause()
      changeTrack(volume)
      return
    }

    let active = true
    let frame = 0
    let stopRetry = () => {}
    const fade = (target: number, done?: () => void) => {
      const start = performance.now()
      const from = audio.volume
      const step = (now: number) => {
        if (!active) return
        const progress = Math.max(0, Math.min(1, (now - start) / 700))
        audio.volume = from + (target - from) * progress
        if (progress < 1) frame = requestAnimationFrame(step)
        else done?.()
      }
      frame = requestAnimationFrame(step)
    }
    const switchTrack = () => {
      changeTrack(0)
      if (music) {
        stopRetry = playWithRetry(audio)
        fade(volume)
      }
    }
    if (audio.getAttribute('src') !== music) {
      if (audio.getAttribute('src') && !audio.paused) fade(0, switchTrack)
      else switchTrack()
    } else {
      if (music) {
        stopRetry = playWithRetry(audio)
        if (audio.volume !== volume) fade(volume)
      }
    }
    return () => {
      active = false
      cancelAnimationFrame(frame)
      stopRetry()
    }
  }, [enabled, temporarilyPaused, music, volume, weather])

  useEffect(() => {
    const audio = ambienceRef.current
    if (!audio) return
    prepareBgmTrack(audio, ambience, 0.28)
    if (temporarilyPaused || !ambience) {
      audio.pause()
      return
    }
    return playWithRetry(audio)
  }, [temporarilyPaused, ambience])

  useEffect(() => {
    const pause = () => {
      musicRef.current?.pause()
      ambienceRef.current?.pause()
      setTemporarilyPaused(true)
    }
    const resume = () => setTemporarilyPaused(false)
    window.addEventListener('spiria:pause-bgm-temp', pause)
    window.addEventListener('spiria:resume-bgm-temp', resume)
    return () => {
      window.removeEventListener('spiria:pause-bgm-temp', pause)
      window.removeEventListener('spiria:resume-bgm-temp', resume)
    }
  }, [])

  return null
}
