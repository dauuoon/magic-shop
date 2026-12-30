import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, MotionConfig, motion, useIsPresent } from 'framer-motion'
import LoadingScreen from './components/LoadingScreen'
import MainScreen from './components/MainScreen'
import DevRemote from './components/DevRemote'
import BgmPlayer from './components/BgmPlayer'
import TapSfx from './components/TapSfx'
import { getAudioSettings, subscribeAudioSettings, updateAudioSettings } from './lib/audioSettings'
import TicketRewardPopup from './components/TicketRewardPopup'
import useAppStore from './lib/store'
import { LEVEL_COLORS } from './data/levels'
import TutorialOverlay from './components/TutorialOverlay'
import { DEFAULT_SCENE_PROJECT, findSceneImageSource, findSceneTextSource, getEditorProject, getLayerImage, getLayerStyle, getSceneImageStyle, getSceneLayerLeft, getSceneTextStyle, hydrateEditorProject, resolveSceneAsset, SCENE_DESIGN_HEIGHT, SCENE_DESIGN_WIDTH, SCENE_ELEMENT_IMPORT_REVISION, SCENE_VIEWPORT_PRESETS, SceneDesignWidthContext, SceneViewportHeightContext, SceneViewportWidthContext, subscribeToEditorProject, useSceneDesignWidth, useSceneViewportWidth } from './lib/screenEditor'
import type { GameScreen, SceneLayer, SceneViewportPresetId } from './lib/screenEditor'

const ExpeditionScreen = lazy(() => import('./components/ExpeditionScreen'))
const CraftScreen = lazy(() => import('./components/CraftScreen'))
const CraftResultScreen = lazy(() => import('./components/CraftResultScreen'))
const ItemCraftResultScreen = lazy(() => import('./components/ItemCraftResultScreen'))
const BookScreen = lazy(() => import('./components/BookScreen'))
const InventoryScreen = lazy(() => import('./components/InventoryScreen'))
const ProfileScreen = lazy(() => import('./components/ProfileScreen'))
const LicenseScreen = lazy(() => import('./components/LicenseScreen'))
const Map1Screen = lazy(() => import('./components/Map1Screen'))
const Map2Screen = lazy(() => import('./components/Map2Screen'))
const Map3Screen = lazy(() => import('./components/Map3Screen'))
const Map4Screen = lazy(() => import('./components/Map4Screen'))
const Map5Screen = lazy(() => import('./components/Map5Screen'))
const SpiritDetailScreen = lazy(() => import('./components/SpiritDetailScreen'))
const ExchangeScreen = lazy(() => import('./components/ExchangeScreen'))
const TradeScreen = lazy(() => import('./components/TradeScreen'))

const LEVEL_UP_PARTICLES = [
  { x: -84, y: -46, size: 10, delay: 0 },
  { x: -58, y: -72, size: 8, delay: 0.03 },
  { x: -18, y: -92, size: 7, delay: 0.06 },
  { x: 24, y: -88, size: 9, delay: 0.09 },
  { x: 62, y: -68, size: 8, delay: 0.12 },
  { x: 88, y: -34, size: 10, delay: 0.15 },
  { x: -92, y: 8, size: 8, delay: 0.18 },
  { x: 92, y: 12, size: 7, delay: 0.21 },
  { x: -48, y: 42, size: 9, delay: 0.24 },
  { x: 0, y: 56, size: 8, delay: 0.27 },
  { x: 46, y: 40, size: 9, delay: 0.3 },
  { x: 0, y: -118, size: 11, delay: 0.33 },
] as const

export default function App() {
  const setProgress = useAppStore(s => s.setProgress)
  const ensureGameDay = useAppStore(s => s.ensureGameDay)
  const screen = useAppStore(s => s.screen)
  const sceneProject = useSyncExternalStore(subscribeToEditorProject, getEditorProject, getEditorProject)
  const setScreen = useAppStore(s => s.setScreen)
  const pendingLevelUp = useAppStore(s => s.pendingLevelUp)
  const showLevelUpPopup = useAppStore(s => s.showLevelUpPopup)
  const showPendingLevelUp = useAppStore(s => s.showPendingLevelUp)
  const claimPendingLevelUpRewards = useAppStore(s => s.claimPendingLevelUpRewards)
  const ticketReward = useAppStore(s => s.ticketRewardQueue[0])
  const dismissTicketReward = useAppStore(s => s.dismissTicketReward)
  const tutorialCompleted = useAppStore(s => s.tutorialCompleted)
  const completeTutorial = useAppStore(s => s.completeTutorial)
  const dayTransition = useAppStore(s => s.dayTransition)
  const dayNews = useAppStore(s => s.dayNews)
  const clearDayTransition = useAppStore(s => s.clearDayTransition)
  const [visibleScreen, setVisibleScreen] = useState(screen)
  const [transitionScreen, setTransitionScreen] = useState(screen)
  const [bagTransition, setBagTransition] = useState(false)
  const [bagEntry, setBagEntry] = useState(0)
  if (screen !== transitionScreen) {
    setTransitionScreen(screen)
    if (screen === 'bag' || transitionScreen === 'bag') setBagTransition(true)
    if (screen === 'bag') setBagEntry(entry => entry + 1)
  }
  const [dayOverlay, setDayOverlay] = useState<number | null>(null)
  const [closingDayOverlay, setClosingDayOverlay] = useState(false)
  const [showTutorial, setShowTutorial] = useState(!tutorialCompleted)
  const bgmEnabled = !useSyncExternalStore(subscribeAudioSettings, getAudioSettings, getAudioSettings).music.muted
  const [gameSceneScale, setGameSceneScale] = useState(1)
  const [deviceViewportWidth, setDeviceViewportWidth] = useState(() => window.innerWidth)
  const [deviceViewportHeight, setDeviceViewportHeight] = useState(() => window.visualViewport?.height ?? window.innerHeight)
  const [viewportPresetId, setViewportPresetId] = useState<SceneViewportPresetId>('current')
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const warmedUpScreenChunksRef = useRef(false)
  const activeScenePage = sceneProject.pages.find(page => page.gameScreen === screen)
  const defaultScreenBackground = DEFAULT_SCENE_PROJECT.pages.find(page => page.gameScreen === screen)?.background
  const activeBackgroundOverride = activeScenePage?.background === defaultScreenBackground ? undefined : activeScenePage?.background
  const viewportPreset = SCENE_VIEWPORT_PRESETS.find(preset => preset.id === viewportPresetId) ?? SCENE_VIEWPORT_PRESETS[0]
  const sceneViewportWidth = viewportPreset.width ?? deviceViewportWidth
  const sceneViewportHeight = viewportPreset.height ?? deviceViewportHeight
  const frameAspectWidth = viewportPreset.width ?? SCENE_DESIGN_WIDTH
  const frameAspectHeight = viewportPreset.height ?? SCENE_DESIGN_HEIGHT
  const availableViewportWidth = Math.max(1, deviceViewportWidth - 16)
  const availableViewportHeight = Math.max(1, deviceViewportHeight - 16)
  const frameScale = Math.min(availableViewportWidth / frameAspectWidth, availableViewportHeight / frameAspectHeight)
  const viewportFrameWidth = viewportPresetId === 'current' ? deviceViewportWidth : frameAspectWidth * frameScale
  const viewportFrameHeight = viewportPresetId === 'current' ? availableViewportHeight : frameAspectHeight * frameScale
  const sceneDesignWidth = SCENE_DESIGN_HEIGHT * viewportFrameWidth / viewportFrameHeight

  useEffect(() => {
    void hydrateEditorProject()
  }, [])

  useEffect(() => {
    ensureGameDay()
  }, [ensureGameDay])

  useEffect(() => {
    if (dayTransition === null || ticketReward || showLevelUpPopup) return
    if (pendingLevelUp) {
      showPendingLevelUp()
      return
    }
    if (screen !== 'main') {
      setScreen('main')
      return
    }
    if (visibleScreen === 'main') setDayOverlay(dayTransition)
  }, [dayTransition, ticketReward, showLevelUpPopup, pendingLevelUp, showPendingLevelUp, screen, setScreen, visibleScreen])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const resize = () => {
      const bounds = viewport.getBoundingClientRect()
      setDeviceViewportWidth(window.innerWidth)
      setDeviceViewportHeight(window.visualViewport?.height ?? window.innerHeight)
      setGameSceneScale(bounds.height / SCENE_DESIGN_HEIGHT)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(viewport)
    window.addEventListener('resize', resize)
    window.visualViewport?.addEventListener('resize', resize)
    resize()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', resize)
      window.visualViewport?.removeEventListener('resize', resize)
    }
  }, [])

  // Preload critical startup assets and reflect real progress on loading screen.
  useEffect(() => {
    const criticalAssets = [
      'assets/background/loading.png',
      'assets/logo/logo.png',
      'assets/background/main_back_em.png',
      'assets/background/book.png',
      'assets/background/book_top.png',
      'assets/background/profile_back.png',
      'assets/background/make_back.png',
      'assets/background/map_back.png',
      'assets/particle/light.png',
      'assets/particle/btn_bg_brown.png',
      'assets/particle/btn_bg_sliver.png',
      'assets/codex/unknown.png',
      'assets/codex/card_common.png',
      'assets/codex/card_rare.png',
      'assets/codex/card_epic.png',
      'assets/codex/card_lezendary.png',
    ] as const

    let cancelled = false
    const base = import.meta.env.BASE_URL
    let loadedCount = 0

    const update = () => {
      const ratio = loadedCount / criticalAssets.length
      const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100)
      setProgress(pct)
    }

    update()

    const loadOne = (relativePath: string) => new Promise<void>((resolve) => {
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => resolve()
      img.onerror = () => resolve()
      img.src = `${base}${relativePath.replace(/^\//, '')}`
    })

    ;(async () => {
      for (const asset of criticalAssets) {
        if (cancelled) return
        await loadOne(asset)
        loadedCount += 1
        update()
      }
      if (!cancelled) setProgress(100)
    })()

    return () => {
      cancelled = true
    }
  }, [setProgress])

  // Warm up frequently used screen chunks after initial loading to reduce first-navigation delay.
  useEffect(() => {
    if (screen === 'loading' || warmedUpScreenChunksRef.current) return
    warmedUpScreenChunksRef.current = true

    const timer = window.setTimeout(() => {
      void Promise.allSettled([
        import('./components/ExpeditionScreen'),
        import('./components/CraftScreen'),
        import('./components/CraftResultScreen'),
        import('./components/ItemCraftResultScreen'),
        import('./components/BookScreen'),
        import('./components/InventoryScreen'),
        import('./components/ProfileScreen'),
        import('./components/SpiritDetailScreen'),
        import('./components/ExchangeScreen'),
      ])
    }, 800)

    return () => window.clearTimeout(timer)
  }, [screen])

  return (
    <MotionConfig reducedMotion="never">
      <div className="fixed inset-0 h-[100dvh] w-full overflow-hidden overscroll-none bg-black flex items-center justify-center pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <div ref={node => { if (node) node.inert = Boolean(ticketReward) || dayTransition !== null }} style={{ display: 'contents' }}>
        {/* Mobile viewport (9:20) */}
        <div ref={viewportRef} data-viewport-simulation={viewportPresetId} className="max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-16px)] overflow-hidden relative touch-manipulation" style={{ width: viewportFrameWidth, height: viewportFrameHeight, backgroundColor: viewportPresetId === 'current' ? undefined : 'rgba(29, 24, 42, 0.96)', outline: viewportPresetId === 'current' ? undefined : '1px solid rgba(220, 202, 255, 0.5)', outlineOffset: '-1px' }}>
          <AnimatePresence mode={screen === 'bag' || bagTransition ? 'sync' : 'wait'} initial={false}
            onExitComplete={() => setBagTransition(false)}>
            <ScreenTransition
              key={screen === 'bag' ? `bag-${bagEntry}` : screen}
              onAnimationComplete={() => {
                if (useAppStore.getState().screen === screen) setVisibleScreen(screen)
              }}
            >
              <div
                className="absolute left-1/2 top-1/2 h-[873px] origin-center overflow-hidden"
                style={{ width: sceneDesignWidth, transform: `translate(-50%, -50%) scale(${gameSceneScale})` }}
              >
                <SceneDesignWidthContext.Provider value={sceneDesignWidth}>
                  <SceneViewportWidthContext.Provider value={sceneViewportWidth}>
                    <SceneViewportHeightContext.Provider value={sceneViewportHeight}>
                      <AppScreenContent screen={screen} backgroundOverride={activeBackgroundOverride} />
                      <AppScreenLayers screen={screen} />
                    </SceneViewportHeightContext.Provider>
                  </SceneViewportWidthContext.Provider>
                </SceneDesignWidthContext.Provider>
              </div>
            </ScreenTransition>
          </AnimatePresence>

          {/* Tutorial overlay inside viewport so overflow-hidden clips the spotlight */}
          {showTutorial && screen !== 'loading' && (
            <TutorialOverlay
              onComplete={() => {
                const result = completeTutorial()
                if (!result.ok) return false
                setShowTutorial(false)
                return true
              }}
            />
          )}
        </div>

        {import.meta.env.DEV && <DevRemote screen={screen} onSelect={setScreen} bgmEnabled={bgmEnabled} onToggleBgm={() => updateAudioSettings('music', { muted: bgmEnabled })} viewportPresetId={viewportPresetId} onViewportPresetChange={setViewportPresetId} />}

        {/* Background music player */}
        <BgmPlayer enabled={bgmEnabled} />

        {/* Global tap SFX (plays on pointerdown / Enter / Space) */}
        <TapSfx />

        </div>
        <div ref={node => { if (node) node.inert = Boolean(ticketReward) || dayOverlay !== null }} style={{ display: 'contents' }}>
          {showLevelUpPopup && pendingLevelUp && (
            <LevelUpPopup levelUp={pendingLevelUp} onClose={claimPendingLevelUpRewards} />
          )}
        </div>
        <div ref={node => { if (node) node.inert = dayOverlay !== null }} style={{ display: 'contents' }}>
          {ticketReward && <TicketRewardPopup key={ticketReward.id} count={ticketReward.count} title={ticketReward.title} onClose={dismissTicketReward} />}
        </div>
        {dayOverlay !== null && (
          <motion.div role="dialog" aria-modal="true" aria-labelledby="day-transition-title"
            className="fixed inset-0 z-[100000] flex flex-col items-center justify-center gap-6 bg-black/40 px-6 backdrop-blur-sm"
            initial={{ opacity: 0 }} animate={{ opacity: closingDayOverlay ? 0 : 1 }}
            transition={{ duration: 0.3 }}
            onAnimationComplete={() => {
              if (!closingDayOverlay) return
              clearDayTransition(dayOverlay)
              setDayOverlay(null)
              setClosingDayOverlay(false)
            }}>
            <button type="button" autoFocus aria-label="오늘의 소식 닫기" className="absolute inset-0 h-full w-full cursor-pointer"
              onClick={() => setClosingDayOverlay(true)} />
            <div id="day-transition-title" className="pointer-events-none relative flex items-center gap-4 text-[36px] font-semibold tracking-[0.08em] text-[#eed6a4]">
              <span aria-hidden className="h-1 w-1 rounded-full bg-[#eed6a4]" />
              {dayOverlay}일차
              <span aria-hidden className="h-1 w-1 rounded-full bg-[#eed6a4]" />
            </div>
            {dayNews.length > 0 && <div className="pointer-events-none relative w-full max-w-[320px] rounded-xl border border-[#d6b77a88] bg-[#2c2029e6] px-4 py-3 text-[#f9e3bf]">
              <div className="mb-2 flex items-center gap-2 text-sm font-bold">
                오늘의 소식
                <span aria-hidden className="grid h-4 w-4 place-items-center rounded-full bg-[#d34242] text-[10px] text-[#fff8e6]"><span className="-translate-y-[2px]">!</span></span>
              </div>
              <ul className="space-y-1 text-[13px] leading-snug">{dayNews.map(({ label, value }) =>
                <li key={label} className="flex items-center">
                  <span className="w-[3em] shrink-0 [text-align-last:justify]">{label}</span>
                  <span aria-hidden className="mx-2 flex-1 border-b border-dashed border-[#d6b77a]/50" />
                  <strong className="font-bold">{value}</strong>
                </li>)}</ul>
            </div>}
            <p className="pointer-events-none absolute bottom-[calc(2rem+env(safe-area-inset-bottom))] text-xs text-[#f9e3bf] opacity-50">화면을 탭해 계속하기</p>
          </motion.div>
        )}
      </div>
    </MotionConfig>
  )
}

function ScreenTransition({ children, onAnimationComplete }: { children: ReactNode; onAnimationComplete: () => void }) {
  const isPresent = useIsPresent()
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (ref.current) ref.current.inert = !isPresent }, [isPresent])
  return <motion.div className="absolute inset-0" ref={ref}
    aria-hidden={!isPresent || undefined} data-screen-exiting={!isPresent || undefined}
    style={{ pointerEvents: isPresent ? 'auto' : 'none' }}
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    transition={{ duration: 0.35, ease: 'easeInOut' }} onAnimationComplete={onAnimationComplete}>
    <AnimatePresence>{children}</AnimatePresence>
  </motion.div>
}

function AppScreenContent({ screen, backgroundOverride }: { screen: GameScreen; backgroundOverride?: string }) {
  const resultMode = useAppStore(state => state.craftResult?.resultMode)
  // Keep the outgoing result screen intact while AnimatePresence fades it out.
  const [isItemCraftResult] = useState(resultMode === 'itemCraft')
  return (
    <Suspense fallback={<LoadingScreen />}>
      <div className="scene-native-screen-root" data-scene-screen-root={screen}>
        {backgroundOverride !== undefined && <div className="scene-native-screen-background" style={{ backgroundImage: backgroundOverride ? `url("${resolveSceneAsset(backgroundOverride).replace(/"/g, '%22')}")` : 'none' }} />}
        <div className={`scene-native-screen-content${backgroundOverride !== undefined && screen !== 'main' ? ' scene-background-overridden' : ''}`} data-screen-rendered>{renderGameScreen(screen, isItemCraftResult)}</div>
      </div>
    </Suspense>
  )
}

function renderGameScreen(screen: GameScreen, isItemCraftResult = false) {
  return screen === 'loading' ? <LoadingScreen />
        : screen === 'expedition' ? <ExpeditionScreen />
          : screen === 'book' ? <BookScreen />
            : screen === 'craft' ? <CraftScreen />
              : screen === 'craftResult' ? isItemCraftResult ? <ItemCraftResultScreen /> : <CraftResultScreen />
                : screen === 'bag' ? <InventoryScreen />
                  : screen === 'profile' ? <ProfileScreen />
                    : screen === 'license' ? <LicenseScreen />
                      : screen === 'map1' ? <Map1Screen />
                        : screen === 'map2' ? <Map2Screen />
                          : screen === 'map3' ? <Map3Screen />
                            : screen === 'map4' ? <Map4Screen />
                              : screen === 'map5' ? <Map5Screen />
                                : screen === 'spiritDetail' ? <SpiritDetailScreen />
                                  : screen === 'exchange' ? <ExchangeScreen />
                                    : screen === 'sale' ? <TradeScreen mode="sale" />
                                      : screen === 'auction' ? <TradeScreen mode="auction" />
                                        : <MainScreen />
}

function AppScreenLayers({ screen }: { screen: GameScreen }) {
  const project = useSyncExternalStore(subscribeToEditorProject, getEditorProject, getEditorProject)
  const setScreen = useAppStore(state => state.setScreen)
  const viewportWidth = useSceneViewportWidth()
  const sceneWidth = useSceneDesignWidth()
  const page = project.pages.find(item => item.gameScreen === screen)
  const hasStaleImportedLayers = Boolean(page?.layers.some(layer => layer.sourceSelector) && page?.elementImportRevision !== SCENE_ELEMENT_IMPORT_REVISION)
  const layers = hasStaleImportedLayers ? [] : screen === 'main' ? page?.layers.filter(layer => Boolean(layer.sourceSelector)) : page?.layers
  const sourceSelectors = [...new Set([
    ...(hasStaleImportedLayers ? [] : page?.hiddenSourceSelectors ?? []),
    ...(!hasStaleImportedLayers ? layers?.map(layer => layer.sourceSelector).filter((value): value is string => Boolean(value)) ?? [] : []),
  ])]
  const sourceSelectorKey = sourceSelectors.join('\n')
  const groupBackgrounds = new Map<string, NonNullable<SceneLayer['groupBackground']>>()
  for (const layer of layers ?? []) {
    if (layer.groupId && layer.groupBackground) groupBackgrounds.set(layer.groupId, layer.groupBackground)
  }

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(`[data-scene-screen-root="${screen}"] [data-screen-rendered]`)
    if (!root) return
    const originals = sourceSelectors.flatMap(selector => {
      try {
        const element = root.querySelector<HTMLElement>(selector)
        if (!element) return []
        const originalVisibility = element.style.visibility
        element.style.visibility = 'hidden'
        return [{ element, originalVisibility }]
      } catch {
        return []
      }
    })
    return () => originals.forEach(({ element, originalVisibility }) => { element.style.visibility = originalVisibility })
  }, [screen, sourceSelectorKey])

  if (!page || !layers?.length) return null

  const sceneRoot = () => document.querySelector<HTMLElement>(`[data-scene-screen-root="${screen}"]`)
  const textSourceRoot = sceneRoot()?.querySelector<HTMLElement>('[data-screen-rendered]') ?? null

  return (
    <div className="pointer-events-none absolute inset-0 z-[70] overflow-hidden">
      {Array.from(groupBackgrounds, ([groupId, background]) => <div key={groupId} aria-hidden className="pointer-events-none absolute" style={{ left: `${getSceneLayerLeft(background, sceneWidth)}px`, top: `${background.y}px`, width: `${background.width}px`, height: `${background.height}px`, zIndex: background.z, ...background.style }} />)}
      {layers.filter(layer => layer.kind === 'text' || Boolean(getLayerImage(layer))).map(layer => {
        const imageSource = layer.kind === 'image' ? findSceneImageSource(textSourceRoot ?? document, layer) : null
        const textStyle = layer.kind === 'text' ? getSceneTextStyle(findSceneTextSource(textSourceRoot ?? document, layer), viewportWidth, layer.textStyle) : undefined
        const destination = project.pages.find(item => item.id === layer.destinationPageId)
        const isInteractive = Boolean(destination?.gameScreen || layer.sourceSelector)
        return <motion.button
          key={layer.id}
          type="button"
          aria-label={layer.name}
          aria-hidden={!isInteractive}
          tabIndex={isInteractive ? undefined : -1}
          disabled={!isInteractive}
          style={getLayerStyle(layer, sceneWidth)}
          className={`absolute overflow-hidden p-0 ${isInteractive ? 'pointer-events-auto' : 'pointer-events-none'}`}
          whileTap={layer.effect === 'none' ? undefined : { scale: layer.effect === 'press' ? 0.94 : 1 }}
          onClick={() => {
            if (layer.tapSound) void new Audio(resolveSceneAsset(layer.tapSound)).play().catch(() => undefined)
            const destination = project.pages.find(item => item.id === layer.destinationPageId)
            if (destination?.gameScreen) setScreen(destination.gameScreen)
            else if (layer.sourceSelector) sceneRoot()?.querySelector<HTMLElement>(layer.sourceSelector)?.click()
          }}
        >
          {layer.kind === 'text'
            ? <span className="flex h-full w-full items-center" style={{ ...textStyle, lineHeight: `${textStyle?.lineHeight ?? 1.2}px`, justifyContent: textStyle?.textAlign === 'left' ? 'flex-start' : textStyle?.textAlign === 'right' ? 'flex-end' : 'center' }}>{layer.text}</span>
            : <img src={resolveSceneAsset(getLayerImage(layer))} alt="" draggable={false} className="h-full w-full" style={getSceneImageStyle(imageSource, layer)} />}
        </motion.button>
      })}
    </div>
  )
}

function LevelUpPopup({
  levelUp,
  onClose,
}: {
  levelUp: NonNullable<ReturnType<typeof useAppStore.getState>['pendingLevelUp']>
  onClose: () => { ok: boolean }
}) {
  const a = (p: string) => `${import.meta.env.BASE_URL}${p.replace(/^\//, '')}`
  const [isVisible, setIsVisible] = useState(false)
  const [rewardError, setRewardError] = useState('')
  const newLevelColor = LEVEL_COLORS[levelUp.newLevel] || '#f2d68f'

  useEffect(() => {
    const timer = window.setTimeout(() => setIsVisible(true), 1000)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!isVisible) return
    try {
      const audio = new Audio(a('assets/sound/levelup.mp3'))
      audio.volume = 0.9
      void audio.play()
    } catch {
      // ignore
    }
  }, [a, isVisible])

  const handleClose = () => {
    if (!onClose().ok) {
      setRewardError('보상을 저장하지 못했어요. 다시 시도해 주세요.')
      return
    }
    try {
      const audio = new Audio(a('assets/sound/num_coin.mp3'))
      audio.volume = 0.9
      void audio.play()
    } catch {
      // ignore
    }
  }

  if (!isVisible) return null

  return (
    <div className="absolute inset-0 z-[999] bg-black/70 backdrop-blur-[2px] flex items-center justify-center px-5">
      <div className="relative w-full max-w-[396px] text-center">
        <div
          className="absolute left-1/2 top-0 z-[2] h-[92px] w-[92px] -translate-x-1/2 -translate-y-[42%]"
          style={{ backgroundColor: newLevelColor, maskImage: `url(${a('assets/particle/level_star.svg')})`, WebkitMaskImage: `url(${a('assets/particle/level_star.svg')})`, maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat', maskPosition: 'center', WebkitMaskPosition: 'center', maskSize: 'contain', WebkitMaskSize: 'contain' }}
        >
          <div className="flex h-full w-full items-center justify-center pt-1 text-[29px] font-black text-black">
            <CountUpNumber value={levelUp.newLevel} start={levelUp.previousLevel} durationMs={860} />
          </div>
        </div>

        <div className="pointer-events-none absolute left-1/2 top-0 z-[4] h-0 w-0 overflow-visible -translate-x-1/2 translate-y-[30px]">
          {LEVEL_UP_PARTICLES.map((particle, index) => (
            <motion.span
              key={`${particle.x}-${particle.y}-${index}`}
              className="absolute left-0 top-0 rounded-full"
              style={{
                width: particle.size,
                height: particle.size,
                background: `radial-gradient(circle, rgba(255,255,255,1) 0%, ${newLevelColor} 34%, rgba(255,255,255,0) 76%)`,
                boxShadow: `0 0 18px ${newLevelColor}`,
              }}
              initial={{ x: -particle.size / 2, y: -particle.size / 2, opacity: 0, scale: 0.2 }}
              animate={{ x: [ -particle.size / 2, particle.x, particle.x * 1.08 ], y: [ -particle.size / 2, particle.y, particle.y * 1.08 ], opacity: [0, 1, 0], scale: [0.2, 1, 0.45] }}
              transition={{ duration: 1.35, delay: 0.2 + particle.delay, ease: 'easeOut', repeat: Infinity, repeatDelay: 1.8 }}
            />
          ))}
        </div>

        <div className="relative shadow-[0_20px_50px_rgba(0,0,0,0.55)] text-center">
          <img
            src={a('assets/background/paper_bg_dark_v_m.png')}
            alt="레벨업 배경"
            className="block w-full h-auto"
            draggable={false}
          />

          <div className="absolute inset-0 px-5 pb-6 pt-[82px] flex flex-col items-center justify-start">
            <div className="text-[32px] font-black tracking-[0.12em]" style={{ color: newLevelColor }}>·LEVEL UP·</div>

            <div
              className="mt-3 inline-flex min-h-[20px] items-center justify-center rounded-[999px] px-4 py-1 text-[13px] font-bold text-black"
              style={{ backgroundColor: newLevelColor }}
            >
              {levelUp.title}
            </div>

            <motion.div
              className="mt-3 flex items-center justify-center gap-2 whitespace-nowrap text-[16px] tracking-wide"
              animate={{ opacity: [1, 0.5, 1, 0.5] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
            >
              <span className="font-medium text-white/50">Lv.{levelUp.previousLevel}</span>
              <span className="text-[15px] text-white/50">&gt;&gt;&gt;</span>
              <span className="font-black" style={{ color: newLevelColor }}>Lv.<CountUpNumber value={levelUp.newLevel} start={levelUp.previousLevel} durationMs={860} /></span>
            </motion.div>

            <div className="mt-6 w-full max-w-[328px] rounded-[12px] bg-[rgba(255,255,255,0.07)] p-3 text-white">
              <div className="text-center text-[13px] font-semibold text-white">획득 보상</div>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-[15px] font-semibold text-white">
                <span className="flex items-center gap-1.5"><img src={a('assets/particle/money.png')} alt="gold" className="h-5 w-5 object-contain" draggable={false} />골드 +<CountUpNumber value={levelUp.rewards.gold} durationMs={920} /></span>
                <span className="flex items-center gap-1.5"><img src={a('assets/particle/gem.png')} alt="mana" className="h-5 w-5 object-contain" draggable={false} />마나 +<CountUpNumber value={levelUp.rewards.mana} durationMs={720} /></span>
              </div>
              {(levelUp.rewards.newTitle || levelUp.rewards.unlockedRegions.length > 0) && (
                <div className="mt-3 rounded-[10px] border border-white/10 bg-[rgba(0,0,0,0.2)] px-3 py-2 text-center text-[12px] leading-relaxed text-white/92">
                  <motion.div
                    className="space-y-1.5"
                    animate={{ opacity: [1, 0.55, 1] }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                  >
                    {levelUp.rewards.newTitle && (
                      <div>새로운 칭호를 획득! [<span className="font-bold text-white">{levelUp.rewards.newTitle}</span>]</div>
                    )}
                    {levelUp.rewards.unlockedRegions.map((regionName) => (
                      <div key={regionName}>새로운 맵 잠금 해제! [<span className="font-bold text-white">{regionName}</span>]</div>
                    ))}
                  </motion.div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="mt-6 h-11 w-full max-w-[328px] rounded-xl px-3 text-[15px] font-extrabold text-black shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]"
              style={{
                border: `1px solid ${newLevelColor}`,
                backgroundColor: `${newLevelColor}99`,
                boxShadow: `0 10px 28px ${newLevelColor}33, inset 0 0 0 1px rgba(255,255,255,0.12)`,
              }}
            >
              보상받기
            </button>
            {rewardError && <p role="alert" className="mt-2 text-[12px] text-[#ffb5a8]">{rewardError}</p>}
          </div>
        </div>
      </div>
    </div>
  )
}

function CountUpNumber({
  value,
  start = 0,
  durationMs = 900,
}: {
  value: number
  start?: number
  durationMs?: number
}) {
  const [displayValue, setDisplayValue] = useState(start)
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    setDisplayValue(start)
    const startedAt = performance.now()

    const step = (now: number) => {
      const elapsed = now - startedAt
      const progress = Math.min(1, elapsed / durationMs)
      const eased = 1 - Math.pow(1 - progress, 3)
      const nextValue = Math.round(start + (value - start) * eased)
      setDisplayValue(nextValue)

      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(step)
      }
    }

    rafRef.current = window.requestAnimationFrame(step)

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [durationMs, start, value])

  return <>{displayValue}</>
}
