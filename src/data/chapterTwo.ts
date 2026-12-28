import type { ChapterOnePhase } from './chapterOne'
import type { ChapterThreePhase } from './chapterThree'

export type ChapterTwoPhase = 'notStarted' | 'serena' | 'craft' | 'appraisal' | 'exchangeBriefing' | 'exchange' | 'complete'

const PHASES: readonly ChapterTwoPhase[] = ['notStarted', 'serena', 'craft', 'appraisal', 'exchangeBriefing', 'exchange', 'complete']

export function parseChapterTwoPhase(value: unknown): ChapterTwoPhase {
  if (value === undefined) return 'notStarted'
  if (typeof value === 'string' && PHASES.includes(value as ChapterTwoPhase)) return value as ChapterTwoPhase
  if (value === 'exchangeIntro') return 'serena'
  if (value === 'edwin') return 'craft'
  if (value === 'repair') return 'exchange'
  if (value === 'aftermath') return 'complete'
  console.warn('저장된 제2장 진행 상태가 올바르지 않습니다.')
  return 'notStarted'
}

export function getStoryUnlocks(
  chapterOne: ChapterOnePhase,
  chapterTwo: ChapterTwoPhase,
  progressionEnabled: boolean,
  _day: number,
  chapterThree: ChapterThreePhase = 'notStarted',
) {
  if (!progressionEnabled) return { mail: true, sale: true, exchange: true, book: true, auction: true }
  return {
    mail: !['notStarted', 'welcome', 'request'].includes(chapterOne),
    sale: ['clues', 'craft', 'delivery', 'complete'].includes(chapterOne),
    exchange: chapterOne === 'complete' && ['exchange', 'complete'].includes(chapterTwo),
    book: chapterTwo === 'complete' || chapterThree !== 'notStarted',
    auction: chapterThree === 'complete',
  }
}
