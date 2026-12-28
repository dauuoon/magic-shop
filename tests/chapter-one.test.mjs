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
      frame: { image: 'letter-open.png', alt: '펼쳐진 편지', speaker: '편지', dialogue: '덕분에 오래 기다리던\n소식을 들을 수 있었답니다.\n\n정말 고마워요.\n\n\n-바람의 협곡에서-', letterOnPaper: true },
      actionLabel: '다음', onAdvance: () => {}, onClose: () => {},
    }))
    assert.match(writtenLetter, /chapter-one-scene-art has-letter/)
    assert.match(writtenLetter, /편지의 앞부분은 흐려서 읽을 수 없습니다/)
    assert.match(writtenLetter, /chapter-one-scene-letter-faded/)
    assert.match(writtenLetter, /덕분에 오래 기다리던\n소식을 들을 수 있었답니다\.\n\n정말 고마워요\.\n\n\n-바람의 협곡에서-/)
    const reply = renderToStaticMarkup(React.createElement(Scene, {
      frame: { image: 'letter-open.png', alt: '편지', speaker: '로웬', speakerId: 'rowen',
        dialogue: '누군가에게 고마움을\n전하는 답장인가 봐요.', paperText: '정말 고마워요.' },
      actionLabel: '다음', onAdvance: () => {}, onClose: () => {},
    }))
    assert.match(reply, /chapter-one-scene-letter/)
    assert.match(reply, /정말 고마워요\./)
    assert.match(reply, /누군가에게 고마움을\n전하는 답장인가 봐요\./)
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
    const clue = renderToStaticMarkup(React.createElement(Scene, {
      frame: { image: 'stamp.png', alt: '봉인', speaker: '✦ 단서 획득 ✦', dialogue: '별과 바람이 들어간 마법석을 로웬에게.', clue: true },
      actionLabel: '다음', onAdvance: () => {}, onClose: () => {},
    }))
    assert.match(clue, /chapter-one-scene-caption is-clue/)
    assert.match(clue, /<u>별과 바람<\/u>/)
    assert.match(clue, /<u>마법석<\/u>/)
    assert.match(clue, /<u>로웬<\/u>/)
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
    let previous = 0
    let closes = 0
    const scene = Scene({
      frame: { image: 'letter-open.png', alt: '편지', speaker: '편지', dialogue: '바람의 협곡에서.' },
      actionLabel: '다음', onAdvance: () => { advances++ }, onPrevious: () => { previous++ }, onClose: () => { closes++ },
    })
    const children = React.Children.toArray(scene.props.children)
    const close = children.find(child => child.props['aria-label'] === '이야기 닫기')
    const caption = children.find(child => child.props.className === 'chapter-one-scene-caption')
    const actions = React.Children.toArray(caption.props.children).find(child => child.props.className === 'chapter-one-scene-actions')
    const buttons = React.Children.toArray(actions.props.children)
    const advance = buttons.find(child => child.props.children?.props?.children === '다음')
    const back = buttons.find(child => child.props.children?.props?.children === '이전')
    assert.deepEqual(played, [])
    for (const button of [advance, back, close]) {
      assert.equal(button.props['data-suppress-tap-sfx'], 'true')
      button.props.onClick()
    }
    assert.equal(advances, 1)
    assert.equal(previous, 1)
    assert.equal(closes, 1)
    assert.equal(played.length, 3)
    assert.ok(played.every(src => src.endsWith('/assets/sound/paper.mp3')))
  } finally {
    globalThis.Audio = originalAudio
    await vite.close()
  }
})

test('day two explorations persist missing chapter materials in their actual results', async () => {
  const saved = new Map()
  let fail = false
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw new Error('Storage unavailable'); saved.set(key, String(value)) },
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const state = store.getState()
    store.setState({ tutorialCompleted: true, progressionEnabled: true, inventory: {},
      chapterOne: { ...state.chapterOne, phase: 'clues' },
      gameDay: { ...state.gameDay, day: 2, activities: 0, pending: null } })
    const result = { exp: 0, gold: 0, materials: 0, mana: 0, auctionTickets: 0, itemRewards: [], etcRewards: [] }
    fail = true
    assert.deepEqual(store.getState().completeExploration(1, result, false), { ok: false })
    assert.deepEqual(store.getState().inventory, {})
    assert.equal(store.getState().gameDay.activities, 0)
    fail = false
    const first = store.getState().completeExploration(1, result, false)
    assert.equal(first.ok, true)
    assert.deepEqual(first.result.itemRewards.map(item => [item.id, item.count]), [['star', 1]])
    assert.equal(first.result.materials, 1)
    const second = store.getState().completeExploration(1, result, false)
    assert.deepEqual(second.result.itemRewards.map(item => [item.id, item.count]), [['wind', 1]])
    assert.equal(JSON.parse(saved.get(storageKey)).inventory.wind, 1)
    const third = store.getState().completeExploration(1, result, false)
    assert.deepEqual(third.result.itemRewards, [])
    assert.deepEqual(store.getState().gameDay.pending.result, third.result)

    store.setState({ inventory: { wind: 1 }, gameDay: { ...state.gameDay, day: 2, activities: 2, pending: null } })
    const missingStar = store.getState().completeExploration(1, result, false)
    assert.equal(missingStar.result.itemRewards[0].id, 'star')
    assert.equal(store.getState().gameDay.pending.result.itemRewards[0].id, 'star')
    store.setState({ inventory: {}, gameDay: { ...state.gameDay, day: 3, activities: 0, pending: null } })
    assert.deepEqual(store.getState().completeExploration(1, result, false).result.itemRewards, [])

    store.setState({ screen: 'map1', activeHiddenStage: null, inventory: { forest_trace: 5, star: 1 },
      gameDay: { ...state.gameDay, day: 2, activities: 0, pending: null } })
    const skipped = store.getState().completeExpeditionSkip(1,
      { exp: 0, gold: 0, mana: 0, auctionTickets: 0, items: [] }, result)
    assert.equal(skipped.ok, true)
    assert.equal(skipped.result.itemRewards[0].id, 'wind')
    assert.equal(store.getState().inventory.wind, 1)
  } finally { await vite.close(); delete globalThis.localStorage }
})

test('expedition map reveals only unlocked regions and remembers story unlocks', async () => {
  const saved = new Map()
  globalThis.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: key => saved.delete(key),
  }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { default: Expedition } = await vite.ssrLoadModule('/src/components/ExpeditionScreen.tsx')
    const initial = store.getInitialState()
    const previous = { level: initial.level, chapterOne: initial.chapterOne, seenUnlockedStageCount: initial.seenUnlockedStageCount }
    try {
      initial.level = 1
      initial.seenUnlockedStageCount = 1
      initial.chapterOne = { ...initial.chapterOne, phase: 'intro' }
      const locked = renderToStaticMarkup(React.createElement(Expedition))
      assert.match(locked, /assets\/particle\/map1\.png/)
      assert.doesNotMatch(locked, /assets\/particle\/map[2345]\.png/)
      initial.chapterOne = { ...initial.chapterOne, phase: 'complete' }
      const unlocked = renderToStaticMarkup(React.createElement(Expedition))
      assert.match(unlocked, /assets\/particle\/map2\.png/)
      assert.doesNotMatch(unlocked, /assets\/particle\/map[345]\.png/)
      store.setState({ level: 1, chapterOne: initial.chapterOne, seenUnlockedStageCount: 1 })
      store.getState().acknowledgeExpeditionMapUnlockNotifications()
      assert.equal(store.getState().seenUnlockedStageCount, 2)
      assert.equal(JSON.parse(saved.get('spiria.notification-seen.v1')).seenUnlockedStageCount, 2)
    } finally { Object.assign(initial, previous) }
  } finally { await vite.close(); delete globalThis.localStorage }
})

test('crafting displays the current chapter guidance on the original request parchment', async () => {
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: store } = await vite.ssrLoadModule('/src/lib/store.ts')
    const { default: Quest } = await vite.ssrLoadModule('/src/components/ChapterOneQuest.tsx')
    const initial = store.getInitialState()
    const previousChapter = initial.chapterOne
    const previousChapterTwo = initial.chapterTwo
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
      for (const phase of ['notStarted', 'welcome', 'request', 'waiting', 'intro']) {
        initial.chapterOne = { ...previousChapter, phase }
        const html = renderToStaticMarkup(React.createElement(Quest))
        assert.match(html, /paper_bg_light_l\.png/)
        assert.match(html, /진행 중인 스토리가 없습니다/)
        assert.doesNotMatch(html, /제 1장 · 오래된 편지/)
      }
      initial.chapterOne = { ...previousChapter, phase: 'complete' }
      assert.match(renderToStaticMarkup(React.createElement(Quest)), /의뢰 완료/)
      initial.chapterTwo = 'repair'
      const activeChapterTwo = renderToStaticMarkup(React.createElement(Quest))
      assert.match(activeChapterTwo, /제 2장 · 마법석을 보는 눈/)
      assert.match(activeChapterTwo, /제 1장/)
      assert.match(activeChapterTwo, /제 2장 이어하기/)
      initial.chapterTwo = 'complete'
      assert.match(renderToStaticMarkup(React.createElement(Quest)), /의뢰 완료/)
    } finally { initial.chapterOne = previousChapter; initial.chapterTwo = previousChapterTwo }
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
    assert.deepEqual(store.getState().completeTutorial(), { ok: true, reward: 50 })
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
