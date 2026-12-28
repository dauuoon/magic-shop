export type ChapterThreePhase = 'notStarted' | 'edwin' | 'craft' | 'appraisal' | 'auction' | 'complete'

const PHASES: readonly ChapterThreePhase[] = ['notStarted', 'edwin', 'craft', 'appraisal', 'auction', 'complete']

export function parseChapterThreePhase(value: unknown): ChapterThreePhase {
  if (value === undefined) return 'notStarted'
  if (typeof value === 'string' && PHASES.includes(value as ChapterThreePhase)) return value as ChapterThreePhase
  console.warn('저장된 제3장 진행 상태가 올바르지 않습니다.')
  return 'notStarted'
}
