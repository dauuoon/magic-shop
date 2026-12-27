export type TutorialTargetType = 'none' | 'explore' | 'workshop' | 'codex' | 'materials' | 'exchange' | 'craft-slots' | 'ingredient-grid' | 'ingredient-row1'
export type ScreenType = 'craft' | 'main'

export type TutorialStep = {
  target: TutorialTargetType
  text: string
  screen: ScreenType
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    target: 'none',
    text: '새로운 마법 아이템 제작자군요.',
    screen: 'craft',
  },
  {
    target: 'ingredient-grid',
    text: '재료 3종을 골라\n새로운 마법 아이템을 만들어 보세요.',
    screen: 'craft',
  },
  {
    target: 'craft-slots',
    text: '선택한 재료를 확인한 뒤\n아이템 제작을 눌러 완성하세요.',
    screen: 'craft',
  },
  {
    target: 'explore',
    text: '필요한 재료는\n탐험을 통해 모을 수 있습니다.',
    screen: 'main',
  },
  {
    target: 'exchange',
    text: '교환소는 이야기를 진행하면 열려요.\n그곳에서 재료를 교환할 수 있어요.',
    screen: 'main',
  },
  {
    target: 'codex',
    text: '이야기를 진행하면 인물 도감이 열려요.\n만난 사람들을 살펴볼 수 있어요.',
    screen: 'main',
  },
  {
    target: 'none',
    text: '정령들은 당신을 기다리고 있습니다.',
    screen: 'main',
  },
]
