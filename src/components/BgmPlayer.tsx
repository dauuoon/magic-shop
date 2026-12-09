import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import useAppStore from '../lib/store'
import { DEFAULT_SCENE_PROJECT, getEditorProject, resolveSceneAsset, subscribeToEditorProject } from '../lib/screenEditor'

const BGM_SRC_1 = `${import.meta.env.BASE_URL}assets/sound/bgm1.mp3`
const BGM_SRC_2 = `${import.meta.env.BASE_URL}assets/sound/magic_bgm.mp3`
const BGM_EXPEDITION = `${import.meta.env.BASE_URL}assets/sound/expedition_bgm.mp3`
const BGM_EXPEDITION_HIDDEN = `${import.meta.env.BASE_URL}assets/sound/expedition_hidden_bgm.mp3`
const AMB_MAP1_BUG = `${import.meta.env.BASE_URL}assets/sound/bug.mp3`
const AMB_MAP2_WIND = `${import.meta.env.BASE_URL}assets/sound/wind.mp3`
const AMB_MAP3_ICE = `${import.meta.env.BASE_URL}assets/sound/ice.mp3`
const AMB_MAP4_FIRE = `${import.meta.env.BASE_URL}assets/sound/fire.mp3`
const AMB_MAP5_WATER = `${import.meta.env.BASE_URL}assets/sound/water.mp3`

export default function BgmPlayer() {
  const audioRef1 = useRef<HTMLAudioElement | null>(null)
  const audioRef2 = useRef<HTMLAudioElement | null>(null)
  const expeditionRef = useRef<HTMLAudioElement | null>(null)
  const expeditionHiddenRef = useRef<HTMLAudioElement | null>(null)
  const ambMap1Ref = useRef<HTMLAudioElement | null>(null)
  const ambMap2Ref = useRef<HTMLAudioElement | null>(null)
  const ambMap3Ref = useRef<HTMLAudioElement | null>(null)
  const ambMap4Ref = useRef<HTMLAudioElement | null>(null)
  const ambMap5Ref = useRef<HTMLAudioElement | null>(null)
  const interactionHooked = useRef(false)
  const [enabled, setEnabled] = useState(true)
  const [temporarilyPaused, setTemporarilyPaused] = useState(false)
  const screen = useAppStore(s => s.screen)
  const activeHiddenStage = useAppStore(s => s.activeHiddenStage)
  const editorProject = useSyncExternalStore(subscribeToEditorProject, getEditorProject, getEditorProject)
  const editorMainPage = screen === 'main' ? editorProject.pages.find(page => page.id === 'main') : undefined
  const hasEditorMainPage = Boolean(editorMainPage)
  const mainPageBgm = editorMainPage?.bgm
  const editorScreenPage = screen === 'main' ? undefined : editorProject.pages.find(page => page.gameScreen === screen)
  const defaultScreenPage = DEFAULT_SCENE_PROJECT.pages.find(page => page.gameScreen === screen)
  const hasCustomScreenBgm = Boolean(editorScreenPage && editorScreenPage.bgm !== defaultScreenPage?.bgm)

  const isMapScreen = screen === 'map1' || screen === 'map2' || screen === 'map3' || screen === 'map4' || screen === 'map5'
  const shouldUseHiddenBgm = isMapScreen && activeHiddenStage !== null

  const getExpeditionBgmRef = () => (shouldUseHiddenBgm ? expeditionHiddenRef.current : expeditionRef.current)

  const pauseExpeditionBgms = () => {
    expeditionRef.current?.pause()
    expeditionHiddenRef.current?.pause()
  }

  const getMapAmbientRef = () => {
    if (screen === 'map1') return ambMap1Ref.current
    if (screen === 'map2') return ambMap2Ref.current
    if (screen === 'map3') return ambMap3Ref.current
    if (screen === 'map4') return ambMap4Ref.current
    if (screen === 'map5') return ambMap5Ref.current
    return null
  }

  const pauseAllMapAmbients = () => {
    ambMap1Ref.current?.pause()
    ambMap2Ref.current?.pause()
    ambMap3Ref.current?.pause()
    ambMap4Ref.current?.pause()
    ambMap5Ref.current?.pause()
  }

  // Create the audio element once
  useEffect(() => {
    const a1 = new Audio(BGM_SRC_1)
    a1.loop = true
    a1.volume = 0.35
    audioRef1.current = a1

    const a2 = new Audio(BGM_SRC_2)
    a2.loop = true
    a2.volume = 0.25
    audioRef2.current = a2

    const ae = new Audio(BGM_EXPEDITION)
    ae.loop = true
    ae.volume = 0.5
    expeditionRef.current = ae

    const aeh = new Audio(BGM_EXPEDITION_HIDDEN)
    aeh.loop = true
    aeh.volume = 0.5
    expeditionHiddenRef.current = aeh

    const am1 = new Audio(AMB_MAP1_BUG)
    am1.loop = true
    am1.volume = 0.28
    ambMap1Ref.current = am1

    const am2 = new Audio(AMB_MAP2_WIND)
    am2.loop = true
    am2.volume = 0.28
    ambMap2Ref.current = am2

    const am3 = new Audio(AMB_MAP3_ICE)
    am3.loop = true
    am3.volume = 0.28
    ambMap3Ref.current = am3

    const am4 = new Audio(AMB_MAP4_FIRE)
    am4.loop = true
    am4.volume = 0.28
    ambMap4Ref.current = am4

    const am5 = new Audio(AMB_MAP5_WATER)
    am5.loop = true
    am5.volume = 0.28
    ambMap5Ref.current = am5

    const tryPlay = async () => {
      if (!enabled) return
      try {
        // Play depending on current screen
        if (screen === 'expedition' || screen === 'map1' || screen === 'map2' || screen === 'map3' || screen === 'map4' || screen === 'map5') {
          await Promise.allSettled([
            getExpeditionBgmRef()?.play() ?? Promise.resolve(),
            getMapAmbientRef()?.play() ?? Promise.resolve(),
          ])
        } else {
          await Promise.allSettled([
            audioRef1.current?.play() ?? Promise.resolve(),
            audioRef2.current?.play() ?? Promise.resolve(),
          ])
        }
      } catch {
        // Autoplay likely blocked; wait for a user gesture
        if (!interactionHooked.current) {
          const resume = async () => {
            if (!enabled) return
            try {
              if (screen === 'expedition' || screen === 'map1' || screen === 'map2' || screen === 'map3' || screen === 'map4' || screen === 'map5') {
                await Promise.allSettled([
                  getExpeditionBgmRef()?.play() ?? Promise.resolve(),
                  getMapAmbientRef()?.play() ?? Promise.resolve(),
                ])
              } else {
                await Promise.allSettled([
                  audioRef1.current?.play() ?? Promise.resolve(),
                  audioRef2.current?.play() ?? Promise.resolve(),
                ])
              }
            } catch {
              // ignore
            } finally {
              window.removeEventListener('pointerdown', resume)
              window.removeEventListener('keydown', resume)
            }
          }
          window.addEventListener('pointerdown', resume, { once: true })
          window.addEventListener('keydown', resume, { once: true })
          interactionHooked.current = true
        }
      }
    }

    void tryPlay()

    return () => {
      for (const a of [audioRef1.current, audioRef2.current, expeditionRef.current, expeditionHiddenRef.current, ambMap1Ref.current, ambMap2Ref.current, ambMap3Ref.current, ambMap4Ref.current, ambMap5Ref.current]) {
        if (a) {
          a.pause()
          a.src = ''
        }
      }
      audioRef1.current = null
      audioRef2.current = null
      expeditionRef.current = null
      expeditionHiddenRef.current = null
      ambMap1Ref.current = null
      ambMap2Ref.current = null
      ambMap3Ref.current = null
      ambMap4Ref.current = null
      ambMap5Ref.current = null
    }
  }, [])

  // React to enable/disable
  useEffect(() => {
    const a1 = audioRef1.current
    const a2 = audioRef2.current
    const ae = expeditionRef.current
    const aeh = expeditionHiddenRef.current
    const am1 = ambMap1Ref.current
    const am2 = ambMap2Ref.current
    const am3 = ambMap3Ref.current
    const am4 = ambMap4Ref.current
    const am5 = ambMap5Ref.current
    if (!a1 && !a2 && !ae && !aeh && !am1 && !am2 && !am3 && !am4 && !am5) return

    if (!enabled || temporarilyPaused) {
      a1?.pause(); a2?.pause(); ae?.pause(); aeh?.pause(); am1?.pause(); am2?.pause(); am3?.pause(); am4?.pause(); am5?.pause()
      return
    }

    if (screen !== 'main' && editorScreenPage && hasCustomScreenBgm) {
      a1?.pause(); a2?.pause(); ae?.pause(); aeh?.pause(); am1?.pause(); am2?.pause(); am3?.pause(); am4?.pause(); am5?.pause()
      if (editorScreenPage.bgm && a1) {
        a1.src = resolveSceneAsset(editorScreenPage.bgm)
        void a1.play().catch(() => undefined)
      }
      return
    }

    if (screen === 'expedition' || screen === 'map1' || screen === 'map2' || screen === 'map3' || screen === 'map4' || screen === 'map5') {
      a1?.pause(); a2?.pause()
      pauseExpeditionBgms()
      pauseAllMapAmbients()
      void Promise.allSettled([
        getExpeditionBgmRef()?.play() ?? Promise.resolve(),
        getMapAmbientRef()?.play() ?? Promise.resolve(),
      ])
    } else {
      pauseExpeditionBgms()
      pauseAllMapAmbients()
      if (hasEditorMainPage) {
        a1?.pause()
        a2?.pause()
        if (a1 && mainPageBgm) {
          a1.src = resolveSceneAsset(mainPageBgm)
          void a1.play().catch(() => undefined)
        }
      } else {
        if (a1) {
          a1.pause()
          a1.src = BGM_SRC_1
        }
        void Promise.allSettled([
          a1?.play() ?? Promise.resolve(),
          a2?.play() ?? Promise.resolve(),
        ])
      }
    }
  }, [enabled, screen, temporarilyPaused, shouldUseHiddenBgm, hasEditorMainPage, mainPageBgm, editorScreenPage, hasCustomScreenBgm])

  useEffect(() => {
    const onPauseTemp = () => setTemporarilyPaused(true)
    const onResumeTemp = () => setTemporarilyPaused(false)

    window.addEventListener('spiria:pause-bgm-temp', onPauseTemp as EventListener)
    window.addEventListener('spiria:resume-bgm-temp', onResumeTemp as EventListener)

    return () => {
      window.removeEventListener('spiria:pause-bgm-temp', onPauseTemp as EventListener)
      window.removeEventListener('spiria:resume-bgm-temp', onResumeTemp as EventListener)
    }
  }, [])

  if (!import.meta.env.DEV) return null

  return (
    <button
      type="button"
      onClick={() => setEnabled(v => !v)}
      className="fixed left-2 bottom-2 z-[70] px-2 py-1 rounded text-[10px] tracking-tight bg-white/10 text-white/70 hover:bg-white/20 hover:text-white/90 transition"
      aria-label="배경 음악 토글"
      title={enabled ? 'BGM: ON' : 'BGM: OFF'}
    >
      {enabled ? 'BGM ON' : 'BGM OFF'}
    </button>
  )
}
