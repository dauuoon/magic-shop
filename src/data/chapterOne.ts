export const CHAPTER_ONE_LETTER_IMAGE = 'assets/story/story1/letter-close.png?v=2'
export const CHAPTER_ONE_FIRST_REQUEST = { materialId: 'flower', amount: 1 } as const
export const isChapterOneStone = (materialIds: readonly string[]) =>
  materialIds.includes('star') && materialIds.includes('wind')

// Existing delivery saves may contain stones crafted under the former star-first rule.
export const isChapterOneDeliveryStone = (item: { craftedMaterialIds: readonly string[]; modifierMaterialId: string }) =>
  isChapterOneStone(item.craftedMaterialIds) || item.modifierMaterialId === 'star'

export type ChapterOnePhase = 'notStarted' | 'welcome' | 'request' | 'waiting' | 'intro' | 'clues' | 'craft' | 'delivery' | 'complete'

export type ChapterOneState = {
  phase: ChapterOnePhase
  serenaClue: boolean
  edwinClue: boolean
  craftedItemId: string | null
  waitUntilDay: number | null
}

export const createChapterOneState = (): ChapterOneState => ({
  phase: 'notStarted',
  serenaClue: false,
  edwinClue: false,
  craftedItemId: null,
  waitUntilDay: null,
})

const PHASES: readonly ChapterOnePhase[] = ['notStarted', 'welcome', 'request', 'waiting', 'intro', 'clues', 'craft', 'delivery', 'complete']

export function parseChapterOneState(value: unknown): ChapterOneState {
  if (value === undefined) return createChapterOneState()
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    console.warn('저장된 제1장 진행 상태가 올바르지 않습니다.')
    return createChapterOneState()
  }

  const data = value as Record<string, unknown>
  if (!PHASES.includes(data.phase as ChapterOnePhase)
    || typeof data.serenaClue !== 'boolean'
    || typeof data.edwinClue !== 'boolean'
    || (data.craftedItemId !== null && typeof data.craftedItemId !== 'string')
    || (data.waitUntilDay !== undefined && data.waitUntilDay !== null
      && (!Number.isSafeInteger(data.waitUntilDay) || (data.waitUntilDay as number) < 1))
    || (data.phase === 'waiting' && !Number.isSafeInteger(data.waitUntilDay))) {
    console.warn('저장된 제1장 진행 상태가 올바르지 않습니다.')
    return createChapterOneState()
  }

  return {
    phase: data.phase as ChapterOnePhase,
    serenaClue: data.serenaClue,
    edwinClue: data.edwinClue,
    craftedItemId: data.craftedItemId,
    waitUntilDay: typeof data.waitUntilDay === 'number' ? data.waitUntilDay : null,
  }
}
