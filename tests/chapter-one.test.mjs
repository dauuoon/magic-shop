import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const storageKey = 'spiria.game-state.v1'
const markedBoard = (ids, leaderId) => ({
  version: 3,
  size: 3,
  leaderId,
  mark: { effect: 'glow', position: [0, 0] },
  placements: [
    { materialId: leaderId, anchor: [0, 0], turns: 0 },
    ...ids.filter(id => id !== leaderId).map((materialId, index) => ({ materialId, anchor: [2, index], turns: 0 })),
  ],
  effects: [],
  paths: [],
})

test('chapter story scene presents its artwork, dialogue and retry error accessibly', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Scene } = await vite.ssrLoadModule('/src/components/ChapterOneScene.tsx')
    const html = renderToStaticMarkup(React.createElement(Scene, {
      frame: { image: 'letter-close-bright.png', alt: '빛나는 봉인', speaker: '로웬', speakerId: 'rowen', dialogue: '봉인이\n빛나요.' },
      actionLabel: '다시 시도', onAdvance: () => {}, onClose: () => {}, error: '저장하지 못했어요.',
    }))
    assert.match(html, /role="dialog"/)
    assert.match(html, /assets\/story\/story1\/letter-close-bright\.png/)
    assert.match(html, /chapter-one-scene-art is-glowing/)
    assert.match(html, /alt="빛나는 봉인"/)
    assert.match(html, /chapter-one-scene-avatar/)
    assert.match(html, /assets\/character\/auction\/rowen\.png/)
    assert.match(html, /· 우편배달부/)
    assert.match(html, /봉인이\n빛나요\./)
    assert.match(html, /role="alert"/)
    assert.match(html, /저장하지 못했어요\./)
    assert.match(html, /다시 시도/)
    const letter = renderToStaticMarkup(React.createElement(Scene, {
      frame: { image: 'letter-open.png', alt: '펼쳐진 편지', speaker: '편지', dialogue: '바람의 협곡에서.' },
      actionLabel: '다음', onAdvance: () => {}, onClose: () => {},
    }))
    assert.doesNotMatch(letter, /chapter-one-scene-avatar/)
    assert.doesNotMatch(letter, /chapter-one-scene-occupation/)
    assert.doesNotMatch(letter, /is-glowing/)
    const writtenLetter = renderToStaticMarkup(React.createElement(Scene, {
      frame: { image: 'letter-open.png', alt: '펼쳐진 편지', speaker: '편지', dialogue: '덕분에 오래 기다리던\n소식을 들을 수 있었답니다.\n\n정말 고마워요.\n\n바람의 협곡에서.', letterOnPaper: true },
      actionLabel: '다음', onAdvance: () => {}, onClose: () => {},
    }))
    assert.match(writtenLetter, /chapter-one-scene-art has-letter/)
    assert.match(writtenLetter, /편지의 앞부분은 흐려서 읽을 수 없습니다/)
    assert.match(writtenLetter, /chapter-one-scene-letter-faded/)
    assert.match(writtenLetter, /덕분에 오래 기다리던\n소식을 들을 수 있었답니다\.\n\n정말 고마워요\.\n\n바람의 협곡에서\./)
    const stamp = renderToStaticMarkup(React.createElement(Scene, {
      frame: { image: 'stamp-bright.png', alt: '빛나는 봉인', speaker: '로웬', dialogue: '봉인이 빛나요.' },
      actionLabel: '다음', onAdvance: () => {}, onClose: () => {},
    }))
    assert.match(stamp, /chapter-one-scene-art is-glowing/)
    const appraiser = renderToStaticMarkup(React.createElement(Scene, {
      frame: { image: 'stamp.png', alt: '봉인', speaker: '세레나', speakerId: 'serena', dialogue: '살펴볼게요.' },
      actionLabel: '다음', onAdvance: () => {}, onClose: () => {},
    }))
    assert.match(appraiser, /· 감정사/)
    const stone = renderToStaticMarkup(React.createElement(Scene, {
      frame: { image: 'letter-close.png', alt: '편지', speaker: '로웬', dialogue: '별빛을 비춰 볼게요.' },
      actionLabel: '다음', onAdvance: () => {}, onClose: () => {},
      stone: React.createElement('span', null, '제작한 마법석'),
    }))
    assert.match(stone, /chapter-one-scene-starlight/)
    assert.match(stone, /제작한 마법석/)
  } finally { await vite.close() }
})

test('story scene plays one paper sound for each advance or close action', async () => {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  const originalAudio = globalThis.Audio
  const played = []
  globalThis.Audio = class {
    constructor(src) { this.src = src }
    play() { played.push(this.src); return Promise.resolve() }
  }
  try {
    const { default: Scene } = await vite.ssrLoadModule('/src/components/ChapterOneScene.tsx')
    let advances = 0
    let closes = 0
    const scene = Scene({
      frame: { image: 'letter-open.png', alt: '편지', speaker: '편지', dialogue: '바람의 협곡에서.' },
      actionLabel: '다음', onAdvance: () => { advances++ }, onClose: () => { closes++ },
    })
    const children = React.Children.toArray(scene.props.children)
    const close = children.find(child => child.props['aria-label'] === '이야기 닫기')
    const caption = children.find(child => child.props.className === 'chapter-one-scene-caption')
    const advance = React.Children.toArray(caption.props.children).find(child => child.type === 'button')
    assert.deepEqual(played, [])
    for (const button of [advance, close]) {
      assert.equal(button.props['data-suppress-tap-sfx'], 'true')
      button.props.onClick()
    }
    assert.equal(advances, 1)
    assert.equal(closes, 1)
    assert.equal(played.length, 2)
    assert.ok(played.every(src => src.endsWith('/assets/sound/paper.mp3')))
  } finally {
    globalThis.Audio = originalAudio
    await vite.close()
  }
})

test('crafting displays the current chapter guidance on the original request parchment', async () => {
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { default: Quest } = await vite.ssrLoadModule('/src/components/ChapterOneQuest.tsx')
    const initial = store.getInitialState()
    const previousChapter = initial.chapterOne
    try {
      for (const [phase, text] of [
        ['clues', '감정 화면에서 오래된 편지를'],
        ['craft', '재료가 들어간 마법석을 만들어'],
        ['delivery', '마법석을 만들었어요'],
      ]) {
        initial.chapterOne = { ...previousChapter, phase }
        const html = renderToStaticMarkup(React.createElement(Quest))
        assert.match(html, /paper_bg_light_l\.png/)
        assert.ok(html.includes(text))
        assert.match(html, /data-tutorial-target="quest"/)
      }
      for (const phase of ['notStarted', 'welcome', 'request', 'waiting', 'intro', 'complete']) {
        initial.chapterOne = { ...previousChapter, phase }
        const html = renderToStaticMarkup(React.createElement(Quest))
        assert.match(html, /paper_bg_light_l\.png/)
        assert.match(html, /의뢰 내용이 없습니다/)
        assert.doesNotMatch(html, /제1장 · 오래된 편지/)
      }
    } finally { initial.chapterOne = previousChapter }
  } finally { await vite.close(); delete globalThis.localStorage }
})

test('chapter one persists from Rowen letter through appraiser clues, star-led crafting and delivery', async () => {
  const saved = new Map()
  let shouldFailStorage = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => {
      if (shouldFailStorage) throw new Error('Storage unavailable')
      saved.set(key, String(value))
    },
    removeItem: key => saved.delete(key),
  }
  const servers = []
  const loadStore = async () => {
    const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
    servers.push(vite)
    return (await vite.ssrLoadModule('/src/lib/store.ts')).default
  }

  try {
    const store = await loadStore()
    assert.ok(Object.values(store.getState().inventory).every(count => count === 0))
    assert.deepEqual(store.getState().completeTutorial(), { ok: true, reward: 100 })
    assert.equal(store.getState().inventory.flower, 1)
    assert.equal(store.getState().startChapterOne().ok, true)
    assert.equal(store.getState().chapterOne.phase, 'welcome')
    assert.equal(store.getState().rowen.met, true)
    assert.equal(store.getState().beginChapterOneRequest().ok, true)
    const startingCoins = store.getState().coins
    shouldFailStorage = true
    assert.deepEqual(store.getState().completeChapterOneIntroRequest(), { ok: false, reason: 'storage' })
    assert.equal(store.getState().inventory.flower, 1)
    assert.equal(store.getState().chapterOne.phase, 'request')
    shouldFailStorage = false
    assert.deepEqual(store.getState().completeChapterOneIntroRequest(), { ok: true })
    assert.equal(store.getState().inventory.flower, 0)
    assert.equal(store.getState().coins, startingCoins + 50)
    assert.equal(store.getState().chapterOne.phase, 'waiting')
    const waitingDay = store.getState().chapterOne.waitUntilDay
    assert.equal(store.getState().advanceGameDay(store.getState().gameDay.day).ok, true)
    assert.equal(store.getState().gameDay.day, waitingDay)
    assert.equal(store.getState().chapterOne.phase, 'intro')
    assert.equal(store.getState().acceptChapterOneLetter().ok, true)
    assert.deepEqual(store.getState().askChapterOneAppraiser('serena'), { ok: true, phase: 'clues' })
    assert.deepEqual(store.getState().askChapterOneAppraiser('edwin'), { ok: true, phase: 'craft' })

    const firstMaterials = ['star', 'soil', 'leaf']
    store.setState({ inventory: { star: 2, soil: 2, wind: 1, leaf: 1 } })
    const unrelated = store.getState().craftItemFromMaterials(
      firstMaterials, [40, 30, 30], 'data:image/png;base64,aGVsbG8=', 'star', 300, markedBoard(firstMaterials, 'star'), 344,
    )
    assert.equal(unrelated.ok, true)
    assert.equal(store.getState().chapterOne.phase, 'craft')
    const materials = ['wind', 'soil', 'star']
    const crafted = store.getState().craftItemFromMaterials(
      materials, [40, 30, 30], 'data:image/png;base64,aGVsbG8=', 'wind', 300, markedBoard(materials, 'wind'), 344,
    )
    assert.equal(crafted.ok, true)
    assert.equal(store.getState().chapterOne.phase, 'delivery')
    assert.equal(store.getState().chapterOne.craftedItemId, crafted.itemId)
    assert.equal(store.getState().inventory[crafted.itemId], 1)

    const beforeDelivery = saved.get(storageKey)
    shouldFailStorage = true
    assert.deepEqual(store.getState().completeChapterOneDelivery(), { ok: false, reason: 'storage' })
    assert.equal(saved.get(storageKey), beforeDelivery)
    assert.equal(store.getState().chapterOne.phase, 'delivery')
    shouldFailStorage = false

    assert.deepEqual(store.getState().completeChapterOneDelivery(), { ok: true })
    assert.equal(store.getState().chapterOne.phase, 'complete')
    assert.equal(store.getState().inventory[crafted.itemId], 0)
    assert.equal(store.getState().appraiserRelationships.rowen.affinity, 0.2)

    const restored = await loadStore()
    assert.equal(restored.getState().chapterOne.phase, 'complete')
    assert.equal(restored.getState().chapterOne.craftedItemId, crafted.itemId)
    assert.equal(restored.getState().inventory[crafted.itemId], 0)
  } finally {
    for (const vite of servers) await vite.close()
    delete globalThis.localStorage
  }
})

test('chapter one rejects actions out of order and an unrelated delivered stone', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    assert.deepEqual(store.getState().acceptChapterOneLetter(), { ok: false, reason: 'invalidPhase' })
    assert.deepEqual(store.getState().askChapterOneAppraiser('serena'), { ok: false, reason: 'invalidPhase' })
    assert.deepEqual(store.getState().completeChapterOneDelivery(), { ok: false, reason: 'invalidItem' })

    const unrelatedId = 'crafted_unrelated'
    store.setState({
      chapterOne: { phase: 'delivery', serenaClue: true, edwinClue: true, craftedItemId: unrelatedId, waitUntilDay: null },
      craftedItems: { [unrelatedId]: { id: unrelatedId, craftedMaterialIds: ['flower', 'leaf', 'water'], modifierMaterialId: 'soil' } },
      inventory: { [unrelatedId]: 1 },
    })

    assert.deepEqual(store.getState().completeChapterOneDelivery(), { ok: false, reason: 'invalidItem' })
    assert.equal(store.getState().inventory[unrelatedId], 1)

    store.setState(state => ({
      craftedItems: { [unrelatedId]: { ...state.craftedItems[unrelatedId], modifierMaterialId: 'star' } },
    }))
    assert.deepEqual(store.getState().completeChapterOneDelivery(), { ok: true })
    assert.equal(store.getState().inventory[unrelatedId], 0)
  } finally {
    await vite.close()
    delete globalThis.localStorage
  }
})

test('Serena is consulted first, failed saves can be retried, and older Edwin-first saves remain playable', async () => {
  let shouldFailStorage = false
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => { if (shouldFailStorage) throw new Error('Storage unavailable') },
    removeItem: () => {},
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    store.setState({ chapterOne: { ...store.getState().chapterOne, phase: 'clues' } })
    assert.deepEqual(store.getState().askChapterOneAppraiser('edwin'), { ok: false, reason: 'serenaFirst' })
    shouldFailStorage = true
    assert.deepEqual(store.getState().askChapterOneAppraiser('serena'), { ok: false, reason: 'storage' })
    assert.equal(store.getState().chapterOne.serenaClue, false)
    shouldFailStorage = false
    assert.deepEqual(store.getState().askChapterOneAppraiser('serena'), { ok: true, phase: 'clues' })
    assert.deepEqual(store.getState().askChapterOneAppraiser('edwin'), { ok: true, phase: 'craft' })
    store.setState(state => ({ chapterOne: { ...state.chapterOne, phase: 'clues', serenaClue: false, edwinClue: true } }))
    assert.deepEqual(store.getState().askChapterOneAppraiser('serena'), { ok: true, phase: 'craft' })
  } finally { await vite.close(); delete globalThis.localStorage }
})
