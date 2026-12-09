import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ChangeEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import {
  applyEditorProject,
  cloneSceneProject,
  DEFAULT_SCENE_PROJECT,
  findSceneImageSource,
  getEditorProject,
  getLayerImage,
  getLayerStyle,
  getSceneHorizontalAnchor,
  getSceneLayerLeft,
  getSceneImageStyle,
  getSceneImageRotation,
  getSceneTextStyle,
  findSceneTextSource,
  isSceneProject,
  resolveSceneAsset,
  SCENE_ELEMENT_IMPORT_REVISION,
  SCENE_DESIGN_HEIGHT,
  SCENE_DESIGN_WIDTH,
  SceneDesignWidthContext,
  SceneViewportHeightContext,
  SceneViewportWidthContext,
  subscribeToEditorProject,
  upgradeSceneProject,
} from '../lib/screenEditor'
import type { GameScreen, LayerAnchor, LayerVisualState, SceneLayer, ScenePage, SceneProject, SceneViewportPresetId, TapEffect } from '../lib/screenEditor'

type Props = { onClose: () => void; renderNativeScreen: (screen: GameScreen, background?: string) => ReactNode; initialViewportPresetId: SceneViewportPresetId }

const DEVICE_PRESETS = [
  { id: 'iphone-se', label: 'iPhone SE · 작은 화면', width: 375, height: 667 },
  { id: 'iphone-15', label: 'iPhone 15 · 긴 화면', width: 393, height: 852 },
  { id: 'galaxy-s', label: 'Galaxy S · 작은 화면', width: 360, height: 740 },
  { id: 'galaxy-ultra', label: 'Galaxy Ultra · 긴 화면', width: 412, height: 915 },
]
const ELEMENT_IMPORT_REVISION = SCENE_ELEMENT_IMPORT_REVISION

const IMAGE_ASSETS = [
  ['밤하늘 배경', 'assets/background/main_back_em.png'],
  ['로딩 배경', 'assets/background/loading.png'],
  ['교환소 배경', 'assets/background/make_back.png'],
  ['도감 배경', 'assets/background/book.png'],
  ['탐험 배경', 'assets/background/map_back.png'],
  ['별빛 숲 배경', 'assets/background/map1_back.png'],
  ['별빛 숲 숨겨진 길', 'assets/background/map1_back_hidden.png'],
  ['바람 협곡 배경', 'assets/background/map2_back.png'],
  ['바람 협곡 숨겨진 길', 'assets/background/map2_back_hidden.png'],
  ['얼음 들판 배경', 'assets/background/map3_back.png'],
  ['얼음 들판 숨겨진 길', 'assets/background/map3_back_hidden.png'],
  ['화산 배경', 'assets/background/map4_back.png'],
  ['화산 숨겨진 길', 'assets/background/map4_back_hidden.png'],
  ['어둠 늪 배경', 'assets/background/map5_back.png'],
  ['어둠 늪 숨겨진 길', 'assets/background/map5_back_hidden.png'],
  ['가방 배경', 'assets/background/bag_bg.png'],
  ['프로필 배경', 'assets/background/profile_back.png'],
  ['숲 이벤트 배경', 'assets/background/forest_event_bg.png'],
  ['눈밭 이벤트 배경', 'assets/background/snow_event_bg.png'],
  ['바람 이벤트 배경', 'assets/background/wind_event_bg.png'],
  ['불 이벤트 배경', 'assets/background/fire_event_bg.png'],
  ['정령 이벤트 배경', 'assets/background/soul_event_bg.png'],
  ['상인 정령', 'assets/particle/merchant.png'],
  ['공방', 'assets/particle/home.png'],
  ['던전 입구', 'assets/particle/dun.png'],
  ['마법 솥', 'assets/particle/pot.png'],
  ['의뢰서 아이콘', 'assets/particle/order_icon.png'],
  ['도감 아이콘', 'assets/particle/book_icon.png'],
  ['가방 아이콘', 'assets/particle/inven_icon.png'],
  ['탐험 아이콘', 'assets/particle/ex_go.png'],
  ['프로필', 'assets/particle/default_profile.png'],
  ['코인', 'assets/particle/money.png'],
  ['마나', 'assets/particle/gem.png'],
  ['프로필 가방', 'assets/particle/profile_bag.png'],
  ['프로필 도감', 'assets/particle/profile_book.png'],
  ['기본 이름표', 'assets/particle/nametag.png'],
  ['보라 버튼', 'assets/particle/btn_bg_purple.png'],
  ['빨강 버튼', 'assets/particle/btn_bg_red.png'],
  ['갈색 버튼', 'assets/particle/btn_bg_brown.png'],
  ['은색 버튼', 'assets/particle/btn_bg_sliver.png'],
] as const

const BACKGROUND_ASSETS = IMAGE_ASSETS.filter(([, source]) => source.startsWith('assets/background/'))
const LAYER_IMAGE_ASSETS = IMAGE_ASSETS.filter(([, source]) => !source.startsWith('assets/background/'))

const AUDIO_ASSETS = [
  ['메인 BGM', 'assets/sound/bgm1.mp3'],
  ['마법 BGM', 'assets/sound/magic_bgm.mp3'],
  ['탐험 BGM', 'assets/sound/expedition_bgm.mp3'],
  ['숨겨진 탐험 BGM', 'assets/sound/expedition_hidden_bgm.mp3'],
  ['숲 벌레 소리', 'assets/sound/bug.mp3'],
  ['바람 소리', 'assets/sound/wind.mp3'],
  ['얼음 소리', 'assets/sound/ice.mp3'],
  ['불 소리', 'assets/sound/fire.mp3'],
  ['물 소리', 'assets/sound/water.mp3'],
  ['상인 탭', 'assets/sound/merchant.mp3'],
  ['상인 열기', 'assets/sound/merchant_open.mp3'],
  ['탭', 'assets/sound/tap.mp3'],
  ['반짝임', 'assets/sound/twinkle.mp3'],
  ['코인 획득', 'assets/sound/num_coin.mp3'],
  ['제작 성공', 'assets/sound/craft_success.mp3'],
  ['제작 실패', 'assets/sound/craft_fail.mp3'],
  ['교환', 'assets/sound/exchange.mp3'],
  ['보상', 'assets/sound/reward_toast.mp3'],
  ['레벨 상승', 'assets/sound/levelup.mp3'],
  ['잠금', 'assets/sound/lock.mp3'],
] as const

const VISUAL_STATES: { id: LayerVisualState; label: string }[] = [
  { id: 'default', label: '기본' },
  { id: 'pressed', label: '탭 중' },
  { id: 'active', label: '활성화' },
  { id: 'disabled', label: '비활성화' },
]

function uniqueId(prefix: string) {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)}`
}

function assetFileName(source: string) {
  if (!source) return ''
  if (source.startsWith('data:')) return '가져온 파일'
  try {
    return decodeURIComponent(source.split('/').pop() ?? source)
  } catch {
    return source.split('/').pop() ?? source
  }
}

function getGameViewportSize(width: number, height: number, aspectWidth = width, aspectHeight = height) {
  const availableWidth = Math.max(1, width - 16)
  const availableHeight = Math.max(1, height - 16)
  const uniformFit = Math.min(availableWidth / aspectWidth, availableHeight / aspectHeight)
  return {
    width: aspectWidth * uniformFit,
    height: aspectHeight * uniformFit,
  }
}

function assetSourceFromUrl(source: string) {
  if (source.startsWith('data:')) return source
  try {
    const url = new URL(source, window.location.href)
    const basePath = new URL(import.meta.env.BASE_URL, window.location.href).pathname
    if (url.pathname.startsWith(basePath)) return decodeURIComponent(url.pathname.slice(basePath.length))
    return source
  } catch {
    return source
  }
}

function getCssBackgroundAsset(element: Element) {
  const style = getComputedStyle(element)
  const match = style.backgroundImage.match(/url\((['"]?)(.*?)\1\)/)
  if (!match?.[2]) return null
  const source = assetSourceFromUrl(match[2])
  if (!source) return null
  return { source, fit: style.backgroundSize.includes('cover') ? 'cover' as const : 'contain' as const }
}

function selectorFromRoot(element: Element, root: Element) {
  const selectors: string[] = []
  let current: Element | null = element
  while (current && current !== root) {
    if (current.id) {
      selectors.unshift(`#${CSS.escape(current.id)}`)
      break
    }
    const parent: Element | null = current.parentElement
    if (!parent) return ''
    const siblings = Array.from(parent.children).filter(sibling => sibling.tagName === current?.tagName)
    const index = siblings.indexOf(current) + 1
    selectors.unshift(`${current.tagName.toLowerCase()}:nth-of-type(${index})`)
    current = parent
  }
  return current === root ? selectors.join(' > ') : ''
}

function isVisibleElement(element: Element) {
  const style = getComputedStyle(element)
  const bounds = element.getBoundingClientRect()
  const isHiddenImportedSource = Boolean(element.closest('[data-screen-editor-source-hidden="true"]'))
  return style.display !== 'none'
    && (style.visibility !== 'hidden' || isHiddenImportedSource)
    && bounds.width > 0
    && bounds.height > 0
}

function fileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('파일을 읽지 못했습니다.'))
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'))
    reader.readAsDataURL(file)
  })
}

function updatePage(project: SceneProject, pageId: string, updater: (page: ScenePage) => ScenePage): SceneProject {
  return { ...project, pages: project.pages.map(page => page.id === pageId ? updater(page) : page) }
}

function updateLayer(page: ScenePage, layerId: string, updater: (layer: SceneLayer) => SceneLayer): ScenePage {
  return { ...page, layers: page.layers.map(layer => layer.id === layerId ? updater(layer) : layer) }
}

function getGroupBackgrounds(layers: SceneLayer[]) {
  const backgrounds = new Map<string, NonNullable<SceneLayer['groupBackground']>>()
  for (const layer of layers) {
    if (layer.groupId && layer.groupBackground) backgrounds.set(layer.groupId, layer.groupBackground)
  }
  return Array.from(backgrounds, ([groupId, background]) => ({ groupId, background }))
}

function getStackingPath(root: HTMLElement, selector?: string) {
  if (!selector) return []
  try {
    const source = root.querySelector(selector)
    if (!source) return []
    const ancestors: Element[] = []
    for (let current: Element | null = source; current && current !== root; current = current.parentElement) ancestors.unshift(current)
    return ancestors.flatMap(element => {
      const style = getComputedStyle(element)
      const hasZIndex = style.position !== 'static' && style.zIndex !== 'auto'
      const createsStackingContext = hasZIndex || style.transform !== 'none' || Number(style.opacity) < 1 || style.filter !== 'none' || style.backdropFilter !== 'none' || style.isolation === 'isolate'
      if (!createsStackingContext) return []
      const zIndex = Number.parseFloat(style.zIndex)
      return [Number.isFinite(zIndex) ? zIndex : 0]
    })
  } catch {
    return []
  }
}

export default function SceneEditor({ onClose, renderNativeScreen, initialViewportPresetId }: Props) {
  const appliedProject = useSyncExternalStore(subscribeToEditorProject, getEditorProject, getEditorProject)
  const [draft, setDraft] = useState(() => cloneSceneProject(appliedProject))
  const [pageId, setPageId] = useState(appliedProject.startPageId)
  const [layerId, setLayerId] = useState<string | null>(null)
  const [checkedLayerIds, setCheckedLayerIds] = useState<string[]>([])
  const [mode, setMode] = useState<'edit' | 'play'>('edit')
  const [visualState, setVisualState] = useState<LayerVisualState>('default')
  const [presetId, setPresetId] = useState<SceneViewportPresetId | 'custom'>(initialViewportPresetId)
  const [currentViewport, setCurrentViewport] = useState({ width: window.innerWidth, height: window.innerHeight })
  const [customWidth, setCustomWidth] = useState(393)
  const [customHeight, setCustomHeight] = useState(852)
  const [previewWidth, setPreviewWidth] = useState(393)
  const [previewHeight, setPreviewHeight] = useState(852)
  const [previewZoom, setPreviewZoom] = useState(1)
  const [previewArea, setPreviewArea] = useState({ width: 340, height: 590 })
  const [toast, setToast] = useState('')
  const [deletePageId, setDeletePageId] = useState<string | null>(null)
  const [newStartPageId, setNewStartPageId] = useState('')
  const [isSaved, setIsSaved] = useState(true)
  const [draggingLayerId, setDraggingLayerId] = useState<string | null>(null)
  const [previewSourceRoot, setPreviewSourceRoot] = useState<{ screen: GameScreen; root: HTMLElement } | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const dragSnapshotRef = useRef<{ pointerX: number; pointerY: number; layers: Array<Pick<SceneLayer, 'id' | 'x' | 'y' | 'anchor'>> } | null>(null)
  const importRef = useRef<HTMLInputElement | null>(null)
  const bgImageRef = useRef<HTMLInputElement | null>(null)
  const imageRef = useRef<HTMLInputElement | null>(null)
  const stateImageRef = useRef<HTMLInputElement | null>(null)
  const audioFileRef = useRef<HTMLInputElement | null>(null)
  const bgmFileRef = useRef<HTMLInputElement | null>(null)
  const sfxPreviewRef = useRef<HTMLAudioElement | null>(null)
  const bgmPreviewRef = useRef<HTMLAudioElement | null>(null)
  const hasDraggedRef = useRef(false)
  const page = draft.pages.find(item => item.id === pageId) ?? draft.pages[0]
  const selectedLayer = page?.layers.find(item => item.id === layerId) ?? null
  const sortedLayers = [...(page?.layers ?? [])].sort((left, right) => right.z - left.z)
  const unlinkingLayers = deletePageId
    ? draft.pages.flatMap(item => item.layers.filter(layer => layer.destinationPageId === deletePageId).map(layer => ({ pageName: item.name, layerName: layer.name })))
    : []
  const sourceSelectors = [...new Set([
    ...(page?.hiddenSourceSelectors ?? []),
    ...(page?.layers.map(layer => layer.sourceSelector).filter((value): value is string => Boolean(value)) ?? []),
  ])]
  const sourceSelectorKey = sourceSelectors.join('\n')
  const importedLayerCount = page?.layers.filter(layer => Boolean(layer.sourceSelector)).length ?? 0

  useEffect(() => {
    setDraft(cloneSceneProject(appliedProject))
    setIsSaved(true)
  }, [appliedProject])

  useEffect(() => {
    if (!page?.gameScreen || !sourceSelectors.length || !stageRef.current) return
    const hiddenElements = new Map<HTMLElement, string | null>()
    const hideImportedSources = () => {
      const root = stageRef.current?.querySelector<HTMLElement>(`[data-scene-screen-root="${page.gameScreen}"] [data-screen-rendered]`)
      if (!root) return
      for (const selector of sourceSelectors) {
        try {
          const element = root.querySelector<HTMLElement>(selector)
          if (!element || hiddenElements.has(element)) continue
          hiddenElements.set(element, element.getAttribute('data-screen-editor-source-hidden'))
          element.setAttribute('data-screen-editor-source-hidden', 'true')
        } catch {
          // Ignore stale selectors from screens whose dynamic content has changed.
        }
      }
    }
    const observer = new MutationObserver(hideImportedSources)
    observer.observe(stageRef.current, { childList: true, subtree: true })
    hideImportedSources()
    return () => {
      observer.disconnect()
      for (const [element, previous] of hiddenElements) {
        if (previous === null) element.removeAttribute('data-screen-editor-source-hidden')
        else element.setAttribute('data-screen-editor-source-hidden', previous)
      }
    }
  }, [page?.id, page?.gameScreen, sourceSelectorKey])

  useEffect(() => {
    if (!page?.gameScreen || !stageRef.current) {
      setPreviewSourceRoot(null)
      return
    }
    const stage = stageRef.current
    let cancelled = false
    const observer = new MutationObserver(() => updateSourceRoot())
    const updateSourceRoot = () => {
      const root = stage.querySelector<HTMLElement>(`[data-scene-screen-root="${page.gameScreen}"] [data-screen-rendered]`)
      if (!root || cancelled) return
      setPreviewSourceRoot({ screen: page.gameScreen!, root })
      observer.disconnect()
    }
    observer.observe(stage, { childList: true, subtree: true })
    updateSourceRoot()
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [page?.id, page?.gameScreen])

  useEffect(() => {
    const preset = DEVICE_PRESETS.find(item => item.id === presetId)
    setPreviewWidth(preset?.width ?? (presetId === 'current' ? currentViewport.width : customWidth))
    setPreviewHeight(preset?.height ?? (presetId === 'current' ? currentViewport.height : customHeight))
  }, [presetId, customWidth, customHeight, currentViewport])

  useEffect(() => {
    const updatePreviewArea = () => {
      const mobileLayout = window.innerWidth < 1024
      setPreviewArea({
        width: Math.min(340, window.innerWidth * 0.78),
        height: Math.min(590, window.innerHeight * (mobileLayout ? 0.54 : 0.66)),
      })
    }
    updatePreviewArea()
    window.addEventListener('resize', updatePreviewArea)
    return () => window.removeEventListener('resize', updatePreviewArea)
  }, [])

  useEffect(() => {
    const updateCurrentViewport = () => setCurrentViewport({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', updateCurrentViewport)
    return () => window.removeEventListener('resize', updateCurrentViewport)
  }, [])

  useEffect(() => () => {
    sfxPreviewRef.current?.pause()
    bgmPreviewRef.current?.pause()
    sfxPreviewRef.current = null
    bgmPreviewRef.current = null
  }, [])

  useEffect(() => {
    bgmPreviewRef.current?.pause()
    bgmPreviewRef.current = null
    if (mode !== 'play' || !page?.bgm) return
    const audio = new Audio(resolveSceneAsset(page.bgm))
    audio.loop = true
    audio.volume = 0.35
    bgmPreviewRef.current = audio
    void audio.play().catch(() => showMessage('브라우저가 음원 재생을 허용하지 않았습니다.'))
    return () => {
      audio.pause()
      audio.src = ''
      if (bgmPreviewRef.current === audio) bgmPreviewRef.current = null
    }
  }, [mode, page?.id, page?.bgm])

  const setPageValue = (updater: (current: ScenePage) => ScenePage) => {
    if (!page) return
    setDraft(current => updatePage(current, page.id, updater))
    setIsSaved(false)
  }

  const setLayerValue = (updater: (current: SceneLayer) => SceneLayer) => {
    if (!page || !selectedLayer) return
    setDraft(current => updatePage(current, page.id, currentPage => updateLayer(currentPage, selectedLayer.id, updater)))
    setIsSaved(false)
  }

  const updateLayerSize = (key: 'width' | 'height', value: number) => {
    if (!selectedLayer) return
    const ratio = selectedLayer.width / Math.max(1, selectedLayer.height)
    const locked = selectedLayer.aspectRatioLocked ?? true
    setLayerValue(current => key === 'width' && locked
      ? { ...current, width: value, height: Math.max(1, Math.round(value / ratio)) }
      : key === 'height' && locked
        ? { ...current, height: value, width: Math.max(1, Math.round(value * ratio)) }
        : { ...current, [key]: value })
  }

  const showMessage = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 3500)
  }

  const addPage = () => {
    const created: ScenePage = {
      id: uniqueId('page'),
      name: `새 페이지 ${draft.pages.length}`,
      background: page?.background ?? 'assets/background/main_back_em.png',
      layers: [],
    }
    setDraft(current => ({ ...current, pages: [...current.pages, created] }))
    setPageId(created.id)
    setLayerId(null)
    setMode('edit')
    setIsSaved(false)
  }

  const addLayer = () => {
    if (!page) return
    const created: SceneLayer = {
      id: uniqueId('layer'),
      name: `새 요소 ${page.layers.length + 1}`,
      image: '',
      kind: 'image',
      x: 96,
      y: 393,
      width: 200,
      height: 200,
      referenceWidth: sceneDesignWidth,
      horizontalAnchor: 'center',
      z: Math.max(0, ...page.layers.map(layer => layer.z)) + 1,
      anchor: 'scene',
      aspectRatioLocked: true,
      states: {},
      effect: 'press',
    }
    setPageValue(current => ({ ...current, layers: [...current.layers, created] }))
    setLayerId(created.id)
    setIsSaved(false)
  }

  const addTextLayer = () => {
    if (!page) return
    const created: SceneLayer = {
      id: uniqueId('text'),
      name: `텍스트 ${page.layers.length + 1}`,
      image: '',
      kind: 'text',
      text: '새 텍스트',
      textStyle: { color: '#ffffff', fontFamily: 'Hahmlet', fontSize: 18, fontWeight: '400', lineHeight: 22, textAlign: 'center' },
      x: 96,
      y: 393,
      width: 200,
      height: 48,
      referenceWidth: sceneDesignWidth,
      horizontalAnchor: 'center',
      z: Math.max(0, ...page.layers.map(layer => layer.z)) + 1,
      anchor: 'scene',
      aspectRatioLocked: false,
      states: {},
      effect: 'none',
    }
    setPageValue(current => ({ ...current, layers: [...current.layers, created] }))
    setLayerId(created.id)
  }

  const importExistingElements = (restoreHiddenElements = false) => {
    if (!page?.gameScreen || !stageRef.current) return
    const root = stageRef.current.querySelector<HTMLElement>(`[data-scene-screen-root="${page.gameScreen}"] [data-screen-rendered]`)
    if (!root) {
      showMessage('화면 요소를 찾지 못했습니다. 프리뷰 화면이 로드된 뒤 다시 시도하세요.')
      return
    }

    const rootBounds = root.getBoundingClientRect()
    const coreIdByButtonName: Record<string, string> = { 공방: 'exchange', 던전: 'expedition', 솥: 'craft' }
    const deletedSourceSelectors = restoreHiddenElements ? new Set<string>() : new Set(page.hiddenSourceSelectors ?? [])
    const replacedIds = new Set<string>()
    const imported: SceneLayer[] = []
    let z = Math.max(0, ...page.layers.map(layer => layer.z))

    const getLayout = (element: Element) => {
      const bounds = element.getBoundingClientRect()
      return {
        x: Math.round((bounds.left - rootBounds.left) / previewScale),
        y: Math.round((bounds.top - rootBounds.top) / previewScale),
        width: Math.max(1, Math.round(bounds.width / previewScale)),
        height: Math.max(1, Math.round(bounds.height / previewScale)),
      }
    }

    const getImageLayout = (element: HTMLElement) => {
      const bounds = getLayout(element)
      const rotation = getSceneImageRotation(element)
      if (!rotation || !element.offsetWidth || !element.offsetHeight) return bounds
      return {
        ...bounds,
        x: Math.round(bounds.x + (bounds.width - element.offsetWidth) / 2),
        y: Math.round(bounds.y + (bounds.height - element.offsetHeight) / 2),
        width: element.offsetWidth,
        height: element.offsetHeight,
      }
    }

    const makeTextLayer = (element: Element, name: string, groupId?: string, groupName?: string, sourceSelector?: string, layoutElement?: Element, widthElement?: Element) => {
      const text = (element as HTMLElement).innerText?.trim() || element.textContent?.trim() || ''
      if (!text || !isVisibleElement(element)) return
      const style = getSceneTextStyle(element as HTMLElement, previewWidth)
      const bounds = getLayout(layoutElement ?? element)
      if (!layoutElement) {
        bounds.y = Math.max(0, bounds.y - 4)
        bounds.height += 8
        if (widthElement) {
          const widthBounds = getLayout(widthElement)
          bounds.x = widthBounds.x
          bounds.width = widthBounds.width
        } else {
          bounds.x -= 8
          bounds.width += 16
        }
      }
      const horizontalAnchor = getSceneHorizontalAnchor(bounds.x, bounds.width, sceneDesignWidth)
      imported.push({
        id: uniqueId('text'),
        name,
        image: '',
        kind: 'text',
        text,
        textStyle: { ...style, whiteSpace: text.includes('\n') && style.whiteSpace === 'normal' ? 'pre-line' : style.whiteSpace },
        ...bounds,
        referenceWidth: sceneDesignWidth,
        horizontalAnchor,
        z: ++z,
        anchor: 'scene',
        aspectRatioLocked: false,
        states: {},
        effect: 'none',
        groupId,
        groupName,
        sourceSelector,
      })
    }

    const addImageLayer = (image: HTMLImageElement, name: string, groupId?: string, groupName?: string, sourceSelector?: string) => {
      if (!isVisibleElement(image) || image.hasAttribute('data-screen-editor-background')) return
      const source = assetSourceFromUrl(image.currentSrc || image.src)
      if (!source) return
      const bounds = getImageLayout(image)
      imported.push({
        id: uniqueId('image'),
        name,
        image: source,
        kind: 'image',
        imageFileName: assetFileName(source),
        imageStyle: getSceneImageStyle(image),
        ...bounds,
        referenceWidth: sceneDesignWidth,
        horizontalAnchor: getSceneHorizontalAnchor(bounds.x, bounds.width, sceneDesignWidth),
        z: ++z,
        anchor: 'scene',
        aspectRatioLocked: true,
        states: {},
        effect: 'press',
        groupId,
        groupName,
        sourceSelector,
      })
    }

    const addCssBackgroundLayer = (element: Element, name: string, groupId?: string, groupName?: string, sourceSelector?: string) => {
      if (!isVisibleElement(element)) return
      const asset = getCssBackgroundAsset(element)
      if (!asset) return
      const bounds = getImageLayout(element as HTMLElement)
      imported.push({
        id: uniqueId('background'),
        name,
        image: asset.source,
        kind: 'image',
        imageFileName: assetFileName(asset.source),
        imageFit: asset.fit,
        imageStyle: getSceneImageStyle(element as HTMLElement),
        ...bounds,
        referenceWidth: sceneDesignWidth,
        horizontalAnchor: getSceneHorizontalAnchor(bounds.x, bounds.width, sceneDesignWidth),
        z: ++z,
        anchor: 'scene',
        aspectRatioLocked: true,
        states: {},
        effect: 'press',
        groupId,
        groupName,
        sourceSelector,
      })
    }

    const buttons = Array.from(root.querySelectorAll('button')).filter(button => isVisibleElement(button))
    for (const button of buttons) {
      const selector = selectorFromRoot(button, root)
      if (!selector || deletedSourceSelectors.has(selector)) continue
      const ariaName = button.getAttribute('aria-label')?.trim() ?? ''
      const coreId = page.gameScreen === 'main' ? coreIdByButtonName[ariaName] : undefined
      const existingCoreLayer = coreId ? page.layers.find(layer => layer.id === coreId) : undefined
      if (existingCoreLayer) replacedIds.add(existingCoreLayer.id)
      const groupId = uniqueId('group')
      const groupName = ariaName || button.innerText.trim().replace(/\s+/g, ' ').slice(0, 40) || `버튼 ${imported.length + 1}`
      const groupStartIndex = imported.length
      const images = Array.from(button.querySelectorAll('img')).filter(image => isVisibleElement(image) && !image.hasAttribute('data-screen-editor-background'))
      images.forEach((image, index) => addImageLayer(image, image.alt || assetFileName(assetSourceFromUrl(image.currentSrc || image.src)) || `${groupName} 이미지 ${index + 1}`, groupId, groupName, selector))
      addCssBackgroundLayer(button, `${groupName} 배경 이미지`, groupId, groupName, selector)

      const textElements = Array.from(button.querySelectorAll('span,p,h1,h2,h3,label,div')).filter(element => {
        const hasTextChild = Array.from(element.children).some(child => Boolean(child.textContent?.trim()))
        return !hasTextChild && Boolean(element.textContent?.trim()) && isVisibleElement(element)
      })
      if (textElements.length) {
        textElements.forEach((element, index) => {
          const labelArea = element.closest<HTMLElement>('div.absolute')
            const layoutElement = labelArea && button.contains(labelArea) && labelArea.getBoundingClientRect().height > previewScale * 4 ? labelArea : undefined
          const textWidthArea = element.closest<HTMLElement>('.text-center')
          const widthElement = !layoutElement && textWidthArea && button.contains(textWidthArea) ? textWidthArea : undefined
          makeTextLayer(element, `${groupName} 텍스트 ${index + 1}`, groupId, groupName, selector, layoutElement, widthElement)
        })
      } else if (button.innerText.trim()) {
        makeTextLayer(button, `${groupName} 텍스트`, groupId, groupName, selector)
      }
      const groupLayers = imported.slice(groupStartIndex).filter(layer => layer.groupId === groupId)
      const buttonStyle = getComputedStyle(button)
      const hasBackgroundColor = buttonStyle.backgroundColor !== 'transparent' && buttonStyle.backgroundColor !== 'rgba(0, 0, 0, 0)'
      const hasBorder = buttonStyle.borderStyle !== 'none' && buttonStyle.borderWidth !== '0px'
      const hasShadow = buttonStyle.boxShadow !== 'none'
      const hasBackdrop = buttonStyle.backdropFilter !== 'none'
      const backgroundImage = buttonStyle.backgroundImage !== 'none' && !buttonStyle.backgroundImage.includes('url(') ? buttonStyle.backgroundImage : undefined
      if (groupLayers.length && (hasBackgroundColor || hasBorder || hasShadow || hasBackdrop || backgroundImage)) {
        const bounds = getLayout(button)
        const style = {
          backgroundColor: hasBackgroundColor ? buttonStyle.backgroundColor : undefined,
          backgroundImage,
          backgroundSize: backgroundImage ? buttonStyle.backgroundSize : undefined,
          backgroundPosition: backgroundImage ? buttonStyle.backgroundPosition : undefined,
          backgroundRepeat: backgroundImage ? buttonStyle.backgroundRepeat : undefined,
          border: hasBorder ? buttonStyle.border : undefined,
          borderRadius: buttonStyle.borderRadius !== '0px' ? buttonStyle.borderRadius : undefined,
          boxShadow: hasShadow ? buttonStyle.boxShadow : undefined,
          backdropFilter: hasBackdrop ? buttonStyle.backdropFilter : undefined,
        }
        const background = { ...bounds, referenceWidth: sceneDesignWidth, horizontalAnchor: getSceneHorizontalAnchor(bounds.x, bounds.width, sceneDesignWidth), z: Math.max(0, Math.min(...groupLayers.map(layer => layer.z)) - 0.5), style }
        groupLayers.forEach(layer => { layer.groupBackground = background })
      }
      if (!images.length && !textElements.length && !button.innerText.trim()) continue
      if (coreId) {
        const destinationPageId = existingCoreLayer?.destinationPageId ?? `screen-${coreId}`
        for (const layer of imported.filter(item => item.groupId === groupId)) {
          layer.destinationPageId = destinationPageId
          layer.horizontalAnchor = 'center'
          if (layer.groupBackground) layer.groupBackground.horizontalAnchor = 'center'
        }
      }
    }

    const standaloneImages = Array.from(root.querySelectorAll('img')).filter(image =>
      !image.closest('button') && !image.hasAttribute('data-screen-editor-background') && isVisibleElement(image))
    standaloneImages.forEach((image, index) => {
      const selector = selectorFromRoot(image, root)
      if (!deletedSourceSelectors.has(selector)) addImageLayer(image, image.alt || assetFileName(assetSourceFromUrl(image.currentSrc || image.src)) || `이미지 ${index + 1}`, undefined, undefined, selector)
    })

    const standaloneBackgrounds = Array.from(root.querySelectorAll<HTMLElement>('*')).filter(element =>
      !element.closest('button') && !element.hasAttribute('data-screen-editor-background') && getCssBackgroundAsset(element) !== null && isVisibleElement(element))
    standaloneBackgrounds.forEach((element, index) => {
      const selector = selectorFromRoot(element, root)
      if (!deletedSourceSelectors.has(selector)) addCssBackgroundLayer(element, `배경 이미지 ${index + 1}`, undefined, undefined, selector)
    })

    const standaloneText = Array.from(root.querySelectorAll('h1,h2,h3,p,label,span,div')).filter(element =>
      !element.closest('button')
      && !Array.from(element.children).some(child => Boolean(child.textContent?.trim()))
      && Boolean(element.textContent?.trim())
      && isVisibleElement(element))
    standaloneText.forEach((element, index) => {
      const selector = selectorFromRoot(element, root)
      if (!deletedSourceSelectors.has(selector)) makeTextLayer(element, element.textContent?.trim().slice(0, 40) || `텍스트 ${index + 1}`, undefined, undefined, selector)
    })

    const refreshedSelectors = new Set(imported.map(layer => layer.sourceSelector).filter((value): value is string => Boolean(value)))
    const preservedLayers = page.layers.filter(layer =>
      !replacedIds.has(layer.id) && !layer.sourceSelector)
    if (!imported.length) {
      setPageValue(current => ({ ...current, elementImportRevision: ELEMENT_IMPORT_REVISION }))
      showMessage('가져올 이미지나 텍스트 요소를 찾지 못했습니다.')
      return
    }
    const importedSelectors = new Set(imported.map(layer => layer.sourceSelector).filter((value): value is string => Boolean(value)))
    const stackingPaths = new Map<string, number[]>()
    const compareStackingPaths = (left: number[], right: number[]) => {
      for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
        const leftZ = left[index] ?? Number.NEGATIVE_INFINITY
        const rightZ = right[index] ?? Number.NEGATIVE_INFINITY
        if (leftZ !== rightZ) return leftZ - rightZ
      }
      return 0
    }
    imported.sort((left, right) => {
      const leftSelector = left.sourceSelector ?? ''
      const rightSelector = right.sourceSelector ?? ''
      const leftPath = stackingPaths.get(leftSelector) ?? getStackingPath(root, leftSelector)
      const rightPath = stackingPaths.get(rightSelector) ?? getStackingPath(root, rightSelector)
      stackingPaths.set(leftSelector, leftPath)
      stackingPaths.set(rightSelector, rightPath)
      return compareStackingPaths(leftPath, rightPath) || left.z - right.z
    })
    const importedZBase = Math.max(0, ...preservedLayers.map(layer => layer.z))
    imported.forEach((layer, index) => { layer.z = importedZBase + index + 1 })
    const groupZ = new Map<string, number>()
    for (const layer of imported) {
      if (!layer.groupId) continue
      groupZ.set(layer.groupId, Math.min(groupZ.get(layer.groupId) ?? Number.POSITIVE_INFINITY, layer.z))
    }
    for (const layer of imported) {
      if (layer.groupId && layer.groupBackground) layer.groupBackground.z = Math.max(0, (groupZ.get(layer.groupId) ?? layer.z) - 0.5)
    }
    setPageValue(current => ({
      ...current,
      layers: [...preservedLayers, ...imported],
      elementImportRevision: ELEMENT_IMPORT_REVISION,
      hiddenSourceSelectors: (current.hiddenSourceSelectors ?? []).filter(selector => !importedSelectors.has(selector)),
    }))
    setLayerId(imported[0].id)
    showMessage(`${imported.length}개 화면 요소를 레이어로 가져왔습니다.`)
  }

  useEffect(() => {
    if (mode !== 'edit' || !page?.gameScreen || page.elementImportRevision === ELEMENT_IMPORT_REVISION || !stageRef.current) return
    const stage = stageRef.current
    let cancelled = false
    const tryImportWhenReady = () => {
      const root = stage.querySelector(`[data-scene-screen-root="${page.gameScreen}"] [data-screen-rendered]`)
      if (!root || cancelled) return
      observer.disconnect()
      importExistingElements()
    }
    const observer = new MutationObserver(tryImportWhenReady)
    observer.observe(stage, { childList: true, subtree: true })
    tryImportWhenReady()
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [mode, page?.id, page?.gameScreen, importedLayerCount, page?.hiddenSourceSelectors?.length])

  const moveLayer = (id: string, direction: -1 | 1) => {
    if (!page) return
    const ordered = [...page.layers].sort((left, right) => left.z - right.z)
    const index = ordered.findIndex(layer => layer.id === id)
    const target = index + direction
    if (index < 0 || target < 0 || target >= ordered.length) return
    ;[ordered[index], ordered[target]] = [ordered[target], ordered[index]]
    setPageValue(current => ({
      ...current,
      layers: current.layers.map(layer => ({ ...layer, z: ordered.findIndex(item => item.id === layer.id) + 1 })),
    }))
  }

  const removeLayers = (ids: string[]) => {
    setPageValue(current => {
      const removed = current.layers.filter(layer => ids.includes(layer.id))
      const layers = current.layers.filter(layer => !ids.includes(layer.id))
      const remainingSelectors = new Set(layers.map(layer => layer.sourceSelector).filter(Boolean))
      const hiddenSourceSelectors = new Set(current.hiddenSourceSelectors ?? [])
      const hiddenCoreLayerIds = new Set(current.hiddenCoreLayerIds ?? [])
      for (const layer of removed) {
        if (layer.sourceSelector && !remainingSelectors.has(layer.sourceSelector)) hiddenSourceSelectors.add(layer.sourceSelector)
        if (['exchange', 'expedition', 'craft'].includes(layer.id)) hiddenCoreLayerIds.add(layer.id)
        const removedCoreId = Object.entries({ exchange: '공방', expedition: '던전', craft: '솥' }).find(([, name]) => layer.groupName === name)?.[0]
        if (removedCoreId) hiddenCoreLayerIds.add(removedCoreId)
      }
      return { ...current, layers, hiddenSourceSelectors: [...hiddenSourceSelectors], hiddenCoreLayerIds: [...hiddenCoreLayerIds] }
    })
    setLayerId(null)
  }

  const removeLayer = (id: string) => removeLayers([id])

  const ungroupLayer = (layer: SceneLayer) => {
    if (!layer.groupId) return
    setPageValue(current => ({
      ...current,
      layers: current.layers.map(item => item.groupId === layer.groupId ? { ...item, groupId: undefined, groupName: undefined } : item),
    }))
  }

  const removeLayerGroup = (layer: SceneLayer) => {
    if (!layer.groupId) return
    removeLayers(page?.layers.filter(item => item.groupId === layer.groupId).map(item => item.id) ?? [])
  }

  const toggleLayerCheck = (id: string) => {
    setCheckedLayerIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  }

  const groupCheckedLayers = () => {
    if (checkedLayerIds.length < 2) return
    const groupId = uniqueId('group')
    const groupName = `그룹 ${page?.layers.filter(layer => layer.groupId).length ? Math.ceil(page.layers.filter(layer => layer.groupId).length / 2) + 1 : 1}`
    setPageValue(current => ({
      ...current,
      layers: current.layers.map(layer => checkedLayerIds.includes(layer.id)
        ? { ...layer, groupId, groupName }
        : layer),
    }))
    setCheckedLayerIds([])
  }

  const handleImageUpload = async (event: ChangeEvent<HTMLInputElement>, field: 'background' | 'image' | 'state') => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !page) return
    try {
      const source = await fileAsDataUrl(file)
      if (field === 'background') {
        setPageValue(current => ({ ...current, background: source, backgroundFileName: file.name }))
      } else if (selectedLayer && field === 'image') {
        setLayerValue(current => ({ ...current, image: source, imageFileName: file.name }))
      } else if (selectedLayer && field === 'state') {
        setLayerValue(current => ({
          ...current,
          states: { ...current.states, [visualState]: source },
          stateFileNames: { ...current.stateFileNames, [visualState]: file.name },
        }))
      }
      showMessage(`${file.name} 파일을 추가했습니다.`)
    } catch (error) {
      showMessage(error instanceof Error ? error.message : '파일을 추가하지 못했습니다.')
    }
  }

  const handleAudioUpload = async (event: ChangeEvent<HTMLInputElement>, field: 'bgm' | 'tapSound') => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !page) return
    try {
      const source = await fileAsDataUrl(file)
      if (field === 'bgm') setPageValue(current => ({ ...current, bgm: source, bgmFileName: file.name }))
      else if (selectedLayer) setLayerValue(current => ({ ...current, tapSound: source, tapSoundFileName: file.name }))
      showMessage(`${file.name} 파일을 추가했습니다.`)
    } catch (error) {
      showMessage(error instanceof Error ? error.message : '파일을 추가하지 못했습니다.')
    }
  }

  const handleStagePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingLayerId || !page || !stageRef.current) return
    const bounds = stageRef.current.getBoundingClientRect()
    const snapshot = dragSnapshotRef.current
    if (!snapshot) return
    const scale = bounds.width / SCENE_DESIGN_WIDTH
    const pointerX = (event.clientX - bounds.left) / scale
    const pointerY = (event.clientY - bounds.top) / scale
    const deltaX = pointerX - snapshot.pointerX
    const deltaY = pointerY - snapshot.pointerY
    hasDraggedRef.current = true
    const initialLayers = new Map(snapshot.layers.map(layer => [layer.id, layer]))
    setDraft(current => updatePage(current, page.id, currentPage => ({
      ...currentPage,
      layers: currentPage.layers.map(layer => {
        const initial = initialLayers.get(layer.id)
        if (!initial) return layer
        return {
          ...layer,
          x: Math.round(initial.x + deltaX),
          y: Math.round(initial.y + (initial.anchor === 'bottom' ? -deltaY : deltaY)),
        }
      }),
    })))
    setIsSaved(false)
  }

  const beginLayerDrag = (event: ReactPointerEvent<HTMLButtonElement>, layer: SceneLayer) => {
    if (mode === 'play') return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    setLayerId(layer.id)
    setDraggingLayerId(layer.id)
    const bounds = stageRef.current?.getBoundingClientRect()
    const scale = bounds ? bounds.width / SCENE_DESIGN_WIDTH : 1
    const pointerX = bounds ? (event.clientX - bounds.left) / scale : 0
    const pointerY = bounds ? (event.clientY - bounds.top) / scale : 0
    const groupLayers = layer.groupId ? page?.layers.filter(item => item.groupId === layer.groupId) ?? [layer] : [layer]
    dragSnapshotRef.current = {
      pointerX,
      pointerY,
      layers: groupLayers.map(item => ({ id: item.id, x: item.x, y: item.y, anchor: item.anchor })),
    }
    hasDraggedRef.current = false
  }

  const finishLayerDrag = () => {
    setDraggingLayerId(null)
    dragSnapshotRef.current = null
    window.setTimeout(() => { hasDraggedRef.current = false }, 0)
  }

  const playSound = (source?: string) => {
    if (!source) return
    sfxPreviewRef.current?.pause()
    const audio = new Audio(resolveSceneAsset(source))
    sfxPreviewRef.current = audio
    void audio.play().catch(() => showMessage('브라우저가 음원 재생을 허용하지 않았습니다.'))
  }

  const playBgm = () => {
    if (!page?.bgm) return
    bgmPreviewRef.current?.pause()
    const audio = new Audio(resolveSceneAsset(page.bgm))
    audio.loop = true
    audio.volume = 0.35
    bgmPreviewRef.current = audio
    void audio.play().catch(() => showMessage('브라우저가 음원 재생을 허용하지 않았습니다.'))
  }

  const saveDraft = async () => {
    try {
      const saved = await applyEditorProject(draft)
      setDraft(cloneSceneProject(saved))
      setIsSaved(true)
      showMessage('브라우저에 설정을 적용하고 저장했습니다.')
    } catch {
      showMessage('저장 공간이 부족합니다. 이미지나 음원 크기를 줄여 다시 시도해 주세요.')
    }
  }

  const exportProject = () => {
    const blob = new Blob([JSON.stringify({ ...draft, updatedAt: Date.now() }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'screen-editor-project.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    showMessage('페이지 설정과 가져온 자산을 JSON으로 내보냈습니다.')
  }

  const importProject = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const parsed: unknown = JSON.parse(await file.text())
      if (!isSceneProject(parsed)) throw new Error('화면 편집기 프로젝트 형식이 아닙니다.')
      const upgraded = upgradeSceneProject(parsed)
      setDraft(cloneSceneProject(upgraded))
      setPageId(upgraded.pages.some(item => item.id === upgraded.startPageId) ? upgraded.startPageId : upgraded.pages[0].id)
      setLayerId(null)
      setIsSaved(false)
      showMessage('프로젝트를 불러왔습니다. 적용을 눌러 브라우저에 저장하세요.')
    } catch (error) {
      showMessage(error instanceof Error ? error.message : '프로젝트를 불러오지 못했습니다.')
    }
  }

  const requestDeletePage = (id: string) => {
    setDeletePageId(id)
    const alternateStart = draft.pages.find(item => item.id !== id)?.id ?? ''
    setNewStartPageId(draft.startPageId === id ? alternateStart : draft.startPageId)
  }

  const confirmDeletePage = () => {
    const target = draft.pages.find(item => item.id === deletePageId)
    if (!target || (target.id === draft.startPageId && !newStartPageId)) return
    const pages = draft.pages.filter(item => item.id !== target.id)
    const nextStartId = target.id === draft.startPageId ? newStartPageId : draft.startPageId
    setDraft(current => ({
      ...current,
      startPageId: nextStartId,
      pages: pages.map(item => ({
        ...item,
        layers: item.layers.map(layer => layer.destinationPageId === target.id ? { ...layer, destinationPageId: undefined } : layer),
      })),
    }))
    if (pageId === target.id) setPageId(nextStartId)
    setLayerId(null)
    setDeletePageId(null)
    setIsSaved(false)
  }

  const renderAssetSelect = (value: string, onChange: (source: string) => void, label: string, assets: readonly (readonly [string, string])[], uploadedFileName?: string) => (
    <select aria-label={label} value={assets.some(([, source]) => source === value) ? value : value.startsWith('data:') ? '__uploaded__' : value ? '__custom_asset__' : ''} onChange={event => { if (event.target.value !== '__uploaded__' && event.target.value !== '__custom_asset__') onChange(event.target.value) }} className="w-full min-w-0 rounded border border-white/15 bg-[#1a2526] px-2 py-2 text-xs text-white">
      <option value="">{label}</option>
      {assets.map(([name, source]) => <option key={source} value={source}>{name} ({assetFileName(source)})</option>)}
      {value.startsWith('data:') && <option value="__uploaded__">가져온 파일 ({uploadedFileName || assetFileName(value)})</option>}
      {value && !value.startsWith('data:') && !assets.some(([, source]) => source === value) && <option value="__custom_asset__">사용자 경로 ({assetFileName(value)})</option>}
    </select>
  )

  const gameViewport = presetId === 'current'
    ? getGameViewportSize(previewWidth, previewHeight, SCENE_DESIGN_WIDTH, SCENE_DESIGN_HEIGHT)
    : getGameViewportSize(previewWidth, previewHeight)
  const sceneDesignWidth = SCENE_DESIGN_HEIGHT * gameViewport.width / gameViewport.height
  const previewFitScale = presetId === 'current' ? 1 : Math.min(1, previewArea.width / gameViewport.width, previewArea.height / gameViewport.height)
  const gameScale = gameViewport.height / SCENE_DESIGN_HEIGHT
  const previewScale = gameScale * previewFitScale * previewZoom
  const displayViewportWidth = gameViewport.width * previewFitScale * previewZoom
  const displayViewportHeight = gameViewport.height * previewFitScale * previewZoom
  const destinationPage = selectedLayer?.destinationPageId
    ? draft.pages.find(item => item.id === selectedLayer.destinationPageId)
    : undefined

  return (
    <div className="fixed inset-0 z-[10000] flex flex-col overflow-hidden bg-[#101817] text-[#f4f0e5]" aria-label="개발자 화면 편집기">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#151e1c] px-3 py-2 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded bg-[#bd7849] text-sm font-bold text-[#171614]">S</div>
          <div className="min-w-0">
            <div className="text-sm font-semibold">Spiria 화면 편집기</div>
            <div className="truncate text-[11px] text-white/50">로컬 장면 설정 · 변경은 적용 전까지 초안</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="mr-1 flex rounded border border-white/10 p-0.5">
            <button type="button" onClick={() => setMode('edit')} className={`rounded px-2.5 py-1.5 text-xs ${mode === 'edit' ? 'bg-[#d19a61] text-[#1a1713]' : 'text-white/70'}`}>편집</button>
            <button type="button" onClick={() => setMode('play')} className={`rounded px-2.5 py-1.5 text-xs ${mode === 'play' ? 'bg-[#d19a61] text-[#1a1713]' : 'text-white/70'}`}>플레이 미리보기</button>
          </div>
          <button type="button" onClick={() => { setDraft(cloneSceneProject(appliedProject)); setPageId(appliedProject.startPageId); setLayerId(null); setIsSaved(true); showMessage('적용된 설정으로 되돌렸습니다.') }} className="rounded border border-white/15 px-2.5 py-1.5 text-xs text-white/80">되돌리기</button>
          <button type="button" onClick={() => importRef.current?.click()} className="rounded border border-white/15 px-2.5 py-1.5 text-xs text-white/80">가져오기</button>
          <button type="button" onClick={exportProject} className="rounded border border-white/15 px-2.5 py-1.5 text-xs text-white/80">내보내기</button>
          <button type="button" onClick={() => void saveDraft()} className="rounded bg-[#d19a61] px-3 py-1.5 text-xs font-semibold text-[#1a1713]">적용</button>
          <button type="button" onClick={onClose} className="ml-1 rounded px-2 py-1.5 text-xs text-white/60 hover:bg-white/10">닫기</button>
          <input ref={importRef} type="file" accept="application/json,.json" className="hidden" onChange={event => void importProject(event)} />
        </div>
      </header>

      <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-1 overflow-y-auto lg:grid-cols-[210px_minmax(300px,1fr)_320px] lg:grid-rows-1 lg:overflow-hidden">
        <aside className="order-2 border-b border-white/10 bg-[#151e1c] p-3 lg:order-1 lg:overflow-y-auto lg:border-b-0 lg:border-r">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-white/55">페이지</h2>
            <button type="button" onClick={addPage} aria-label="페이지 추가" title="페이지 추가" className="h-7 w-7 rounded border border-white/15 text-base leading-none hover:bg-white/10">+</button>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
            {draft.pages.map(item => (
              <button key={item.id} type="button" onClick={() => { setPageId(item.id); setLayerId(null); setVisualState('default') }} className={`min-w-[155px] rounded border px-3 py-2 text-left lg:min-w-0 ${page?.id === item.id ? 'border-[#d19a61]/80 bg-[#d19a61]/10' : 'border-white/10 bg-white/[0.025] hover:bg-white/[0.06]'}`}>
                <span className="block truncate text-xs font-medium">{item.name}</span>
                <span className="mt-1 block text-[10px] text-white/45">{item.layers.length}개 레이어{item.id === draft.startPageId ? ' · 시작' : ''}</span>
              </button>
            ))}
          </div>
          {page && <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-1">
            <label className="text-[10px] text-white/50">페이지 이름
              <input value={page.name} onChange={event => setPageValue(current => ({ ...current, name: event.target.value }))} className="mt-1 w-full rounded border border-white/15 bg-[#1a2526] px-2 py-2 text-xs text-white" />
            </label>
            <label className="text-[10px] text-white/50">시작 페이지
              <select value={draft.startPageId} onChange={event => { setDraft(current => ({ ...current, startPageId: event.target.value })); setIsSaved(false) }} className="mt-1 w-full rounded border border-white/15 bg-[#1a2526] px-2 py-2 text-xs text-white">
                {draft.pages.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => requestDeletePage(page.id)} disabled={draft.pages.length <= 1} className="rounded border border-red-300/25 px-2 py-2 text-xs text-red-200/80 disabled:opacity-30">페이지 삭제</button>
          </div>}
          <div className="mt-4 border-t border-white/10 pt-3 text-[10px] leading-relaxed text-white/45">
            {isSaved ? '적용된 설정이 이 브라우저에 저장되어 있습니다.' : '변경 내용은 아직 초안입니다. 적용 전까지 게임에는 반영되지 않습니다.'}
          </div>
        </aside>

        <main className="order-1 flex min-h-0 flex-col items-center gap-3 bg-[#0c1211] px-3 py-4 lg:order-2 lg:overflow-y-auto">
          <div className="flex w-full max-w-[820px] flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold">{page?.name}</h1>
              <p className="text-[10px] text-white/45">기기 {previewWidth} × {previewHeight}px · 게임 영역 {Math.round(gameViewport.width)} × {Math.round(gameViewport.height)}px</p>
            </div>
            <div className="flex items-center gap-2">
              <select aria-label="편집 페이지" value={pageId} onChange={event => { setPageId(event.target.value); setLayerId(null); setCheckedLayerIds([]); setVisualState('default') }} className="max-w-[155px] rounded border border-white/15 bg-[#1a2526] px-2 py-1.5 text-[11px] text-white">
                {draft.pages.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              <select value={presetId} onChange={event => setPresetId(event.target.value as SceneViewportPresetId | 'custom')} className="max-w-[200px] rounded border border-white/15 bg-[#1a2526] px-2 py-1.5 text-[11px] text-white">
                {DEVICE_PRESETS.map(preset => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
                <option value="current">현재 브라우저 화면</option>
                <option value="custom">직접 입력</option>
              </select>
              {presetId === 'custom' && <div className="flex items-center gap-1">
                <input aria-label="미리보기 너비" type="number" min="240" max="1600" value={customWidth} onChange={event => setCustomWidth(Number(event.target.value))} className="w-[62px] rounded border border-white/15 bg-[#1a2526] px-1.5 py-1 text-[11px] text-white" />
                <span className="text-white/40">×</span>
                <input aria-label="미리보기 높이" type="number" min="320" max="2400" value={customHeight} onChange={event => setCustomHeight(Number(event.target.value))} className="w-[62px] rounded border border-white/15 bg-[#1a2526] px-1.5 py-1 text-[11px] text-white" />
              </div>}
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center justify-center gap-1.5">
            {VISUAL_STATES.map(state => <button key={state.id} type="button" onClick={() => setVisualState(state.id)} className={`rounded border px-2.5 py-1 text-[11px] ${visualState === state.id ? 'border-[#d19a61] bg-[#d19a61]/15 text-[#f3c991]' : 'border-white/10 text-white/55'}`}>{state.label}</button>)}
            {mode === 'edit' && <>
              {page?.gameScreen && <button type="button" onClick={() => importExistingElements(true)} className="ml-1 rounded border border-[#d19a61]/45 bg-[#d19a61]/10 px-2.5 py-1 text-[11px] text-[#f3c991]">화면 요소 가져오기 / 복원</button>}
              <button type="button" onClick={addLayer} className="rounded bg-white/10 px-2.5 py-1 text-[11px] text-white/80">+ 이미지 요소</button>
              <button type="button" onClick={addTextLayer} className="rounded bg-white/10 px-2.5 py-1 text-[11px] text-white/80">+ 텍스트</button>
            </>}
          </div>

          <label className="flex w-full max-w-[340px] items-center gap-2 text-[10px] text-white/55">
            <span className="shrink-0">미리보기 확대</span>
            <input aria-label="미리보기 확대율" type="range" min="1" max="2.5" step="0.05" value={previewZoom} onChange={event => setPreviewZoom(Number(event.target.value))} className="min-w-0 flex-1 accent-[#d19a61]" />
            <span className="w-9 text-right text-[#f3c991]">{Math.round(previewZoom * 100)}%</span>
          </label>

          <div className="flex w-full flex-1 items-start justify-center gap-4">
            <div className="relative shrink-0 overflow-hidden bg-black" style={{ width: displayViewportWidth, height: displayViewportHeight }}>
              <div
                ref={stageRef}
                className="absolute left-0 top-0 origin-top-left overflow-hidden bg-[#131821]"
                onPointerMove={handleStagePointerMove}
                onPointerUp={finishLayerDrag}
                onPointerCancel={finishLayerDrag}
                style={{ width: sceneDesignWidth, height: SCENE_DESIGN_HEIGHT, transform: `scale(${previewScale})` }}
              >
                {page?.gameScreen ? (
                  <SceneDesignWidthContext.Provider value={sceneDesignWidth}>
                    <SceneViewportWidthContext.Provider value={previewWidth}>
                      <SceneViewportHeightContext.Provider value={previewHeight}>
                        <div className={`${mode === 'edit' ? 'pointer-events-none' : 'pointer-events-auto'} absolute inset-0 z-0 overflow-hidden`}>{renderNativeScreen(page.gameScreen, page.background === DEFAULT_SCENE_PROJECT.pages.find(item => item.gameScreen === page.gameScreen)?.background ? undefined : page.background)}</div>
                      </SceneViewportHeightContext.Provider>
                    </SceneViewportWidthContext.Provider>
                  </SceneDesignWidthContext.Provider>
                ) : page?.background ? <img src={resolveSceneAsset(page.background)} alt="페이지 배경" draggable={false} className="absolute inset-0 h-full w-full object-fill" /> : null}
                {getGroupBackgrounds(page?.layers ?? []).map(({ groupId, background }) => <div key={groupId} aria-hidden className="pointer-events-none absolute" style={{ left: `${getSceneLayerLeft(background, sceneDesignWidth)}px`, top: `${background.y}px`, width: `${background.width}px`, height: `${background.height}px`, zIndex: background.z, ...background.style }} />)}
                {page?.layers.slice().sort((left, right) => left.z - right.z).map(layer => {
                  const image = getLayerImage(layer, visualState)
                  const sourceRoot = previewSourceRoot && previewSourceRoot.screen === page.gameScreen ? previewSourceRoot.root : null
                  const imageSource = layer.kind === 'image' && sourceRoot ? findSceneImageSource(sourceRoot, layer) : null
                  const textSource = layer.kind === 'text' && sourceRoot ? findSceneTextSource(sourceRoot, layer) : null
                  const textStyle = layer.kind === 'text' ? getSceneTextStyle(textSource, previewWidth, layer.textStyle) : layer.textStyle
                  const selected = layer.id === layerId
                  const disabled = visualState === 'disabled'
                  return (
                    <button
                      key={layer.id}
                      type="button"
                      aria-label={layer.name}
                      data-source-selector={layer.sourceSelector}
                      onPointerDown={event => beginLayerDrag(event, layer)}
                      onClick={() => {
                        if (hasDraggedRef.current) return
                        if (mode === 'edit') setLayerId(layer.id)
                        else if (!disabled && layer.destinationPageId) setPageId(layer.destinationPageId)
                        else if (!disabled && layer.sourceSelector && page?.gameScreen) {
                          stageRef.current?.querySelector<HTMLElement>(`[data-scene-screen-root="${page.gameScreen}"] [data-screen-rendered]`)?.querySelector<HTMLElement>(layer.sourceSelector)?.click()
                        }
                        else if (!disabled) playSound(layer.tapSound)
                      }}
                      className={`absolute flex items-center justify-center overflow-visible p-0 ${mode === 'edit' ? 'touch-none outline outline-1 outline-dashed outline-offset-[-1px]' : 'touch-manipulation'} ${mode === 'edit' ? selected ? 'outline-[#f1bf79]' : 'outline-white/70' : ''} ${disabled ? 'opacity-40 grayscale' : ''} ${visualState === 'active' ? 'brightness-125 drop-shadow-[0_0_10px_rgba(255,221,125,.8)]' : ''} ${visualState === 'pressed' && layer.effect === 'press' ? 'scale-[.94]' : ''} ${visualState === 'pressed' && layer.effect === 'glow' ? 'drop-shadow-[0_0_12px_rgba(255,221,125,.9)]' : ''}`}
                      style={{ ...getLayerStyle(layer, sceneDesignWidth), transform: visualState === 'pressed' && layer.effect === 'press' ? 'scale(.94)' : undefined }}
                    >
                      {layer.kind === 'text'
                        ? <span className="flex h-full w-full items-center px-1" style={{ color: textStyle?.color, fontFamily: textStyle?.fontFamily, fontSize: textStyle?.fontSize, fontWeight: textStyle?.fontWeight, lineHeight: `${textStyle?.lineHeight ?? 1.2}px`, textAlign: textStyle?.textAlign, whiteSpace: textStyle?.whiteSpace, letterSpacing: textStyle?.letterSpacing, textTransform: textStyle?.textTransform, backgroundColor: textStyle?.backgroundColor, border: textStyle?.border, borderRadius: textStyle?.borderRadius, boxShadow: textStyle?.boxShadow, textShadow: textStyle?.textShadow, padding: textStyle?.padding, justifyContent: textStyle?.textAlign === 'left' ? 'flex-start' : textStyle?.textAlign === 'right' ? 'flex-end' : 'center' }}>{layer.text}</span>
                        : image && <img src={resolveSceneAsset(image)} alt="" draggable={false} className="h-full w-full select-none" style={getSceneImageStyle(imageSource, layer)} />}
                      {mode === 'edit' && <span className="pointer-events-none absolute left-0 top-0 z-10 max-w-full truncate bg-black/75 px-1 py-0.5 text-[8px] leading-none text-white">{layer.name}</span>}
                      {mode === 'play' && layer.destinationPageId && <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black/70 px-1.5 py-0.5 text-[8px] text-white/80">{draft.pages.find(item => item.id === layer.destinationPageId)?.name}</span>}
                    </button>
                  )
                })}
              </div>
            </div>

            {mode === 'edit' && <section className="hidden w-[min(35%,240px)] flex-col gap-2 self-stretch overflow-y-auto sm:flex">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <h2 className="text-xs font-semibold">레이어 순서</h2>
                <div className="flex items-center gap-2">
                  <span className="text-[9px] text-white/40">위가 앞쪽</span>
                  <button type="button" disabled={checkedLayerIds.length < 2} onClick={groupCheckedLayers} className="rounded border border-white/10 px-2 py-1 text-[9px] text-white/70 disabled:opacity-30">선택 묶기</button>
                </div>
              </div>
              {sortedLayers.map(layer => <div key={layer.id} className={`flex items-center gap-2 rounded border px-2 py-2 ${layer.groupId ? 'ml-3 border-l-2 border-l-[#d19a61]/45' : ''} ${layer.id === layerId ? 'border-[#d19a61]/70 bg-[#d19a61]/10' : 'border-white/10 bg-white/[0.025]'}`}>
                <input type="checkbox" aria-label={`${layer.name} 그룹 선택`} checked={checkedLayerIds.includes(layer.id)} onChange={() => toggleLayerCheck(layer.id)} className="h-3.5 w-3.5 accent-[#d19a61]" />
                <button type="button" onClick={() => setLayerId(layer.id)} className="min-w-0 flex-1 truncate text-left text-[11px]">{layer.name}</button>
                <button type="button" aria-label={`${layer.name} 앞으로`} onClick={() => moveLayer(layer.id, 1)} className="px-1 text-[11px] text-white/60">↑</button>
                <button type="button" aria-label={`${layer.name} 뒤로`} onClick={() => moveLayer(layer.id, -1)} className="px-1 text-[11px] text-white/60">↓</button>
              </div>)}
              {sortedLayers.length === 0 && <p className="text-[10px] text-white/40">레이어가 없습니다.</p>}
            </section>}
          </div>
        </main>

        <aside className="order-3 border-t border-white/10 bg-[#151e1c] p-3 lg:order-3 lg:overflow-y-auto lg:border-l lg:border-t-0 lg:p-4">
          <section className="mb-4 border-b border-white/10 pb-3 lg:hidden">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold">레이어 순서 · 위가 앞쪽</h2>
              <div className="flex gap-1">
                  {page?.gameScreen && <button type="button" onClick={() => importExistingElements(true)} className="rounded border border-[#d19a61]/45 px-2 py-1 text-[10px] text-[#f3c991]">가져오기 / 복원</button>}
                  <button type="button" disabled={checkedLayerIds.length < 2} onClick={groupCheckedLayers} className="rounded border border-white/15 px-2 py-1 text-[10px] text-white/75 disabled:opacity-30">묶기</button>
                <button type="button" onClick={addLayer} className="rounded border border-white/15 px-2 py-1 text-[10px] text-white/75">+ 이미지</button>
                <button type="button" onClick={addTextLayer} className="rounded border border-white/15 px-2 py-1 text-[10px] text-white/75">+ 텍스트</button>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              {sortedLayers.map(layer => <div key={layer.id} className={`flex items-center gap-2 rounded border px-2 py-1.5 ${layer.groupId ? 'ml-3 border-l-2 border-l-[#d19a61]/45' : ''} ${layer.id === layerId ? 'border-[#d19a61]/70 bg-[#d19a61]/10' : 'border-white/10'}`}>
                <input type="checkbox" aria-label={`${layer.name} 그룹 선택`} checked={checkedLayerIds.includes(layer.id)} onChange={() => toggleLayerCheck(layer.id)} className="h-3.5 w-3.5 accent-[#d19a61]" />
                <button type="button" onClick={() => setLayerId(layer.id)} className="min-w-0 flex-1 truncate text-left text-[11px]">{layer.groupId ? '↳ ' : ''}{layer.name}</button>
                <button type="button" aria-label={`${layer.name} 앞으로`} onClick={() => moveLayer(layer.id, 1)} className="px-2 text-[12px] text-white/60">↑</button>
                <button type="button" aria-label={`${layer.name} 뒤로`} onClick={() => moveLayer(layer.id, -1)} className="px-2 text-[12px] text-white/60">↓</button>
              </div>)}
              {sortedLayers.length === 0 && <p className="text-[10px] text-white/40">레이어가 없습니다.</p>}
            </div>
          </section>
          <section className="border-b border-white/10 pb-4">
            <h2 className="mb-2 text-xs font-semibold">배경</h2>
            {renderAssetSelect(page?.background ?? '', source => setPageValue(current => ({ ...current, background: source, backgroundFileName: assetFileName(source) })), '기존 배경 이미지', BACKGROUND_ASSETS, page?.backgroundFileName)}
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => bgImageRef.current?.click()} className="flex-1 rounded border border-white/15 px-2 py-2 text-[11px] text-white/75">이미지 추가 / 교체</button>
              <button type="button" onClick={() => setPageValue(current => ({ ...current, background: '' }))} className="rounded border border-white/15 px-2 py-2 text-[11px] text-white/55">삭제</button>
              <input ref={bgImageRef} type="file" accept="image/*" className="hidden" onChange={event => void handleImageUpload(event, 'background')} />
            </div>
            <h3 className="mb-1 mt-3 text-[10px] text-white/55">페이지 배경 음악</h3>
            {renderAssetSelect(page?.bgm ?? '', source => setPageValue(current => ({ ...current, bgm: source || undefined, bgmFileName: source ? assetFileName(source) : undefined })), '배경 음악', AUDIO_ASSETS, page?.bgmFileName)}
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => bgmFileRef.current?.click()} className="flex-1 rounded border border-white/15 px-2 py-2 text-[11px] text-white/75">음원 추가 / 교체</button>
              <button type="button" onClick={() => setPageValue(current => ({ ...current, bgm: undefined }))} className="rounded border border-white/15 px-2 py-2 text-[11px] text-white/55">삭제</button>
              <button type="button" onClick={playBgm} disabled={!page?.bgm} className="rounded border border-white/15 px-2 py-2 text-[11px] text-white/75 disabled:opacity-40">재생</button>
              <button type="button" onClick={() => { bgmPreviewRef.current?.pause(); bgmPreviewRef.current = null }} className="rounded border border-white/15 px-2 py-2 text-[11px] text-white/75">정지</button>
              <input ref={bgmFileRef} type="file" accept="audio/*" className="hidden" onChange={event => void handleAudioUpload(event, 'bgm')} />
            </div>
          </section>

          {selectedLayer ? <section className="py-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold">요소 속성</h2>
              <div className="flex items-center gap-2">
                {selectedLayer.groupId && <>
                  <button type="button" onClick={() => ungroupLayer(selectedLayer)} className="text-[10px] text-[#d9c49d]">그룹 해제</button>
                  <button type="button" onClick={() => removeLayerGroup(selectedLayer)} className="text-[10px] text-red-200/80">그룹 삭제</button>
                </>}
                <button type="button" onClick={() => removeLayer(selectedLayer.id)} className="text-[10px] text-red-200/80">요소 삭제</button>
              </div>
            </div>
            {selectedLayer.groupId && <p className="mb-3 text-[10px] text-[#d9c49d]">그룹 · {selectedLayer.groupName || selectedLayer.groupId}</p>}
            <label className="mb-3 block text-[10px] text-white/50">이름
              <input value={selectedLayer.name} onChange={event => setLayerValue(current => ({ ...current, name: event.target.value }))} className="mt-1 w-full rounded border border-white/15 bg-[#1a2526] px-2 py-2 text-xs text-white" />
            </label>
            <div className="mb-3 grid grid-cols-2 gap-2">
              {([
                ['X', 'x'], ['Y', 'y'], ['너비', 'width'], ['높이', 'height'],
              ] as const).map(([label, key]) => <label key={key} className="text-[10px] text-white/50">{label} · 장면 px
                <input type="number" min={key === 'width' || key === 'height' ? 1 : undefined} value={selectedLayer[key]} onChange={event => key === 'width' || key === 'height' ? updateLayerSize(key, Number(event.target.value)) : setLayerValue(current => ({ ...current, [key]: Number(event.target.value) }))} className="mt-1 w-full rounded border border-white/15 bg-[#1a2526] px-2 py-2 text-xs text-white" />
              </label>)}
            </div>
            <label className="mb-3 flex items-center gap-2 text-[11px] text-white/75">
              <input type="checkbox" checked={selectedLayer.aspectRatioLocked ?? true} onChange={event => setLayerValue(current => ({ ...current, aspectRatioLocked: event.target.checked }))} className="h-4 w-4 accent-[#d19a61]" />
              가로·세로 비율 고정
            </label>
            <label className="mb-3 block text-[10px] text-white/50">기준점
              <select value={selectedLayer.anchor} onChange={event => setLayerValue(current => ({ ...current, anchor: event.target.value as LayerAnchor }))} className="mt-1 w-full rounded border border-white/15 bg-[#1a2526] px-2 py-2 text-xs text-white">
                <option value="scene">장면 기준</option><option value="bottom">화면 하단 기준</option>
              </select>
            </label>
            {selectedLayer.kind === 'text' ? <>
              <label className="mb-3 block text-[10px] text-white/50">텍스트
                <textarea value={selectedLayer.text ?? ''} onChange={event => setLayerValue(current => ({ ...current, text: event.target.value }))} rows={3} className="mt-1 w-full resize-y rounded border border-white/15 bg-[#1a2526] px-2 py-2 text-xs text-white" />
              </label>
              <div className="mb-3 grid grid-cols-2 gap-2">
                <label className="text-[10px] text-white/50">글자 크기
                  <input type="number" min="1" value={selectedLayer.textStyle?.fontSize ?? 16} onChange={event => setLayerValue(current => ({ ...current, textStyle: { ...current.textStyle!, fontSize: Number(event.target.value) } }))} className="mt-1 w-full rounded border border-white/15 bg-[#1a2526] px-2 py-2 text-xs text-white" />
                </label>
                <label className="text-[10px] text-white/50">정렬
                  <select value={selectedLayer.textStyle?.textAlign ?? 'center'} onChange={event => setLayerValue(current => ({ ...current, textStyle: { ...current.textStyle!, textAlign: event.target.value as 'left' | 'center' | 'right' } }))} className="mt-1 w-full rounded border border-white/15 bg-[#1a2526] px-2 py-2 text-xs text-white">
                    <option value="left">왼쪽</option><option value="center">가운데</option><option value="right">오른쪽</option>
                  </select>
                </label>
                <label className="col-span-2 text-[10px] text-white/50">글자 색상
                  <input value={selectedLayer.textStyle?.color ?? '#ffffff'} onChange={event => setLayerValue(current => ({ ...current, textStyle: { ...current.textStyle!, color: event.target.value } }))} className="mt-1 w-full rounded border border-white/15 bg-[#1a2526] px-2 py-2 text-xs text-white" />
                </label>
              </div>
            </> : <>
            <h3 className="mb-1 text-[10px] text-white/55">기본 이미지</h3>
            {renderAssetSelect(selectedLayer.image, source => setLayerValue(current => ({ ...current, image: source || current.image, imageFileName: source ? assetFileName(source) : current.imageFileName })), '기본 이미지', LAYER_IMAGE_ASSETS, selectedLayer.imageFileName)}
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => imageRef.current?.click()} className="flex-1 rounded border border-white/15 px-2 py-2 text-[11px] text-white/75">이미지 추가 / 교체</button>
              <button type="button" onClick={() => setLayerValue(current => ({ ...current, image: '', imageFileName: undefined, states: {}, stateFileNames: {} }))} className="rounded border border-white/15 px-2 py-2 text-[11px] text-white/55">이미지 제거</button>
              <input ref={imageRef} type="file" accept="image/*" className="hidden" onChange={event => void handleImageUpload(event, 'image')} />
            </div>
            <h3 className="mb-1 mt-3 text-[10px] text-white/55">{VISUAL_STATES.find(state => state.id === visualState)?.label} 상태 이미지</h3>
            <p className="mb-2 text-[9px] text-white/40">별도 이미지가 없으면 기본 이미지를 사용합니다.</p>
            {visualState !== 'default' && <>
              {renderAssetSelect(selectedLayer.states[visualState] ?? '', source => setLayerValue(current => ({
                ...current,
                states: { ...current.states, [visualState]: source || undefined },
                stateFileNames: { ...current.stateFileNames, [visualState]: source ? assetFileName(source) : undefined },
              })), `${VISUAL_STATES.find(state => state.id === visualState)?.label} 상태 이미지`, IMAGE_ASSETS, selectedLayer.stateFileNames?.[visualState])}
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => stateImageRef.current?.click()} className="flex-1 rounded border border-white/15 px-2 py-2 text-[11px] text-white/75">상태 이미지 추가</button>
                <button type="button" onClick={() => setLayerValue(current => ({
                  ...current,
                  states: { ...current.states, [visualState]: undefined },
                  stateFileNames: { ...current.stateFileNames, [visualState]: undefined },
                }))} className="rounded border border-white/15 px-2 py-2 text-[11px] text-white/55">기본 이미지 사용</button>
                <input ref={stateImageRef} type="file" accept="image/*" className="hidden" onChange={event => void handleImageUpload(event, 'state')} />
              </div>
            </>}
            <label className="mb-3 mt-3 block text-[10px] text-white/50">탭 효과
              <select value={selectedLayer.effect} onChange={event => setLayerValue(current => ({ ...current, effect: event.target.value as TapEffect }))} className="mt-1 w-full rounded border border-white/15 bg-[#1a2526] px-2 py-2 text-xs text-white">
                <option value="none">없음</option><option value="press">살짝 축소</option><option value="glow">빛남</option>
              </select>
            </label>
            <h3 className="mb-1 text-[10px] text-white/55">탭 효과음</h3>
            {renderAssetSelect(selectedLayer.tapSound ?? '', source => setLayerValue(current => ({ ...current, tapSound: source || undefined, tapSoundFileName: source ? assetFileName(source) : undefined })), '탭 효과음', AUDIO_ASSETS, selectedLayer.tapSoundFileName)}
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => audioFileRef.current?.click()} className="flex-1 rounded border border-white/15 px-2 py-2 text-[11px] text-white/75">음원 추가 / 교체</button>
              <button type="button" onClick={() => playSound(selectedLayer.tapSound)} disabled={!selectedLayer.tapSound} className="rounded border border-white/15 px-2 py-2 text-[11px] text-white/75 disabled:opacity-40">미리 듣기</button>
              <button type="button" onClick={() => setLayerValue(current => ({ ...current, tapSound: undefined, tapSoundFileName: undefined }))} className="rounded border border-white/15 px-2 py-2 text-[11px] text-white/55">삭제</button>
              <input ref={audioFileRef} type="file" accept="audio/*" className="hidden" onChange={event => void handleAudioUpload(event, 'tapSound')} />
            </div>
            <label className="mb-1 mt-3 block text-[10px] text-white/50">탭하면 이동할 페이지
              <select value={selectedLayer.destinationPageId ?? ''} onChange={event => setLayerValue(current => ({ ...current, destinationPageId: event.target.value || undefined }))} className="mt-1 w-full rounded border border-white/15 bg-[#1a2526] px-2 py-2 text-xs text-white">
                <option value="">연결 안 함</option>
                {draft.pages.filter(item => item.id !== page.id).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            {destinationPage && <p className="mt-1 text-[9px] text-[#d5b078]">플레이 미리보기에서 {destinationPage.name}(으)로 이동합니다.</p>}
            </>}
          </section> : <section className="py-4 text-[11px] leading-relaxed text-white/45">캔버스의 요소를 선택해 위치, 크기, 상태 이미지와 탭 동작을 편집하세요. 레이어를 드래그해 배치할 수 있습니다.</section>}

          <section className="border-t border-white/10 pt-3 text-[10px] leading-relaxed text-white/45">
            <strong className="font-medium text-white/65">저장 범위</strong>
            <p className="mt-1">적용 설정은 이 브라우저에 저장되며 새로고침 후에도 유지됩니다. 프로덕션 빌드에는 자동 포함되지 않습니다.</p>
            <p className="mt-1">빌드에 넣으려면 내보낸 JSON을 프로젝트의 <code className="text-white/70">public/screen-editor-project.json</code>에 두세요. 포함한 이미지는 JSON 안에 담깁니다.</p>
          </section>
        </aside>
      </div>

      {deletePageId && <div className="fixed inset-0 z-[10010] flex items-center justify-center bg-black/70 p-4">
        <section role="dialog" aria-modal="true" aria-labelledby="delete-page-title" className="w-full max-w-[380px] rounded border border-white/15 bg-[#18211f] p-4 shadow-xl">
          <h2 id="delete-page-title" className="text-sm font-semibold">페이지 삭제</h2>
          <p className="mt-2 text-xs text-white/65">{draft.pages.find(item => item.id === deletePageId)?.name} 페이지를 삭제할까요?</p>
          <p className="mt-3 text-[10px] text-white/50">연결이 해제될 요소</p>
          {unlinkingLayers.length ? <ul className="mt-1 max-h-24 overflow-y-auto text-xs text-[#e2bd87]">{unlinkingLayers.map((item, index) => <li key={`${item.pageName}-${item.layerName}-${index}`}>{item.pageName} · {item.layerName}</li>)}</ul> : <p className="mt-1 text-xs text-white/40">연결된 요소가 없습니다.</p>}
          {draft.startPageId === deletePageId && <label className="mt-3 block text-[10px] text-white/55">새 시작 페이지를 지정하세요
            <select value={newStartPageId} onChange={event => setNewStartPageId(event.target.value)} className="mt-1 w-full rounded border border-white/15 bg-[#1a2526] px-2 py-2 text-xs text-white">
              {draft.pages.filter(item => item.id !== deletePageId).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>}
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setDeletePageId(null)} className="rounded border border-white/15 px-3 py-2 text-xs text-white/70">취소</button>
            <button type="button" onClick={confirmDeletePage} className="rounded bg-red-300/90 px-3 py-2 text-xs font-semibold text-[#241816]">삭제 및 연결 해제</button>
          </div>
        </section>
      </div>}

      {toast && <div role="status" className="fixed bottom-4 left-1/2 z-[10020] -translate-x-1/2 rounded border border-white/15 bg-[#263330] px-4 py-2 text-xs text-white shadow-xl">{toast}</div>}
    </div>
  )
}