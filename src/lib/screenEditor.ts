import { createContext, useContext } from 'react'
import type { CSSProperties } from 'react'

export type LayerAnchor = 'scene' | 'bottom'
export type SceneHorizontalAnchor = 'left' | 'center' | 'right'
export type LayerVisualState = 'default' | 'pressed' | 'active' | 'disabled'
export type TapEffect = 'none' | 'press' | 'glow'
export type GameScreen = 'loading' | 'main' | 'expedition' | 'book' | 'craft' | 'craftResult' | 'bag' | 'profile' | 'license' | 'map1' | 'map2' | 'map3' | 'map4' | 'map5' | 'spiritDetail' | 'exchange' | 'sale' | 'auction'
export const MAIN_BGM_SCREENS: ReadonlySet<GameScreen> = new Set(['craft', 'craftResult', 'bag', 'book', 'spiritDetail', 'exchange'])
export type SceneLayerKind = 'image' | 'text'

export type SceneImageStyle = Pick<CSSProperties, 'objectFit' | 'objectPosition' | 'opacity' | 'filter' | 'borderRadius' | 'clipPath' | 'transform' | 'transformOrigin'> & { rotation?: number }

export type SceneTextStyle = {
  color: string
  fontFamily: string
  fontSize: number
  fontWeight: string
  lineHeight: number
  textAlign: 'left' | 'center' | 'right'
  whiteSpace?: 'normal' | 'nowrap' | 'pre' | 'pre-wrap' | 'pre-line' | 'break-spaces'
  letterSpacing?: string
  textTransform?: 'none' | 'capitalize' | 'uppercase' | 'lowercase' | 'full-width' | 'full-size-kana'
  backgroundColor?: CSSProperties['backgroundColor']
  border?: CSSProperties['border']
  borderRadius?: CSSProperties['borderRadius']
  boxShadow?: CSSProperties['boxShadow']
  textShadow?: CSSProperties['textShadow']
  padding?: CSSProperties['padding']
  responsiveFont?: { min: number; max: number; vwRatio: number; compactBelow?: number; compactFontSize?: number }
}

export function getResponsiveFontRule(element: Element): SceneTextStyle['responsiveFont'] {
  const rawClassName = typeof element.className === 'string' ? element.className : ''
  const clampRule = rawClassName.match(/clamp\((\d+(?:\.\d+)?)px,\s*(\d+(?:\.\d+)?)vw,\s*(\d+(?:\.\d+)?)px\)/)
  if (!clampRule) return undefined
  return { min: Number(clampRule[1]), vwRatio: Number(clampRule[2]) / 100, max: Number(clampRule[3]) }
}

export function findSceneTextSource(root: ParentNode, layer: SceneLayer): HTMLElement | null {
  if (!layer.sourceSelector) return null
  let source: HTMLElement | null = null
  try {
    source = root.querySelector<HTMLElement>(layer.sourceSelector)
  } catch {
    return null
  }
  if (!source) return null
  const candidates = [...Array.from(source.querySelectorAll<HTMLElement>('span,p,h1,h2,h3,label,div')), source]
  const hasTextChild = (element: HTMLElement) => Array.from(element.children).some(child => Boolean(child.textContent?.trim()))
  return candidates.find(element => (element.innerText?.trim() || element.textContent?.trim()) === layer.text && !hasTextChild(element))
    ?? candidates.find(element => (element.innerText?.trim() || element.textContent?.trim()) === layer.text)
    ?? candidates.find(element => !hasTextChild(element) && Boolean(element.innerText?.trim() || element.textContent?.trim()))
    ?? null
}

export function findSceneImageSource(root: ParentNode, layer: SceneLayer): HTMLImageElement | null {
  if (!layer.sourceSelector) return null
  try {
    const source = root.querySelector(layer.sourceSelector)
    if (!source) return null
    const expectedSource = new URL(resolveSceneAsset(getLayerImage(layer)), window.location.href).href
    if (source instanceof HTMLImageElement && (source.currentSrc === expectedSource || source.src === expectedSource)) return source
    return Array.from(source.querySelectorAll('img')).find(image => image.currentSrc === expectedSource || image.src === expectedSource) ?? null
  } catch {
    return null
  }
}

export function getSceneImageRotation(source: HTMLElement | null) {
  if (!source) return 0
  let rotation = 0
  for (let element: HTMLElement | null = source; element; element = element.parentElement) {
    const className = typeof element.className === 'string' ? element.className : ''
    if (!className.includes('rotate-')) continue
    const style = getComputedStyle(element)
    if (style.transform === 'none') continue
    const matrix = new DOMMatrix(style.transform)
    const angle = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI
    if (Math.abs(angle) < 0.05 || Math.abs(angle) >= 45) continue
    const [originX, originY] = style.transformOrigin.split(' ').map(value => Number.parseFloat(value))
    if (Math.abs(originX - element.offsetWidth / 2) < 1 && Math.abs(originY - element.offsetHeight / 2) < 1) rotation += angle
  }
  return rotation
}

export function getSceneImageStyle(source: HTMLElement | null, layer?: Pick<SceneLayer, 'imageFit' | 'imageStyle'>): SceneImageStyle {
  const sourceStyle = source ? getComputedStyle(source) : null
  const savedStyle = layer?.imageStyle
  const rotation = savedStyle?.rotation ?? getSceneImageRotation(source)
  let clipStyle: CSSStyleDeclaration | null = null
  for (let ancestor = source; ancestor; ancestor = ancestor.parentElement) {
    const ancestorStyle = getComputedStyle(ancestor)
    const clipsWithRadius = ancestorStyle.borderRadius !== '0px'
      && (ancestorStyle.overflowX === 'hidden' || ancestorStyle.overflowX === 'clip' || ancestorStyle.overflowY === 'hidden' || ancestorStyle.overflowY === 'clip')
    if (clipsWithRadius || ancestorStyle.clipPath !== 'none') {
      clipStyle = ancestorStyle
      break
    }
  }
  return {
    objectFit: (savedStyle?.objectFit ?? sourceStyle?.objectFit ?? layer?.imageFit ?? 'contain') as CSSProperties['objectFit'],
    objectPosition: savedStyle?.objectPosition ?? sourceStyle?.objectPosition,
    opacity: savedStyle?.opacity ?? (sourceStyle ? Number(sourceStyle.opacity) : undefined),
    filter: savedStyle?.filter ?? (sourceStyle?.filter !== 'none' ? sourceStyle?.filter : undefined),
    borderRadius: savedStyle?.borderRadius ?? (sourceStyle?.borderRadius !== '0px' ? sourceStyle?.borderRadius : clipStyle?.borderRadius !== '0px' ? clipStyle?.borderRadius : undefined),
    clipPath: savedStyle?.clipPath ?? (sourceStyle?.clipPath !== 'none' ? sourceStyle?.clipPath : clipStyle?.clipPath !== 'none' ? clipStyle?.clipPath : undefined),
    rotation: savedStyle?.rotation ?? (rotation || undefined),
    transform: savedStyle?.transform ?? (rotation ? `rotate(${rotation}deg)` : undefined),
    transformOrigin: savedStyle?.transformOrigin ?? (rotation ? 'center center' : undefined),
  }
}

export function getSceneTextStyle(element: HTMLElement | null, viewportWidth: number, fallback?: SceneTextStyle): SceneTextStyle {
  if (!element) {
    const responsiveFont = fallback?.responsiveFont
    const fontSize = responsiveFont
      ? viewportWidth <= (responsiveFont.compactBelow ?? -1) ? responsiveFont.compactFontSize ?? responsiveFont.min : Math.min(responsiveFont.max, Math.max(responsiveFont.min, viewportWidth * responsiveFont.vwRatio))
      : fallback?.fontSize ?? 16
    const baseFontSize = fallback?.fontSize ?? fontSize
    const baseLineHeight = fallback?.lineHeight ?? fontSize * 1.2
    const lineHeight = responsiveFont && baseFontSize > 0 ? baseLineHeight * fontSize / baseFontSize : baseLineHeight
    return { ...(fallback ?? { color: '#ffffff', fontFamily: 'Hahmlet', fontSize, fontWeight: '400', lineHeight, textAlign: 'center' }), fontSize, lineHeight }
  }
  const style = getComputedStyle(element)
  const parentSpanStyle = element.parentElement?.tagName === 'SPAN' ? getComputedStyle(element.parentElement) : null
  const hasBackground = (backgroundColor: string | undefined) => Boolean(backgroundColor && backgroundColor !== 'transparent' && backgroundColor !== 'rgba(0, 0, 0, 0)')
  const decorationStyle = parentSpanStyle && hasBackground(parentSpanStyle.backgroundColor) ? parentSpanStyle : style
  const responsiveFont = getResponsiveFontRule(element) ?? fallback?.responsiveFont
  const fontSize = responsiveFont
    ? viewportWidth <= (responsiveFont.compactBelow ?? -1) ? responsiveFont.compactFontSize ?? responsiveFont.min : Math.min(responsiveFont.max, Math.max(responsiveFont.min, viewportWidth * responsiveFont.vwRatio))
    : Number.parseFloat(style.fontSize) || fallback?.fontSize || 16
  const rawLineHeight = Number.parseFloat(style.lineHeight) || fallback?.lineHeight || fontSize * 1.2
  const sourceFontSize = Number.parseFloat(style.fontSize) || fallback?.fontSize || fontSize
  const lineHeight = responsiveFont && sourceFontSize > 0 ? rawLineHeight * fontSize / sourceFontSize : rawLineHeight
  const textAlign = style.textAlign === 'left' || style.textAlign === 'right' ? style.textAlign : 'center'
  return {
    color: style.color || fallback?.color || '#ffffff',
    fontFamily: style.fontFamily || fallback?.fontFamily || 'Hahmlet',
    fontSize,
    fontWeight: style.fontWeight || fallback?.fontWeight || '400',
    lineHeight,
    textAlign,
    whiteSpace: fallback?.whiteSpace === 'pre-line' ? 'pre-line' : style.whiteSpace as SceneTextStyle['whiteSpace'],
    letterSpacing: style.letterSpacing,
    textTransform: style.textTransform as SceneTextStyle['textTransform'],
    backgroundColor: hasBackground(style.backgroundColor) ? style.backgroundColor : decorationStyle.backgroundColor,
    border: decorationStyle.borderStyle !== 'none' && decorationStyle.borderWidth !== '0px' ? decorationStyle.border : undefined,
    borderRadius: decorationStyle.borderRadius !== '0px' ? decorationStyle.borderRadius : undefined,
    boxShadow: decorationStyle.boxShadow !== 'none' ? decorationStyle.boxShadow : undefined,
    textShadow: style.textShadow !== 'none' ? style.textShadow : undefined,
    padding: decorationStyle.padding !== '0px' ? decorationStyle.padding : undefined,
    responsiveFont,
  }
}

export type SceneLayer = {
  id: string
  name: string
  image: string
  kind?: SceneLayerKind
  text?: string
  textStyle?: SceneTextStyle
  x: number
  y: number
  width: number
  height: number
  referenceWidth?: number
  horizontalAnchor?: SceneHorizontalAnchor
  z: number
  anchor: LayerAnchor
  aspectRatioLocked?: boolean
  states: Partial<Record<LayerVisualState, string>>
  imageFileName?: string
  imageFit?: 'contain' | 'cover' | 'fill'
  imageStyle?: SceneImageStyle
  groupBackground?: {
    x: number
    y: number
    width: number
    height: number
    referenceWidth?: number
    horizontalAnchor?: SceneHorizontalAnchor
    z: number
    style: Pick<CSSProperties, 'backgroundColor' | 'backgroundImage' | 'backgroundSize' | 'backgroundPosition' | 'backgroundRepeat' | 'border' | 'borderRadius' | 'boxShadow' | 'backdropFilter'>
  }
  stateFileNames?: Partial<Record<LayerVisualState, string>>
  effect: TapEffect
  tapSound?: string
  tapSoundFileName?: string
  destinationPageId?: string
  groupId?: string
  groupName?: string
  sourceSelector?: string
}

export type ScenePage = {
  id: string
  name: string
  background: string
  backgroundFileName?: string
  bgm?: string
  bgmFileName?: string
  gameScreen?: GameScreen
  elementImportRevision?: number
  hiddenSourceSelectors?: string[]
  hiddenCoreLayerIds?: string[]
  layers: SceneLayer[]
}

export type SceneProject = {
  version: 1
  schemaRevision?: number
  updatedAt: number
  startPageId: string
  pages: ScenePage[]
}

export const SCENE_DESIGN_WIDTH = 393
export const SCENE_DESIGN_HEIGHT = 873
export const SCENE_ELEMENT_IMPORT_REVISION = 20
export const SCENE_VIEWPORT_PRESETS = [
  { id: 'current', label: '현재 브라우저', width: null, height: null },
  { id: 'iphone-se', label: 'iPhone SE · 375×667', width: 375, height: 667 },
  { id: 'iphone-15', label: 'iPhone 15 · 393×852', width: 393, height: 852 },
  { id: 'galaxy-s', label: 'Galaxy S · 360×740', width: 360, height: 740 },
  { id: 'galaxy-ultra', label: 'Galaxy Ultra · 412×915', width: 412, height: 915 },
] as const
export type SceneViewportPresetId = typeof SCENE_VIEWPORT_PRESETS[number]['id']
export const SceneViewportWidthContext = createContext<number | null>(null)
export const SceneViewportHeightContext = createContext<number | null>(null)
export const SceneDesignWidthContext = createContext(SCENE_DESIGN_WIDTH)

export function useSceneViewportWidth() {
  return useContext(SceneViewportWidthContext) ?? (typeof window === 'undefined' ? SCENE_DESIGN_WIDTH : window.innerWidth)
}

export function useSceneViewportHeight() {
  return useContext(SceneViewportHeightContext) ?? (typeof window === 'undefined' ? SCENE_DESIGN_HEIGHT : window.innerHeight)
}

export function useSceneDesignWidth() {
  return useContext(SceneDesignWidthContext)
}

export const DEFAULT_SCENE_PROJECT: SceneProject = {
  version: 1,
  schemaRevision: 8,
  updatedAt: 0,
  startPageId: 'main',
  pages: [
    {
      id: 'main',
      name: '메인 화면 (MainScreen.tsx)',
      background: 'assets/background/main_back_em.png',
      backgroundFileName: 'main_back_em.png',
      bgm: 'assets/sound/bgm1.mp3',
      bgmFileName: 'bgm1.mp3',
      gameScreen: 'main',
      layers: [
        { id: 'exchange', name: '교환소', image: 'assets/particle/home.png', imageFileName: 'home.png', x: 4, y: 471, width: 231, height: 227, z: 1, anchor: 'scene', aspectRatioLocked: true, states: {}, effect: 'press', destinationPageId: 'screen-exchange', horizontalAnchor: 'center' },
        { id: 'expedition', name: '탐험', image: 'assets/particle/dun.png', imageFileName: 'dun.png', x: 168, y: 556, width: 218, height: 249, z: 2, anchor: 'scene', aspectRatioLocked: true, states: {}, effect: 'press', destinationPageId: 'screen-expedition', horizontalAnchor: 'center' },
        { id: 'craft', name: '제조', image: 'assets/particle/pot.png', imageFileName: 'pot.png', x: 98, y: 685, width: 196, height: 131, z: 3, anchor: 'scene', aspectRatioLocked: true, states: {}, effect: 'press', destinationPageId: 'screen-craft', horizontalAnchor: 'center' },
      ],
    },
    { id: 'screen-loading', name: '로딩 (LoadingScreen.tsx)', background: 'assets/background/loading.png', backgroundFileName: 'loading.png', bgm: 'assets/sound/bgm1.mp3', bgmFileName: 'bgm1.mp3', gameScreen: 'loading', layers: [] },
    { id: 'screen-expedition', name: '탐험 (ExpeditionScreen.tsx)', background: 'assets/background/map_back.png', backgroundFileName: 'map_back.png', bgm: 'assets/sound/expedition_bgm.mp3', bgmFileName: 'expedition_bgm.mp3', gameScreen: 'expedition', layers: [] },
    { id: 'screen-book', name: '도감 (BookScreen.tsx)', background: 'assets/background/book.png', backgroundFileName: 'book.png', bgm: 'assets/sound/bgm1.mp3', bgmFileName: 'bgm1.mp3', gameScreen: 'book', layers: [] },
    { id: 'screen-craft', name: '제조 (CraftScreen.tsx)', background: 'assets/background/make_back.png', backgroundFileName: 'make_back.png', bgm: 'assets/sound/bgm1.mp3', bgmFileName: 'bgm1.mp3', gameScreen: 'craft', layers: [] },
    { id: 'screen-craft-result', name: '제조 결과 (CraftResultScreen.tsx)', background: 'assets/background/make_back.png', backgroundFileName: 'make_back.png', bgm: 'assets/sound/bgm1.mp3', bgmFileName: 'bgm1.mp3', gameScreen: 'craftResult', layers: [] },
    { id: 'screen-bag', name: '가방 (InventoryScreen.tsx)', background: 'assets/background/bag_bg.png', backgroundFileName: 'bag_bg.png', bgm: 'assets/sound/bgm1.mp3', bgmFileName: 'bgm1.mp3', gameScreen: 'bag', layers: [] },
    { id: 'screen-profile', name: '프로필 (ProfileScreen.tsx)', background: 'assets/background/profile_back.png', backgroundFileName: 'profile_back.png', bgm: 'assets/sound/magic_bgm.mp3', bgmFileName: 'magic_bgm.mp3', gameScreen: 'profile', layers: [] },
    { id: 'screen-license', name: '라이선스 (LicenseScreen.tsx)', background: 'assets/background/book.png', backgroundFileName: 'book.png', bgm: 'assets/sound/magic_bgm.mp3', bgmFileName: 'magic_bgm.mp3', gameScreen: 'license', layers: [] },
    { id: 'screen-map1', name: '별빛 숲 (Map1Screen.tsx)', background: 'assets/background/map1_back.png', backgroundFileName: 'map1_back.png', bgm: 'assets/sound/expedition_bgm.mp3', bgmFileName: 'expedition_bgm.mp3', gameScreen: 'map1', layers: [] },
    { id: 'screen-map2', name: '바람 협곡 (Map2Screen.tsx)', background: 'assets/background/map2_back.png', backgroundFileName: 'map2_back.png', bgm: 'assets/sound/expedition_bgm.mp3', bgmFileName: 'expedition_bgm.mp3', gameScreen: 'map2', layers: [] },
    { id: 'screen-map3', name: '얼음 들판 (Map3Screen.tsx)', background: 'assets/background/map3_back.png', backgroundFileName: 'map3_back.png', bgm: 'assets/sound/expedition_bgm.mp3', bgmFileName: 'expedition_bgm.mp3', gameScreen: 'map3', layers: [] },
    { id: 'screen-map4', name: '화산 (Map4Screen.tsx)', background: 'assets/background/map4_back.png', backgroundFileName: 'map4_back.png', bgm: 'assets/sound/expedition_bgm.mp3', bgmFileName: 'expedition_bgm.mp3', gameScreen: 'map4', layers: [] },
    { id: 'screen-map5', name: '어둠 늪 (Map5Screen.tsx)', background: 'assets/background/map5_back.png', backgroundFileName: 'map5_back.png', bgm: 'assets/sound/expedition_bgm.mp3', bgmFileName: 'expedition_bgm.mp3', gameScreen: 'map5', layers: [] },
    { id: 'screen-spirit-detail', name: '정령 상세 (SpiritDetailScreen.tsx)', background: 'assets/background/book.png', backgroundFileName: 'book.png', bgm: 'assets/sound/bgm1.mp3', bgmFileName: 'bgm1.mp3', gameScreen: 'spiritDetail', layers: [] },
    { id: 'screen-exchange', name: '교환소 (ExchangeScreen.tsx)', background: 'assets/background/book.png', backgroundFileName: 'book.png', bgm: 'assets/sound/bgm1.mp3', bgmFileName: 'bgm1.mp3', gameScreen: 'exchange', layers: [] },
    { id: 'screen-sale', name: '판매 (TradeScreen.tsx)', background: '', bgm: 'assets/sound/magic_bgm.mp3', gameScreen: 'sale', layers: [] },
    { id: 'screen-auction', name: '경매 (TradeScreen.tsx)', background: '', bgm: 'assets/sound/magic_bgm.mp3', gameScreen: 'auction', layers: [] },
  ],
}

function migrateLegacyCoordinateScale(project: SceneProject): SceneProject {
  if (project.schemaRevision === 4) return project

  const pages = project.pages.map(page => {
    const usesLegacyScale = page.layers.some(layer =>
      layer.x > SCENE_DESIGN_WIDTH
      || layer.y > SCENE_DESIGN_HEIGHT
      || layer.width > SCENE_DESIGN_WIDTH
      || layer.height > SCENE_DESIGN_HEIGHT)
    if (!usesLegacyScale) return page

    return {
      ...page,
      layers: page.layers.map(layer => ({
        ...layer,
        x: Math.round(layer.x * SCENE_DESIGN_WIDTH / 900),
        y: Math.round(layer.y * SCENE_DESIGN_HEIGHT / 2000),
        width: Math.max(1, Math.round(layer.width * SCENE_DESIGN_WIDTH / 900)),
        height: Math.max(1, Math.round(layer.height * SCENE_DESIGN_HEIGHT / 2000)),
      })),
    }
  })

  return { ...project, schemaRevision: 4, pages }
}

function migrateResponsiveText(project: SceneProject): SceneProject {
  if (project.schemaRevision === 6) return project
  const pages = project.pages.map(page => ({
    ...page,
    layers: page.layers.map(layer => {
      if (layer.kind !== 'text' || layer.textStyle?.responsiveFont) return layer
      const text = layer.text?.trim()
      let responsiveFont: SceneTextStyle['responsiveFont']
      if (text === '교환소 가기' || text === '탐험 가기') responsiveFont = { min: 12, max: 15, vwRatio: 0.03 }
      else if (text === '아이템 제작' || text === '제작 하기') responsiveFont = { min: 13, max: 16, vwRatio: 0.032 }
      else if (['의뢰서', '제작', '도감', '가방', '탐험'].includes(text ?? '')) responsiveFont = { min: 14, max: 14, vwRatio: 0, compactBelow: 360, compactFontSize: 13 }
      else if (text === '1,250' || text === '5') responsiveFont = { min: 14, max: 14, vwRatio: 0, compactBelow: 360, compactFontSize: 12 }
      return responsiveFont ? { ...layer, textStyle: { ...layer.textStyle!, responsiveFont } } : layer
    }),
  }))
  return { ...project, schemaRevision: 6, pages }
}

function migrateTextLayerBounds(project: SceneProject): SceneProject {
  if (project.schemaRevision === 6) return project
  const pages = project.pages.map(page => ({
    ...page,
    layers: page.layers.map(layer => layer.kind !== 'text' ? layer : {
      ...layer,
      x: layer.x - 8,
      width: layer.width + 16,
      aspectRatioLocked: false,
    }),
  }))
  return { ...project, schemaRevision: 6, pages }
}

function migrateMissingMainLayers(project: SceneProject): SceneProject {
  if (project.schemaRevision === 7) return project
  const defaultMain = DEFAULT_SCENE_PROJECT.pages.find(page => page.id === 'main')!
  const pages = project.pages.map(page => {
    if (page.gameScreen !== 'main' && page.id !== 'main') return page
    const hiddenIds = new Set(page.hiddenCoreLayerIds ?? [])
    const missingLayers = defaultMain.layers
      .filter(layer => !page.layers.some(existing => existing.id === layer.id) && !hiddenIds.has(layer.id))
      .map((layer, index) => ({ ...layer, z: Math.max(0, ...page.layers.map(existing => existing.z)) + index + 1 }))
    return missingLayers.length ? { ...page, layers: [...page.layers, ...missingLayers] } : page
  })
  return { ...project, schemaRevision: 7, pages }
}

export function upgradeSceneProject(project: SceneProject): SceneProject {
  const upgraded = upgradeSceneProjectSchema(project)
  let changed = upgraded.schemaRevision !== 8
  const pages = upgraded.pages.map(page => {
    if (['wagon', 'schedule'].includes(page.gameScreen ?? '')) {
      changed = true
      return { ...page, gameScreen: undefined }
    }
    if (upgraded.schemaRevision !== 8 && page.gameScreen && MAIN_BGM_SCREENS.has(page.gameScreen)
      && page.bgm === 'assets/sound/magic_bgm.mp3') {
      return { ...page, bgm: 'assets/sound/bgm1.mp3', bgmFileName: 'bgm1.mp3' }
    }
    return page
  })

  for (const screen of ['sale', 'auction'] as const) {
    if (pages.some(page => page.gameScreen === screen)) continue
    const template = DEFAULT_SCENE_PROJECT.pages.find(page => page.gameScreen === screen)!
    let id = template.id
    let suffix = 2
    while (pages.some(page => page.id === id)) id = `${template.id}-${suffix++}`
    pages.push({ ...template, id, layers: [] })
    changed = true
  }

  return changed ? { ...upgraded, schemaRevision: 8, pages } : upgraded
}

function upgradeSceneProjectSchema(project: SceneProject): SceneProject {
  if (project.schemaRevision === 7 || project.schemaRevision === 8) return project
  if (project.schemaRevision === 6) return migrateMissingMainLayers(project)
  if (project.schemaRevision === 5) return migrateMissingMainLayers(migrateTextLayerBounds(project))
  if (project.schemaRevision === 4) return migrateMissingMainLayers(migrateTextLayerBounds(migrateResponsiveText(project)))
  if (project.schemaRevision === 3) return migrateMissingMainLayers(migrateTextLayerBounds(migrateResponsiveText(migrateLegacyCoordinateScale(project))))

  if (project.schemaRevision === 2) {
    const defaultMain = DEFAULT_SCENE_PROJECT.pages.find(page => page.id === 'main')!
    const pages = project.pages.map(page => page.gameScreen !== 'main' ? page : {
      ...page,
      name: page.name === '메인 화면' ? defaultMain.name : page.name,
      layers: defaultMain.layers.map(defaultLayer => {
        const savedLayer = page.layers.find(layer => layer.id === defaultLayer.id)
        if (!savedLayer) return defaultLayer
        return {
          ...defaultLayer,
          ...savedLayer,
          name: ['공방', '던전', '솥'].includes(savedLayer.name) ? defaultLayer.name : savedLayer.name,
          image: savedLayer.image || defaultLayer.image,
          imageFileName: savedLayer.imageFileName || defaultLayer.imageFileName,
          aspectRatioLocked: savedLayer.aspectRatioLocked ?? true,
        }
      }).concat(page.layers.filter(layer => !defaultMain.layers.some(defaultLayer => defaultLayer.id === layer.id))),
    })
    return migrateMissingMainLayers(migrateTextLayerBounds(migrateResponsiveText(migrateLegacyCoordinateScale({ ...project, schemaRevision: 3, pages }))))
  }

  const existingMain = project.pages.find(page => page.id === 'main')

  const builtInPageIds = new Set(DEFAULT_SCENE_PROJECT.pages.map(page => page.id))
  const pages = DEFAULT_SCENE_PROJECT.pages.map(template => {
    const existing = project.pages.find(page => page.id === template.id || page.gameScreen === template.gameScreen)
    if (!existing) return template

    if (template.id !== 'main') {
      return { ...template, ...existing, id: template.id, gameScreen: template.gameScreen }
    }

    const migratedLayers = template.layers.map(defaultLayer => {
      const savedLayer = existing.layers.find(layer => layer.id === defaultLayer.id)
      if (!savedLayer) return defaultLayer
      return {
        ...defaultLayer,
        ...savedLayer,
        name: ['공방', '던전', '솥'].includes(savedLayer.name) ? defaultLayer.name : savedLayer.name,
        image: savedLayer.image || defaultLayer.image,
        imageFileName: savedLayer.imageFileName || defaultLayer.imageFileName,
        aspectRatioLocked: savedLayer.aspectRatioLocked ?? true,
        destinationPageId: savedLayer.destinationPageId || defaultLayer.destinationPageId,
      }
    })

    return {
      ...template,
      ...existing,
      name: existing.name === '메인 화면' ? template.name : existing.name,
      id: template.id,
      gameScreen: template.gameScreen,
      layers: [...migratedLayers, ...existing.layers.filter(layer => !template.layers.some(defaultLayer => defaultLayer.id === layer.id))],
    }
  })

  const builtInGameScreens = new Set(DEFAULT_SCENE_PROJECT.pages.map(page => page.gameScreen).filter(Boolean))
  const customPages = project.pages.filter(page => !builtInPageIds.has(page.id) && (!page.gameScreen || !builtInGameScreens.has(page.gameScreen)))
  return migrateMissingMainLayers(migrateTextLayerBounds(migrateResponsiveText(migrateLegacyCoordinateScale({ ...project, schemaRevision: 3, pages: [...pages, ...customPages] }))))
}

const DB_NAME = 'spiria-screen-editor'
const DB_VERSION = 1
const STORE_NAME = 'projects'
const PROJECT_KEY = 'applied'
const STORAGE_KEY = 'spiria.screen-editor.project.v1'
const listeners = new Set<() => void>()
let currentProject = DEFAULT_SCENE_PROJECT

export function getEditorProject() {
  return currentProject
}

export function subscribeToEditorProject(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function publish(project: SceneProject) {
  currentProject = project
  for (const listener of listeners) listener()
}

export function cloneSceneProject(project: SceneProject): SceneProject {
  return JSON.parse(JSON.stringify(project)) as SceneProject
}

export function isSceneProject(value: unknown): value is SceneProject {
  if (!value || typeof value !== 'object') return false
  const project = value as Partial<SceneProject>
  return project.version === 1
    && typeof project.startPageId === 'string'
    && Array.isArray(project.pages)
    && project.pages.length > 0
    && project.pages.every(page => page
      && typeof page.id === 'string'
      && typeof page.name === 'string'
      && typeof page.background === 'string'
      && Array.isArray(page.layers)
      && page.layers.every(layer => layer
        && typeof layer.id === 'string'
        && typeof layer.image === 'string'
        && Number.isFinite(layer.x)
        && Number.isFinite(layer.y)
        && Number.isFinite(layer.width)
        && Number.isFinite(layer.height)
        && Number.isFinite(layer.z)))
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (!('indexedDB' in window)) return Promise.resolve(null)

  return new Promise(resolve => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
  })
}

async function readIndexedProject(): Promise<SceneProject | null> {
  const database = await openDatabase()
  if (!database) return null

  return new Promise(resolve => {
    const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(PROJECT_KEY)
    request.onsuccess = () => {
      database.close()
      resolve(isSceneProject(request.result) ? request.result : null)
    }
    request.onerror = () => {
      database.close()
      resolve(null)
    }
  })
}

async function readBundledProject(): Promise<SceneProject | null> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}screen-editor-project.json`)
    if (!response.ok || !response.headers.get('content-type')?.includes('json')) return null
    const project: unknown = await response.json()
    return isSceneProject(project) ? project : null
  } catch {
    return null
  }
}

export async function hydrateEditorProject() {
  const [bundledProject, indexedProject] = await Promise.all([readBundledProject(), readIndexedProject()])
  let project = indexedProject ?? bundledProject

  if (!project) {
    try {
      const localProject: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
      if (isSceneProject(localProject)) project = localProject
    } catch {
      // Ignore unavailable or malformed browser storage.
    }
  }

  if (bundledProject && indexedProject && bundledProject.updatedAt > indexedProject.updatedAt) {
    project = bundledProject
  }

  if (!project) return currentProject

  const upgradedProject = upgradeSceneProject(project)
  if (upgradedProject !== project) return applyEditorProject(upgradedProject)

  publish(project)
  return currentProject
}

export async function applyEditorProject(project: SceneProject) {
  const savedProject = { ...cloneSceneProject(project), updatedAt: Date.now() }
  const database = await openDatabase()

  if (database) {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).put(savedProject, PROJECT_KEY)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    }).finally(() => database.close())
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(savedProject))
  }

  publish(savedProject)
  return savedProject
}

export function resolveSceneAsset(source: string) {
  if (!source) return ''
  if (/^(data:|blob:|https?:\/\/)/.test(source)) return source
  return `${import.meta.env.BASE_URL}${source.replace(/^\//, '')}`
}

export function getLayerImage(layer: SceneLayer, state: LayerVisualState = 'default') {
  return layer.states[state] || layer.image
}

export function getSceneHorizontalAnchor(x: number, width: number, referenceWidth = SCENE_DESIGN_WIDTH): SceneHorizontalAnchor {
  const centerRatio = (x + width / 2) / Math.max(1, referenceWidth)
  return centerRatio < 0.33 ? 'left' : centerRatio > 0.67 ? 'right' : 'center'
}

export function getSceneLayerLeft(layer: { x: number; width: number; referenceWidth?: number; horizontalAnchor?: SceneHorizontalAnchor; id?: string; name?: string; groupName?: string; groupBackground?: { horizontalAnchor?: SceneHorizontalAnchor } }, sceneWidth = SCENE_DESIGN_WIDTH) {
  const referenceWidth = layer.referenceWidth ?? SCENE_DESIGN_WIDTH
  const extraWidth = sceneWidth - referenceWidth
  const isMainCoreLayer = Boolean(layer.id && ['exchange', 'expedition', 'craft'].includes(layer.id))
    || ['공방', '던전', '솥'].includes(layer.groupName ?? layer.name ?? '')
  const horizontalAnchor = layer.horizontalAnchor ?? layer.groupBackground?.horizontalAnchor ?? (isMainCoreLayer ? 'center' : getSceneHorizontalAnchor(layer.x, layer.width, referenceWidth))
  const offset = horizontalAnchor === 'left' ? 0 : horizontalAnchor === 'right' ? extraWidth : extraWidth / 2
  return layer.x + offset
}

export function getLayerStyle(layer: SceneLayer, sceneWidth = SCENE_DESIGN_WIDTH): React.CSSProperties {
  const style: React.CSSProperties = {
    position: 'absolute',
    left: `${getSceneLayerLeft(layer, sceneWidth)}px`,
    width: `${layer.width}px`,
    height: `${layer.height}px`,
    zIndex: layer.z,
    maxWidth: 'none',
  }

  if (layer.anchor === 'bottom') style.bottom = `${layer.y}px`
  else style.top = `${layer.y}px`
  return style
}