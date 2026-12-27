import type { ChapterOnePhase } from './chapterOne'

export type ChapterTwoPhase = 'notStarted' | 'serena' | 'edwin' | 'repair' | 'aftermath' | 'complete'

const PHASES: readonly ChapterTwoPhase[] = ['notStarted', 'serena', 'edwin', 'repair', 'aftermath', 'complete']

export function parseChapterTwoPhase(value: unknown): ChapterTwoPhase {
  if (value === undefined) return 'notStarted'
  if (typeof value === 'string' && PHASES.includes(value as ChapterTwoPhase)) return value as ChapterTwoPhase
  console.warn('저장된 제2장 진행 상태가 올바르지 않습니다.')
  return 'notStarted'
}

export function getStoryUnlocks(chapterOne: ChapterOnePhase, chapterTwo: ChapterTwoPhase, progressionEnabled: boolean) {
  if (!progressionEnabled) return { mail: true, sale: true, exchange: true, book: true, auction: true }
  return {
    mail: !['notStarted', 'welcome', 'request'].includes(chapterOne),
    sale: ['clues', 'craft', 'delivery', 'complete'].includes(chapterOne),
    exchange: ['craft', 'delivery', 'complete'].includes(chapterOne),
    book: ['repair', 'aftermath', 'complete'].includes(chapterTwo),
    auction: chapterTwo === 'complete',
  }
}
