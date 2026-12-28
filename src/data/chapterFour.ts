export type ChapterFourPhase = 'notStarted' | 'mira' | 'codex' | 'complete'

const PHASES: readonly ChapterFourPhase[] = ['notStarted', 'mira', 'codex', 'complete']

export function parseChapterFourPhase(value: unknown): ChapterFourPhase {
  if (value === undefined) return 'notStarted'
  if (typeof value === 'string' && PHASES.includes(value as ChapterFourPhase)) return value as ChapterFourPhase
  console.warn('저장된 제4장 진행 상태가 올바르지 않습니다.')
  return 'notStarted'
}
