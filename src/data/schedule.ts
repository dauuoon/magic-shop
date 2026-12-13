import { DUNGEONS } from './dungeons'

export const SCHEDULE_WEEKDAYS = [
  { id: 'monday', label: '월요일', shortLabel: '월' },
  { id: 'tuesday', label: '화요일', shortLabel: '화' },
  { id: 'wednesday', label: '수요일', shortLabel: '수' },
  { id: 'thursday', label: '목요일', shortLabel: '목' },
  { id: 'friday', label: '금요일', shortLabel: '금' },
] as const

export type ScheduleWeekday = typeof SCHEDULE_WEEKDAYS[number]['id']
export type ScheduleActivity = 'explore' | 'trade'
export type ScheduleStatus = 'draft' | 'confirmed' | 'inProgress' | 'completed'
export type ScheduleMarketPhase = 'idle' | 'stocking' | 'selling' | 'settlement'

export const SCHEDULE_ACTION_SETTINGS = {
  dailyLimit: 3,
  exploreCost: 2,
  tradeCost: 2,
} as const

export const SCHEDULE_SHOP_LOCATIONS = DUNGEONS.map((dungeon, index) => ({
  id: `shop_${dungeon.id}`,
  regionId: dungeon.id,
  name: [
    '별빛 숲 교역소',
    '바람 협곡 장터',
    '얼어붙은 설원 상회',
    '화염 산맥 시장',
    '어둠 습지 수상 장터',
  ][index] ?? `${dungeon.name} 장터`,
}))

export type ScheduleAssignment = {
  activity: ScheduleActivity
  regionId: string
  shopLocationId?: string
}

export type ScheduleTrip = {
  id: string
  status: ScheduleStatus
  assignments: Record<ScheduleWeekday, ScheduleAssignment | null>
  startedDays: ScheduleWeekday[]
  completedDays: ScheduleWeekday[]
  currentDay: ScheduleWeekday | null
  confirmedAt: number | null
  activeDay: ScheduleWeekday | null
}

export type ScheduleMarketState = {
  tripId: string | null
  day: ScheduleWeekday | null
  phase: ScheduleMarketPhase
  displayedProductId: string | null
  salesCount: number
  revenue: number
  returnedCount: number
}

export type ScheduleActionUsage = {
  dateKey: string
  used: number
}

export type ScheduleState = {
  trip: ScheduleTrip
  actionUsage: ScheduleActionUsage
}

export type ScheduleValidationError =
  | 'invalidActivity'
  | 'invalidRegion'
  | 'regionLocked'
  | 'invalidShopLocation'
  | 'missingDays'
  | 'notConfirmed'
  | 'alreadyStarted'
  | 'dailyLimit'
  | 'tripInProgress'
  | 'storage'

export function createEmptyScheduleTrip(): ScheduleTrip {
  return {
    id: createScheduleId(),
    status: 'draft',
    assignments: {
      monday: null,
      tuesday: null,
      wednesday: null,
      thursday: null,
      friday: null,
    },
    startedDays: [],
    completedDays: [],
    currentDay: null,
    confirmedAt: null,
    activeDay: null,
  }
}

export function createEmptyScheduleMarketState(): ScheduleMarketState {
  return {
    tripId: null,
    day: null,
    phase: 'idle',
    displayedProductId: null,
    salesCount: 0,
    revenue: 0,
    returnedCount: 0,
  }
}

export function createEmptyScheduleState(): ScheduleState {
  return {
    trip: createEmptyScheduleTrip(),
    actionUsage: { dateKey: getLocalDateKey(), used: 0 },
  }
}

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getScheduleActivityCost(activity: ScheduleActivity): number {
  return activity === 'explore'
    ? SCHEDULE_ACTION_SETTINGS.exploreCost
    : SCHEDULE_ACTION_SETTINGS.tradeCost
}

export function validateScheduleAssignment(
  assignment: ScheduleAssignment,
  level: number,
): ScheduleValidationError | null {
  if (assignment.activity !== 'explore' && assignment.activity !== 'trade') return 'invalidActivity'
  const dungeon = DUNGEONS.find(item => item.id === assignment.regionId)
  if (!dungeon) return 'invalidRegion'
  if (assignment.activity === 'explore') {
    if (level < dungeon.unlockLv) return 'regionLocked'
    if (assignment.shopLocationId !== undefined) return 'invalidShopLocation'
    return null
  }
  const shop = SCHEDULE_SHOP_LOCATIONS.find(item => item.id === assignment.shopLocationId)
  if (!shop || shop.regionId !== assignment.regionId) return 'invalidShopLocation'
  return null
}

export function createScheduleId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `trip-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function isScheduleWeekday(value: unknown): value is ScheduleWeekday {
  return SCHEDULE_WEEKDAYS.some(day => day.id === value)
}

export function sanitizeScheduleState(value: unknown): ScheduleState {
  const fallback = createEmptyScheduleState()
  if (!value || typeof value !== 'object') return fallback
  const source = value as Partial<ScheduleState>
  const sourceTrip = source.trip
  if (!sourceTrip || typeof sourceTrip !== 'object') return fallback

  const assignments = { ...fallback.trip.assignments }
  if (sourceTrip.assignments && typeof sourceTrip.assignments === 'object') {
    for (const { id } of SCHEDULE_WEEKDAYS) {
      const item = (sourceTrip.assignments as Partial<Record<ScheduleWeekday, ScheduleAssignment | null>>)[id]
      if (item && typeof item === 'object' && typeof item.regionId === 'string') {
        assignments[id] = {
          activity: item.activity === 'trade' ? 'trade' : 'explore',
          regionId: item.regionId,
          ...(typeof item.shopLocationId === 'string' ? { shopLocationId: item.shopLocationId } : {}),
        }
      }
    }
  }

  const startedDays = Array.isArray(sourceTrip.startedDays)
    ? sourceTrip.startedDays.filter(isScheduleWeekday)
    : []
  const completedDays = Array.isArray(sourceTrip.completedDays)
    ? sourceTrip.completedDays.filter(isScheduleWeekday)
    : []
  const status: ScheduleStatus = sourceTrip.status === 'completed'
    ? 'completed'
    : sourceTrip.status === 'inProgress' || sourceTrip.status === 'confirmed'
    ? sourceTrip.status
    : 'draft'
  const trip: ScheduleTrip = {
    id: typeof sourceTrip.id === 'string' && sourceTrip.id ? sourceTrip.id : fallback.trip.id,
    status: startedDays.length > 0 && status === 'draft' ? 'inProgress' : status,
    assignments,
    startedDays: [...new Set(startedDays)],
    completedDays: [...new Set(completedDays)],
    currentDay: isScheduleWeekday(sourceTrip.currentDay)
      ? sourceTrip.currentDay
      : isScheduleWeekday(sourceTrip.activeDay)
        ? sourceTrip.activeDay
        : status === 'inProgress'
          ? SCHEDULE_WEEKDAYS.find(day => !startedDays.includes(day.id))?.id ?? null
          : null,
    confirmedAt: typeof sourceTrip.confirmedAt === 'number' ? sourceTrip.confirmedAt : null,
    activeDay: isScheduleWeekday(sourceTrip.activeDay) ? sourceTrip.activeDay : null,
  }

  const usage = source.actionUsage
  const dateKey = usage && typeof usage.dateKey === 'string' ? usage.dateKey : getLocalDateKey()
  const used = usage && typeof usage.used === 'number' && Number.isFinite(usage.used)
    ? Math.max(0, Math.min(SCHEDULE_ACTION_SETTINGS.dailyLimit, Math.floor(usage.used)))
    : 0
  const today = getLocalDateKey()

  return {
    trip,
    actionUsage: dateKey === today || dateKey.startsWith(`${today}:`)
      ? { dateKey, used }
      : { dateKey: today, used: 0 },
  }
}

export function sanitizeScheduleMarketState(value: unknown): ScheduleMarketState {
  const fallback = createEmptyScheduleMarketState()
  if (!value || typeof value !== 'object') return fallback
  const source = value as Partial<ScheduleMarketState>
  const phase: ScheduleMarketPhase = source.phase === 'selling'
    ? 'stocking'
    : source.phase === 'stocking' || source.phase === 'settlement'
      ? source.phase
      : 'idle'
  return {
    tripId: typeof source.tripId === 'string' ? source.tripId : null,
    day: isScheduleWeekday(source.day) ? source.day : null,
    phase,
    displayedProductId: null,
    salesCount: typeof source.salesCount === 'number' ? Math.max(0, Math.floor(source.salesCount)) : 0,
    revenue: typeof source.revenue === 'number' ? Math.max(0, Math.floor(source.revenue)) : 0,
    returnedCount: typeof source.returnedCount === 'number' ? Math.max(0, Math.floor(source.returnedCount)) : 0,
  }
}
