import { useEffect, useMemo, useState } from 'react'
import TopBar from './TopBar'
import useAppStore from '../lib/store'
import { DUNGEONS } from '../data/dungeons'
import {
  SCHEDULE_ACTION_SETTINGS,
  SCHEDULE_SHOP_LOCATIONS,
  SCHEDULE_WEEKDAYS,
  getLocalDateKey,
  getScheduleActivityCost,
  validateScheduleAssignment,
} from '../data/schedule'
import type { ScheduleActivity, ScheduleAssignment, ScheduleValidationError, ScheduleWeekday } from '../data/schedule'

const MAP_IMAGES = [
  'assets/particle/map1.png',
  'assets/particle/map2.png',
  'assets/particle/map3.png',
  'assets/particle/map4.png',
  'assets/particle/map5.png',
] as const

const ERROR_TEXT: Record<ScheduleValidationError, string> = {
  invalidActivity: '활동 종류를 확인해 주세요.',
  invalidRegion: '선택한 지역을 찾을 수 없어요.',
  regionLocked: '아직 해금되지 않은 지역은 탐험 일정으로 저장할 수 없어요.',
  invalidShopLocation: '선택한 장사 장소를 확인해 주세요.',
  missingDays: '월요일부터 금요일까지 모든 일정을 등록해 주세요.',
  notConfirmed: '일정을 먼저 확정해 주세요.',
  alreadyStarted: '이미 시작한 일정이에요.',
  dailyLimit: '오늘 사용할 수 있는 행동력이 부족해요.',
  tripInProgress: '출장이 시작되어 일정은 수정할 수 없어요.',
  storage: '일정을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.',
}

function getMapImage(regionId: string): string {
  const index = DUNGEONS.findIndex(dungeon => dungeon.id === regionId)
  return MAP_IMAGES[index] ?? MAP_IMAGES[0]
}

function getAssignmentName(assignment: ScheduleAssignment): string {
  const dungeon = DUNGEONS.find(item => item.id === assignment.regionId)
  if (assignment.activity === 'trade') {
    const shop = SCHEDULE_SHOP_LOCATIONS.find(item => item.id === assignment.shopLocationId)
    return `${shop?.name ?? dungeon?.name ?? '알 수 없는 지역'} · 장사`
  }
  return `${dungeon?.name ?? '알 수 없는 지역'} · 탐험`
}

type Props = {
  onEditorOpenChange?: (isOpen: boolean) => void
}

export default function ScheduleScreen({ onEditorOpenChange }: Props) {
  const setScreen = useAppStore(state => state.setScreen)
  const level = useAppStore(state => state.level)
  const scheduleState = useAppStore(state => state.scheduleState)
  const saveScheduleAssignment = useAppStore(state => state.saveScheduleAssignment)
  const confirmScheduleTrip = useAppStore(state => state.confirmScheduleTrip)
  const startScheduleActivity = useAppStore(state => state.startScheduleActivity)
  const [selectedDay, setSelectedDay] = useState<ScheduleWeekday | null>(null)
  const [draftActivity, setDraftActivity] = useState<ScheduleActivity>('explore')
  const [draftRegionId, setDraftRegionId] = useState('')
  const [draftDirty, setDraftDirty] = useState(false)
  const [notice, setNotice] = useState('')
  const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`
  const trip = scheduleState.trip
  const missingDays = useMemo(
    () => SCHEDULE_WEEKDAYS.filter(day => !trip.assignments[day.id]),
    [trip.assignments],
  )
  const activePlanningDay = trip.currentDay ?? (trip.status === 'confirmed' ? SCHEDULE_WEEKDAYS[0].id : null)
  const actionDateKey = activePlanningDay
    ? `${getLocalDateKey()}:${activePlanningDay}`
    : getLocalDateKey()
  const todayUsed = scheduleState.actionUsage.dateKey === actionDateKey
    ? scheduleState.actionUsage.used
    : 0
  const currentAssignment = selectedDay ? trip.assignments[selectedDay] : null
  const selectedShop = SCHEDULE_SHOP_LOCATIONS.find(shop => shop.regionId === draftRegionId)
  const draftAssignment: ScheduleAssignment | null = selectedDay && draftRegionId
    ? draftActivity === 'explore'
      ? { activity: 'explore', regionId: draftRegionId }
      : selectedShop
        ? { activity: 'trade', regionId: draftRegionId, shopLocationId: selectedShop.id }
        : null
    : null
  const assignmentError = draftAssignment
    ? validateScheduleAssignment(draftAssignment, level)
    : null

  useEffect(() => {
    onEditorOpenChange?.(selectedDay !== null)
    return () => onEditorOpenChange?.(false)
  }, [onEditorOpenChange, selectedDay])

  const discardCurrentDraft = () => {
    setSelectedDay(null)
    setDraftDirty(false)
    setNotice('')
  }

  const openDay = (day: ScheduleWeekday) => {
    if (trip.status === 'inProgress' || trip.status === 'completed') {
      setNotice(ERROR_TEXT.tripInProgress)
      return
    }
    if (draftDirty && !window.confirm('저장하지 않은 변경을 버리고 다른 요일을 열까요?')) return
    const assignment = trip.assignments[day]
    setSelectedDay(day)
    setDraftActivity(assignment?.activity ?? 'explore')
    setDraftRegionId(assignment?.regionId ?? '')
    setDraftDirty(false)
    setNotice('')
  }

  const closeEditor = () => {
    if (draftDirty && !window.confirm('저장하지 않은 변경을 버릴까요?')) return
    discardCurrentDraft()
  }

  const changeActivity = (activity: ScheduleActivity) => {
    setDraftActivity(activity)
    setDraftDirty(true)
    setNotice('')
    if (activity === 'explore') {
      const currentRegion = DUNGEONS.find(dungeon => dungeon.id === draftRegionId && level >= dungeon.unlockLv)
      const firstUnlocked = DUNGEONS.find(dungeon => level >= dungeon.unlockLv)
      setDraftRegionId(currentRegion?.id ?? firstUnlocked?.id ?? '')
    }
  }

  const saveDraft = () => {
    if (!selectedDay || !draftAssignment) {
      setNotice('활동과 지역을 선택해 주세요.')
      return
    }
    if (assignmentError) {
      setNotice(ERROR_TEXT[assignmentError])
      return
    }
    const error = saveScheduleAssignment(selectedDay, draftAssignment)
    if (error) {
      setNotice(ERROR_TEXT[error])
      return
    }
    setNotice('')
    discardCurrentDraft()
  }

  const clearDay = () => {
    if (!selectedDay) return
    const error = saveScheduleAssignment(selectedDay, null)
    if (error) {
      setNotice(ERROR_TEXT[error])
      return
    }
    discardCurrentDraft()
  }

  const confirmTrip = () => {
    const error = confirmScheduleTrip()
    if (error) {
      if (error === 'missingDays') {
        const labels = missingDays.map(day => day.label).join(', ')
        setNotice(`일정이 비어 있어요: ${labels}`)
      } else {
        setNotice(ERROR_TEXT[error])
      }
      return
    }
    setNotice('월요일부터 금요일까지 일정이 확정됐어요. 활동을 시작하기 전까지는 행동력이 차감되지 않습니다.')
  }

  const startActivity = (day: ScheduleWeekday) => {
    const assignment = trip.assignments[day]
    if (!assignment) return
    if (trip.activeDay !== day) {
      const error = startScheduleActivity(day)
      if (error) {
        setNotice(ERROR_TEXT[error])
        return
      }
    }
    setNotice('')
    setScreen(assignment.activity === 'explore' ? 'expedition' : 'wagon')
  }

  const startCurrentActivity = () => {
    const day = activePlanningDay
    if (day) startActivity(day)
  }

  const handleBack = () => {
    if (draftDirty && !window.confirm('저장하지 않은 변경을 버리고 나갈까요?')) return
    setScreen('main')
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#101126] text-[#291d40]">
      <img
        src={asset('assets/schedule/schedule-background.png')}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover"
        data-screen-editor-background
        draggable={false}
      />
      <div className="absolute inset-0 bg-[#100c22]/10" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-[15] h-[76px] bg-gradient-to-b from-[#141027]/95 via-[#141027]/75 to-transparent" />
      <TopBar title="출장 일정" onBack={handleBack} backImage="assets/schedule/button-back.png" />

      <div className="absolute inset-0 z-[10] overflow-y-auto overscroll-contain px-4 pb-24 pt-[72px] [scrollbar-width:thin]">
        <main className="mx-auto w-full max-w-[500px]">
          <section className="relative isolate px-4 pb-4 pt-12 sm:px-6" aria-label="주간 일정">
            <img
              src={asset('assets/schedule/weekly-ledger.png')}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 -z-10 h-full w-full object-fill"
              draggable={false}
            />
            <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-semibold tracking-wide text-[#49365a]/75">
              <span>주간 장부</span>
              <span>{trip.status === 'draft' ? '초안' : trip.status === 'confirmed' ? '확정' : trip.status === 'completed' ? '완료' : '출장 중'}</span>
            </div>

            <div className="space-y-1">
              {SCHEDULE_WEEKDAYS.map(day => {
                const assignment = trip.assignments[day.id]
                const isLocked = trip.status === 'inProgress' || trip.status === 'completed'
                return (
                  <div key={day.id} className="relative">
                    <button
                      type="button"
                      onClick={() => openDay(day.id)}
                      disabled={isLocked}
                      aria-label={`${day.label}: ${assignment ? getAssignmentName(assignment) : '일정 추가'}`}
                      className="relative flex min-h-[52px] w-full items-center gap-1.5 overflow-hidden rounded-lg px-2 py-1.5 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#ffdc83] disabled:cursor-not-allowed disabled:opacity-70 sm:gap-2.5 sm:px-2.5"
                    >
                      <span className="relative grid h-9 w-9 shrink-0 place-items-center">
                        <img src={asset('assets/schedule/weekday-tab.png')} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-contain" draggable={false} />
                        <span className="relative text-[14px] font-black">{day.shortLabel}</span>
                      </span>
                      {assignment ? (
                        <>
                          <img
                            src={asset(getMapImage(assignment.regionId))}
                            alt=""
                            aria-hidden="true"
                            className="h-9 w-[52px] shrink-0 object-contain sm:w-[64px]"
                            draggable={false}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12px] font-extrabold sm:text-[13px]">{getAssignmentName(assignment)}</span>
                            <span className="mt-0.5 block text-[9px] text-[#604c63]/80 sm:text-[10px]">
                              예정 행동력 {getScheduleActivityCost(assignment.activity)}/{SCHEDULE_ACTION_SETTINGS.dailyLimit}
                            </span>
                          </span>
                        </>
                      ) : (
                        <span className="min-w-0 flex-1 pl-1 text-[13px] font-semibold text-[#493751]">일정 추가</span>
                      )}
                      <span aria-hidden="true" className="shrink-0 pr-1 text-[21px] leading-none text-[#24193c]/80">›</span>
                    </button>
                    {trip.completedDays.includes(day.id) && <span className="ml-2 text-[9px] font-bold text-[#49365a]/75">완료</span>}
                  </div>
                )
              })}
            </div>
          </section>

          <div className="mt-4 flex flex-col items-center gap-2">
            <p className="rounded-full border border-[#e5ca9f]/20 bg-[#17102b]/65 px-3 py-1.5 text-center text-[10px] text-[#f3dec4]/90">
              오늘 행동력 {todayUsed}/{SCHEDULE_ACTION_SETTINGS.dailyLimit} · 활동 시작 시에만 차감
            </p>
            <button
              type="button"
              onClick={trip.status === 'draft' ? confirmTrip : startCurrentActivity}
              disabled={trip.status === 'completed' || trip.status === 'inProgress' && !activePlanningDay}
              className="relative min-h-[54px] min-w-[220px] px-8 text-[16px] font-extrabold tracking-wide text-[#f4d5ac] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffdc83] disabled:cursor-not-allowed disabled:opacity-70"
            >
              <img src={asset(trip.status === 'draft' ? 'assets/schedule/button-default.png' : 'assets/schedule/button-selected.png')} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-fill" draggable={false} />
              <span className="relative">
                {trip.status === 'draft'
                  ? '일정 확정'
                  : trip.status === 'completed'
                    ? '출장 완료'
                    : trip.status === 'confirmed'
                      ? '출장 시작'
                      : trip.activeDay
                        ? `${SCHEDULE_WEEKDAYS.find(day => day.id === trip.activeDay)?.label} 일정 이어하기`
                        : activePlanningDay
                          ? `${SCHEDULE_WEEKDAYS.find(day => day.id === activePlanningDay)?.label} 일정 시작`
                          : '출장 완료'}
              </span>
            </button>
            {trip.status === 'confirmed' && <p className="max-w-[320px] text-center text-[10px] leading-relaxed text-[#f1ddc6]/85">확정된 월요일 일정으로 출발합니다. 활동을 시작할 때 행동력이 차감됩니다.</p>}
            {trip.status === 'inProgress' && trip.currentDay && !trip.activeDay && (
              <p className="max-w-[320px] text-center text-[10px] leading-relaxed text-[#f1ddc6]/85">
                {SCHEDULE_WEEKDAYS.find(day => day.id === trip.currentDay)?.label} 일정 확인 · {trip.assignments[trip.currentDay] ? getAssignmentName(trip.assignments[trip.currentDay]!) : '등록된 일정 없음'}
              </p>
            )}
            {notice && !selectedDay && <p role="status" className="max-w-[340px] rounded-md bg-[#492a42]/90 px-3 py-2 text-center text-[10px] leading-relaxed text-[#ffe4d0]">{notice}</p>}
            {trip.status === 'draft' && missingDays.length > 0 && <p className="text-[9px] text-[#f1ddc6]/65">확정하려면 5일 모두 일정을 등록해야 해요.</p>}
          </div>

        </main>
      </div>

      {selectedDay && (
        <div className="absolute inset-0 z-[50] flex items-end justify-center p-3 pb-5" role="presentation">
          <button
            type="button"
            aria-label="일정 편집 닫기"
            onClick={closeEditor}
            className="absolute inset-0 bg-[#110d20]/65 backdrop-blur-[2px]"
          />
          <section
            className="relative isolate flex w-full max-w-[500px] flex-col overflow-hidden px-5 pb-6 pt-4 text-[#291d40] shadow-[0_-12px_40px_rgba(12,7,24,0.45)]"
            style={{ height: 'min(78%, 680px)', maxHeight: 'calc(100% - 24px)' }}
            aria-label={`${SCHEDULE_WEEKDAYS.find(day => day.id === selectedDay)?.label} 일정 편집`}
            aria-modal="true"
            role="dialog"
            onClick={event => event.stopPropagation()}
          >
            <img
              src={asset('assets/schedule/edit-parchment.png')}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 -z-10 h-full w-full object-fill"
              draggable={false}
            />
            <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
              <h2 className="text-[15px] font-extrabold text-[#342348]">{SCHEDULE_WEEKDAYS.find(day => day.id === selectedDay)?.label} 일정</h2>
              <button type="button" onClick={closeEditor} className="min-h-9 rounded-md px-3 text-[11px] font-bold text-[#59465b] underline decoration-[#8e6e71]/50 underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#684b83]">닫기</button>
            </div>

            <div className="mb-2 grid shrink-0 grid-cols-2 gap-2">
              {([
                ['explore', '탐험', '▲'],
                ['trade', '장사', '⌂'],
              ] as const).map(([activity, label, icon]) => (
                <button
                  key={activity}
                  type="button"
                  onClick={() => changeActivity(activity)}
                  aria-pressed={draftActivity === activity}
                  className={`relative min-h-[46px] rounded-lg border border-[#4c3458]/25 bg-[#f7e6cf]/60 px-3 text-[13px] font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#684b83] ${draftActivity === activity ? 'text-[#f6d5a5]' : 'text-[#46364f]'}`}
                >
                  {draftActivity === activity && <img src={asset('assets/schedule/button-selected.png')} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-fill" draggable={false} />}
                  <span className="relative inline-flex items-center gap-2"><span aria-hidden="true">{icon}</span>{label}</span>
                </button>
              ))}
            </div>

            <p className="mb-1.5 shrink-0 text-[10px] font-semibold text-[#59485c]/80">
              {draftActivity === 'explore' ? '탐험할 지역을 선택하세요.' : '장사할 장소를 선택하세요.'}
            </p>

            <div className="min-h-0 max-h-[260px] flex-1 space-y-1.5 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]" aria-label="장소 목록">
              {DUNGEONS.map((dungeon, index) => {
                const unlocked = draftActivity === 'trade' || level >= dungeon.unlockLv
                const selected = draftRegionId === dungeon.id
                const shop = SCHEDULE_SHOP_LOCATIONS.find(item => item.regionId === dungeon.id)
                const reason = level < dungeon.unlockLv ? `레벨 ${dungeon.unlockLv}에 해금` : ''
                return (
                  <button
                    key={dungeon.id}
                    type="button"
                    onClick={() => {
                      if (!unlocked) return
                      setDraftRegionId(dungeon.id)
                      setDraftDirty(true)
                      setNotice('')
                    }}
                    disabled={!unlocked}
                    aria-pressed={selected}
                    className={`flex min-h-[62px] w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#684b83] disabled:cursor-not-allowed disabled:grayscale ${selected ? 'border-[#644183]/80 bg-[#d6b8eb]/55 shadow-[0_0_10px_rgba(100,65,131,0.2)]' : 'border-[#80677a]/20 bg-[#fff4df]/45 hover:bg-[#fff8ec]/80'} ${unlocked ? '' : 'opacity-55'}`}
                  >
                    <img src={asset(MAP_IMAGES[index] ?? MAP_IMAGES[0])} alt="" aria-hidden="true" className="h-11 w-[68px] shrink-0 object-contain sm:w-[78px]" draggable={false} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-extrabold">{draftActivity === 'trade' ? shop?.name : dungeon.name}</span>
                      <span className="mt-0.5 block text-[9px] text-[#503d57]">
                        {unlocked ? draftActivity === 'trade' ? `${dungeon.name} · 장사 전용 장소` : `탐험 가능 · 권장 Lv.${dungeon.recommendedLv}` : reason}
                      </span>
                    </span>
                    {selected && <span aria-label="선택됨" className="pr-1 text-[15px] font-black text-[#604087]">✓</span>}
                  </button>
                )
              })}
            </div>

            <div className="mt-2 shrink-0 border-t border-[#59485c]/20 pt-2">
              {notice && <p role="status" className="mb-2 rounded-md bg-[#492a42]/90 px-3 py-2 text-[10px] leading-relaxed text-[#ffe4d0]">{notice}</p>}
              <div className="flex items-center justify-between gap-2">
                {currentAssignment ? (
                  <button type="button" onClick={clearDay} className="min-h-10 rounded-lg border border-[#784f55]/50 bg-[#f5dfd1]/75 px-3 text-[10px] font-bold text-[#754a51] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#684b83]">일정 비우기</button>
                ) : <span className="text-[9px] text-[#725d68]/75">일정 저장은 무료예요.</span>}
                <button
                  type="button"
                  onClick={saveDraft}
                  disabled={!draftDirty || !draftAssignment || Boolean(assignmentError)}
                  className="relative min-h-[44px] min-w-[108px] px-5 text-[13px] font-extrabold text-[#f3d5ab] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffdc83] disabled:cursor-not-allowed disabled:grayscale disabled:opacity-55"
                >
                  <img src={asset(draftDirty ? 'assets/schedule/button-selected.png' : 'assets/schedule/button-default.png')} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-fill" draggable={false} />
                  <span className="relative">저장</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
