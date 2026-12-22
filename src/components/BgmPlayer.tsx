import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import useAppStore from '../lib/store'
import { DEFAULT_SCENE_PROJECT, MAIN_BGM_SCREENS, getEditorProject, resolveSceneAsset, subscribeToEditorProject } from '../lib/screenEditor'
import type { GameScreen, SceneProject } from '../lib/screenEditor'

const BGM_MAIN = `${import.meta.env.BASE_URL}assets/sound/bgm1.mp3`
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

export function getBgmSelection(screen: GameScreen, hiddenStage: boolean, project: SceneProject) {
  const mainPage = project.pages.find(entry => entry.id === 'main')
  const page = screen === 'main' ? project.pages.find(entry => entry.id === 'main')
    : project.pages.find(entry => entry.gameScreen === screen)
  const defaultPage = DEFAULT_SCENE_PROJECT.pages.find(entry => entry.gameScreen === screen)
  const customBgm = screen === 'main'
    ? page?.bgm
    : page && page.bgm !== defaultPage?.bgm ? page.bgm : undefined
  const hasCustomBgm = screen === 'main' ? Boolean(page) : Boolean(page && page.bgm !== defaultPage?.bgm)
  const isMap = screen in MAP_AMBIENCE
  const isExpedition = screen === 'expedition' || isMap
  const sharesMainBgm = !hasCustomBgm && MAIN_BGM_SCREENS.has(screen) && Boolean(mainPage)
  const music = hasCustomBgm
    ? customBgm ? resolveSceneAsset(customBgm) : null
    : sharesMainBgm && mainPage ? mainPage.bgm ? resolveSceneAsset(mainPage.bgm) : null
      : isExpedition ? isMap && hiddenStage ? BGM_EXPEDITION_HIDDEN : BGM_EXPEDITION
      : screen === 'main' || screen === 'loading' ? BGM_MAIN : BGM_MAGIC
  const volume = hasCustomBgm || sharesMainBgm ? 0.35 : isExpedition ? 0.5 : music === BGM_MAGIC ? 0.25 : 0.35
  const ambience = !hasCustomBgm && isMap ? `${import.meta.env.BASE_URL}assets/sound/${MAP_AMBIENCE[screen]}` : null
  return { music, volume, ambience }
}

export default function BgmPlayer({ enabled }: { enabled: boolean }) {
  const musicRef = useRef<HTMLAudioElement | null>(null)
  const ambienceRef = useRef<HTMLAudioElement | null>(null)
  const [temporarilyPaused, setTemporarilyPaused] = useState(false)
  const screen = useAppStore(state => state.screen)
  const activeHiddenStage = useAppStore(state => state.activeHiddenStage)
  const project = useSyncExternalStore(subscribeToEditorProject, getEditorProject, getEditorProject)
  const { music, volume, ambience } = getBgmSelection(screen, activeHiddenStage !== null, project)

  useEffect(() => {
    const musicAudio = new Audio()
    const ambienceAudio = new Audio()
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
    const musicAudio = musicRef.current
    const ambienceAudio = ambienceRef.current
    if (!musicAudio || !ambienceAudio) return
    prepareBgmTrack(musicAudio, music, volume)
    prepareBgmTrack(ambienceAudio, ambience, 0.28)
    if (!enabled || temporarilyPaused) {
      musicAudio.pause()
      ambienceAudio.pause()
      return
    }

    let active = true
    let retryHooked = false
    const removeRetry = () => {
      window.removeEventListener('pointerdown', retry)
      window.removeEventListener('keydown', retry)
      retryHooked = false
    }
    const play = (audio: HTMLAudioElement, source: string | null) => {
      if (!source || !audio.paused) return
      void audio.play().catch((error: unknown) => {
        if (!active) return
        console.warn('배경음을 재생하지 못했습니다.', error)
        if (!retryHooked) {
          window.addEventListener('pointerdown', retry, { once: true })
          window.addEventListener('keydown', retry, { once: true })
          retryHooked = true
        }
      })
    }
    const retry = () => {
      removeRetry()
      play(musicAudio, music)
      play(ambienceAudio, ambience)
    }
    play(musicAudio, music)
    play(ambienceAudio, ambience)
    return () => {
      active = false
      removeRetry()
    }
  }, [enabled, temporarilyPaused, music, volume, ambience])

  useEffect(() => {
    const pause = () => setTemporarilyPaused(true)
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
