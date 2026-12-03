import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import {
  BellRing,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  HelpCircle,
  ListTodo,
  MapPin,
  Pencil,
  Plus,
  QrCode,
  Repeat,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { PageHeader, SectionCard, Stat } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import { getAuthHeader } from '@/lib/firebase'
import type { EventRsvpStatus, WorkforceEvent, WorkforceEventCategory } from '@/types/crewos'
import { cn } from '@/lib/utils'

const CATEGORIES: { value: WorkforceEventCategory; label: string; tone: 'orange' | 'green' | 'amber' | 'red' | 'muted' }[] = [
  { value: 'all_hands', label: 'All Hands', tone: 'orange' },
  { value: 'training', label: 'Training', tone: 'green' },
  { value: 'maintenance', label: 'Maintenance', tone: 'amber' },
  { value: 'safety_drill', label: 'Safety Drill', tone: 'red' },
  { value: 'compliance', label: 'Compliance', tone: 'amber' },
  { value: 'holiday', label: 'Org Holiday', tone: 'muted' },
  { value: 'social', label: 'Crew Social', tone: 'green' },
]

const CANDIDATE_SLOTS = [
  { start: '08:00', end: '09:00' },
  { start: '10:00', end: '11:00' },
  { start: '12:00', end: '13:00' },
  { start: '14:00', end: '15:00' },
  { start: '16:00', end: '17:00' },
  { start: '18:00', end: '19:00' },
] as const

const WEEK_HOURS = Array.from({ length: 14 }, (_, i) => i + 7) // 07:00 - 20:00

function categoryMeta(cat: WorkforceEventCategory) {
  return CATEGORIES.find((c) => c.value === cat) ?? CATEGORIES[0]
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

function expandEventOccurrences(ev: WorkforceEvent, rangeStartIso: string, rangeEndIso: string): string[] {
  if (ev.recurrence === 'none') {
    return ev.date >= rangeStartIso && ev.date <= rangeEndIso ? [ev.date] : []
  }
  const results: string[] = []
  const start = parseIsoDate(ev.date)
  const rangeStart = parseIsoDate(rangeStartIso)
  const rangeEnd = parseIsoDate(rangeEndIso)
  const cur = new Date(start)
  let guard = 0
  while (cur <= rangeEnd && guard < 120) {
    guard += 1
    if (cur >= rangeStart) {
      results.push(toIsoDate(cur))
    }
    if (ev.recurrence === 'weekly') {
      cur.setDate(cur.getDate() + 7)
    } else if (ev.recurrence === 'monthly') {
      cur.setMonth(cur.getMonth() + 1)
    } else {
      break
    }
  }
  return results
}

function buildIcsContent(evList: WorkforceEvent[], orgName: string): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CrewOS//Workforce Event Calendar//EN',
    `X-WR-CALNAME:${orgName} Events`,
  ]
  for (const ev of evList) {
    if (ev.status === 'cancelled') continue
    const dateCompact = ev.date.replace(/-/g, '')
    const endCompact = (ev.endDate || ev.date).replace(/-/g, '')
    const startCompact = `${dateCompact}T${(ev.startTime || '09:00').replace(':', '')}00`
    const stopCompact = `${endCompact}T${(ev.endTime || '10:00').replace(':', '')}00`
    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${ev.id}@crewos.app`)
    if (ev.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${dateCompact}`)
      lines.push(`DTEND;VALUE=DATE:${endCompact}`)
    } else {
      lines.push(`DTSTART:${startCompact}`)
      lines.push(`DTEND:${stopCompact}`)
    }
    if (ev.recurrence === 'weekly') lines.push('RRULE:FREQ=WEEKLY')
    if (ev.recurrence === 'monthly') lines.push('RRULE:FREQ=MONTHLY')
    lines.push(`SUMMARY:${ev.title.replace(/\n/g, ' ')}`)
    lines.push(`LOCATION:${(ev.location || 'Org-wide').replace(/\n/g, ' ')}`)
    lines.push(`DESCRIPTION:${ev.description.replace(/\n/g, '\\n')}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

function downloadIcs(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export default function EventCalendar() {
  const {
    org,
    actingMember,
    isAdmin,
    hasPerk,
    workspaces,
    departments,
    members,
    shifts,
    leaveRequests,
    events,
    createWorkforceEvent,
    updateWorkforceEvent,
    rsvpWorkforceEvent,
    checkInWorkforceEvent,
    sendEventReminder,
    deleteWorkforceEvent,
    createTask,
  } = useCrewOS()

  const canManage = isAdmin || hasPerk('manage_events') || hasPerk('manage_shifts')
  const todayIso = toIsoDate(new Date())

  const [cursor, setCursor] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), now.getDate())
  })
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'agenda'>('month')
  const [workspaceFilter, setWorkspaceFilter] = useState<string>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null)
  const [showStudio, setShowStudio] = useState(false)
  const [editingEventId, setEditingEventId] = useState<string | null>(null)
  const [showCheckInQr, setShowCheckInQr] = useState(false)
  const [checkInQrUrl, setCheckInQrUrl] = useState<string | null>(null)

  // Studio form state
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<WorkforceEventCategory>('all_hands')
  const [scope, setScope] = useState<'org' | 'workspaces'>('org')
  const [selectedWsIds, setSelectedWsIds] = useState<string[]>([])
  const [departmentTag, setDepartmentTag] = useState('')
  const [date, setDate] = useState(todayIso)
  const [endDate, setEndDate] = useState('')
  const [allDay, setAllDay] = useState(false)
  const [startTime, setStartTime] = useState('10:00')
  const [endTime, setEndTime] = useState('11:00')
  const [location, setLocation] = useState('')
  const [meetingUrl, setMeetingUrl] = useState('')
  const [mandatory, setMandatory] = useState(false)
  const [capacity, setCapacity] = useState('')
  const [recurrence, setRecurrence] = useState<WorkforceEvent['recurrence']>('none')
  const [notifyCrew, setNotifyCrew] = useState(true)
  const [saving, setSaving] = useState(false)
  const [polishingAi, setPolishingAi] = useState(false)

  const workspaceMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces])
  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])

  const visibleEvents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return [...events]
      .filter((ev) => {
        if (!canManage && ev.scope === 'workspaces' && actingMember) {
          const allowed =
            ev.workspaceIds.length === 0 ||
            ev.workspaceIds.some((wid) => actingMember.workspaceIds.includes(wid))
          if (!allowed) return false
        }
        if (workspaceFilter === 'org' && ev.scope !== 'org') return false
        if (
          workspaceFilter !== 'all' &&
          workspaceFilter !== 'org' &&
          ev.scope === 'workspaces' &&
          !ev.workspaceIds.includes(workspaceFilter)
        ) {
          return false
        }
        if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false
        if (
          q &&
          !ev.title.toLowerCase().includes(q) &&
          !ev.description.toLowerCase().includes(q) &&
          !ev.location.toLowerCase().includes(q)
        ) {
          return false
        }
        return true
      })
      .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
  }, [events, canManage, actingMember, workspaceFilter, categoryFilter, search])

  const selectedEvent = useMemo(
    () => visibleEvents.find((e) => e.id === selectedEventId) ?? visibleEvents[0] ?? null,
    [visibleEvents, selectedEventId],
  )

  useEffect(() => {
    if (!showCheckInQr || !selectedEvent) {
      setCheckInQrUrl(null)
      return
    }
    let cancelled = false
    const checkInUrl = `${window.location.origin}/app/calendar?event=${encodeURIComponent(selectedEvent.id)}`
    QRCode.toDataURL(checkInUrl, { width: 150, margin: 1 })
      .then((url) => {
        if (!cancelled) setCheckInQrUrl(url)
      })
      .catch(() => {
        if (!cancelled) setCheckInQrUrl(null)
      })
    return () => {
      cancelled = true
    }
  }, [showCheckInQr, selectedEvent])

  const monthLabel = cursor.toLocaleDateString([], { month: 'long', year: 'numeric' })

  const monthDays = useMemo(() => {
    const year = cursor.getFullYear()
    const month = cursor.getMonth()
    const firstDay = new Date(year, month, 1)
    const startOffset = firstDay.getDay()
    const gridStart = new Date(year, month, 1 - startOffset)
    return Array.from({ length: 42 }, (_, idx) => {
      const d = new Date(gridStart)
      d.setDate(gridStart.getDate() + idx)
      return {
        dateIso: toIsoDate(d),
        dayNum: d.getDate(),
        inMonth: d.getMonth() === month,
      }
    })
  }, [cursor])

  const weekDays = useMemo(() => {
    const start = new Date(cursor)
    start.setDate(cursor.getDate() - cursor.getDay())
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(start)
      d.setDate(start.getDate() + idx)
      return {
        dateIso: toIsoDate(d),
        label: d.toLocaleDateString([], { weekday: 'short', day: 'numeric' }),
      }
    })
  }, [cursor])

  const gridStartIso = viewMode === 'week' ? weekDays[0].dateIso : monthDays[0].dateIso
  const gridEndIso = viewMode === 'week' ? weekDays[6].dateIso : monthDays[41].dateIso

  const eventsByDate = useMemo(() => {
    const map = new Map<string, WorkforceEvent[]>()
    for (const ev of visibleEvents) {
      const dates = expandEventOccurrences(ev, gridStartIso, gridEndIso)
      for (const occDate of dates) {
        const list = map.get(occDate) ?? []
        list.push(ev)
        map.set(occDate, list)
      }
    }
    return map
  }, [visibleEvents, gridStartIso, gridEndIso])

  const holidaysByDate = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const h of org?.holidays ?? []) {
      const list = map.get(h.date) ?? []
      list.push(h.name)
      map.set(h.date, list)
    }
    return map
  }, [org])

  const approvedLeaveByDate = useMemo(() => {
    const map = new Map<string, number>()
    for (const l of leaveRequests) {
      if (l.status !== 'approved') continue
      for (const cell of monthDays) {
        if (cell.dateIso >= l.startDate && cell.dateIso <= l.endDate) {
          map.set(cell.dateIso, (map.get(cell.dateIso) ?? 0) + 1)
        }
      }
    }
    return map
  }, [leaveRequests, monthDays])

  // Beyond-Giants #1: Optimal Crew Slot Finder (computes real shift + leave conflicts across scope)
  const slotRecommendations = useMemo(() => {
    const scopedMembers = members.filter(
      (m) =>
        m.status === 'active' &&
        (scope === 'org' || selectedWsIds.length === 0 || m.workspaceIds.some((wid) => selectedWsIds.includes(wid))),
    )
    const total = Math.max(1, scopedMembers.length)
    const onLeaveIds = new Set(
      leaveRequests
        .filter((l) => l.status === 'approved' && l.startDate <= date && l.endDate >= date)
        .map((l) => l.employeeId),
    )

    return CANDIDATE_SLOTS.map((slot) => {
      const shiftConflictIds = new Set(
        shifts
          .filter(
            (s) =>
              s.date === date &&
              s.status !== 'cancelled' &&
              s.startTime < slot.end &&
              slot.start < s.endTime &&
              scopedMembers.some((m) => m.id === s.assignedMemberId),
          )
          .map((s) => s.assignedMemberId),
      )
      const conflictSet = new Set([...Array.from(shiftConflictIds), ...Array.from(onLeaveIds).filter((id) => scopedMembers.some((m) => m.id === id))])
      const availableCount = Math.max(0, total - conflictSet.size)
      const availablePct = Math.round((availableCount / total) * 100)
      return {
        ...slot,
        shiftConflicts: shiftConflictIds.size,
        leaveConflicts: scopedMembers.filter((m) => onLeaveIds.has(m.id)).length,
        availablePct,
      }
    })
  }, [members, scope, selectedWsIds, leaveRequests, shifts, date])

  const bestSlot = useMemo(() => {
    return [...slotRecommendations].sort((a, b) => b.availablePct - a.availablePct)[0]
  }, [slotRecommendations])

  // Beyond-Giants #2: Live Shift & Leave Conflict Telemetry for Selected Event
  const selectedEventConflicts = useMemo(() => {
    if (!selectedEvent) return { scopedTotal: 0, onShift: 0, onLeave: 0, available: 0 }
    const scoped = members.filter(
      (m) =>
        m.status === 'active' &&
        (selectedEvent.scope === 'org' ||
          selectedEvent.workspaceIds.length === 0 ||
          m.workspaceIds.some((wid) => selectedEvent.workspaceIds.includes(wid))),
    )
    const onLeave = scoped.filter((m) =>
      leaveRequests.some(
        (l) =>
          l.employeeId === m.id &&
          l.status === 'approved' &&
          l.startDate <= selectedEvent.date &&
          l.endDate >= selectedEvent.date,
      ),
    ).length
    const onShift = scoped.filter((m) =>
      shifts.some(
        (s) =>
          s.assignedMemberId === m.id &&
          s.date === selectedEvent.date &&
          s.status !== 'cancelled' &&
          (selectedEvent.allDay || (s.startTime < selectedEvent.endTime && selectedEvent.startTime < s.endTime)),
      ),
    ).length
    return {
      scopedTotal: scoped.length,
      onShift,
      onLeave,
      available: Math.max(0, scoped.length - onLeave - onShift),
    }
  }, [selectedEvent, members, leaveRequests, shifts])

  const openCreateStudio = () => {
    setEditingEventId(null)
    setTitle('')
    setDescription('')
    setCategory('all_hands')
    setScope('org')
    setSelectedWsIds([])
    setDepartmentTag('')
    setDate(todayIso)
    setEndDate('')
    setAllDay(false)
    setStartTime(bestSlot?.start ?? '10:00')
    setEndTime(bestSlot?.end ?? '11:00')
    setLocation('')
    setMeetingUrl('')
    setMandatory(false)
    setCapacity('')
    setRecurrence('none')
    setNotifyCrew(true)
    setShowStudio(true)
  }

  const openEditStudio = (ev: WorkforceEvent) => {
    setEditingEventId(ev.id)
    setTitle(ev.title)
    setDescription(ev.description)
    setCategory(ev.category)
    setScope(ev.scope)
    setSelectedWsIds(ev.workspaceIds ?? [])
    setDepartmentTag(ev.departmentTag ?? '')
    setDate(ev.date)
    setEndDate(ev.endDate ?? '')
    setAllDay(ev.allDay)
    setStartTime(ev.startTime)
    setEndTime(ev.endTime)
    setLocation(ev.location)
    setMeetingUrl(ev.meetingUrl ?? '')
    setMandatory(ev.mandatory)
    setCapacity(ev.capacity ? String(ev.capacity) : '')
    setRecurrence(ev.recurrence)
    setShowStudio(true)
  }

  const handleSaveStudio = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setSaving(true)
    if (editingEventId) {
      await updateWorkforceEvent(editingEventId, {
        title: title.trim(),
        description: description.trim(),
        category,
        scope,
        workspaceIds: scope === 'org' ? [] : selectedWsIds,
        departmentTag: departmentTag || undefined,
        date,
        endDate: endDate || undefined,
        startTime,
        endTime,
        allDay,
        location: location.trim() || (scope === 'org' ? 'All Workspaces' : 'On-site'),
        meetingUrl: meetingUrl.trim() || undefined,
        mandatory,
        capacity: capacity ? Number(capacity) : undefined,
        recurrence,
      })
      setSaving(false)
      setShowStudio(false)
      setEditingEventId(null)
      return
    }
    const res = await createWorkforceEvent({
      title,
      description,
      category,
      scope,
      workspaceIds: selectedWsIds,
      departmentTag: departmentTag || undefined,
      date,
      endDate: endDate || undefined,
      startTime,
      endTime,
      allDay,
      location: location || (scope === 'org' ? 'All Workspaces' : 'On-site'),
      meetingUrl: meetingUrl || undefined,
      mandatory,
      capacity: capacity ? Number(capacity) : undefined,
      recurrence,
      notifyCrew,
    })
    setSaving(false)
    if (res.ok) {
      setShowStudio(false)
    }
  }

  const handlePolishAgenda = async () => {
    if (!description.trim() && !title.trim()) return
    setPolishingAi(true)
    try {
      const headers = await getAuthHeader()
      const res = await fetch('/api/ai/comms-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          action: 'rewrite',
          text: `${title ? `Event: ${title}. ` : ''}${description || 'Create a concise, friendly workforce event agenda with clear arrival & prep notes.'}`,
        }),
      })
      const json = await res.json()
      if (json.outputText) {
        setDescription(json.outputText)
      }
    } finally {
      setPolishingAi(false)
    }
  }

  const upcomingCount = visibleEvents.filter((e) => e.date >= todayIso && e.status === 'scheduled').length
  const mandatoryCount = visibleEvents.filter((e) => e.date >= todayIso && e.mandatory && e.status === 'scheduled').length
  const myGoingCount = actingMember
    ? visibleEvents.filter((e) => e.rsvps?.[actingMember.id] === 'going' && e.status === 'scheduled').length
    : 0

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`Organization & Workspace Calendar · ${org?.timezone || 'UTC'}`}
        title="Workforce Events"
        meta={`${upcomingCount} upcoming · Shift-aware scheduling, live check-ins & .ICS`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadIcs(`crewos-events-${todayIso}.ics`, buildIcsContent(visibleEvents, org?.name ?? 'CrewOS'))}
              className="inline-flex min-h-[40px] items-center gap-1.5 border border-rule bg-white px-3 font-mono text-[10px] uppercase tracking-[0.08em] text-ink hover:border-ink"
            >
              <Download className="size-3.5" /> Export .ICS
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => (showStudio ? setShowStudio(false) : openCreateStudio())}
                className="inline-flex min-h-[40px] items-center gap-1.5 bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange"
              >
                {showStudio ? <X className="size-3.5" /> : <Plus className="size-3.5" />}
                {showStudio ? 'Close Studio' : 'New Event'}
              </button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-px border border-rule bg-rule md:grid-cols-4">
        <Stat label="Upcoming events" value={String(upcomingCount)} sub="Scheduled org & site" tone="orange" />
        <Stat label="Mandatory" value={String(mandatoryCount)} sub="Required attendance" />
        <Stat label="My RSVPs (Going)" value={String(myGoingCount)} sub="Confirmed by you" />
        <Stat label="Workspaces" value={String(workspaces.length)} sub={org?.timezone || 'Local timezone'} />
      </div>

      {showStudio && canManage && (
        <SectionCard
          title={editingEventId ? 'Edit workforce event' : 'Create workforce event'}
          eyebrow="Admin & delegated perk studio"
        >
          <form onSubmit={(e) => void handleSaveStudio(e)} className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="md:col-span-2">
                <label className="mono-label mb-1 block" htmlFor="evt-title">
                  Event title
                </label>
                <input
                  id="evt-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Q4 All-Hands Townhall & Safety Briefing"
                  className="min-h-[40px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="evt-cat">
                  Category
                </label>
                <select
                  id="evt-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as WorkforceEventCategory)}
                  className="min-h-[40px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-4">
              <div>
                <label className="mono-label mb-1 block" htmlFor="evt-scope">
                  Target scope
                </label>
                <select
                  id="evt-scope"
                  value={scope}
                  onChange={(e) => setScope(e.target.value as 'org' | 'workspaces')}
                  className="min-h-[40px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                >
                  <option value="org">Entire Organization</option>
                  <option value="workspaces">Selected Workspaces</option>
                </select>
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="evt-date">
                  Start date
                </label>
                <input
                  id="evt-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="min-h-[40px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="evt-end-date">
                  End date (optional)
                </label>
                <input
                  id="evt-end-date"
                  type="date"
                  value={endDate}
                  min={date}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="min-h-[40px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="evt-rec">
                  Recurrence
                </label>
                <select
                  id="evt-rec"
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as WorkforceEvent['recurrence'])}
                  className="min-h-[40px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                >
                  <option value="none">One-time</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
            </div>

            {scope === 'workspaces' && (
              <div>
                <div className="mono-label mb-1.5">Select workspaces</div>
                <div className="flex flex-wrap gap-2">
                  {workspaces.map((ws) => {
                    const checked = selectedWsIds.includes(ws.id)
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() =>
                          setSelectedWsIds((prev) =>
                            checked ? prev.filter((id) => id !== ws.id) : [...prev, ws.id],
                          )
                        }
                        className={cn(
                          'border px-3 py-1.5 font-mono text-[11px]',
                          checked ? 'border-ink bg-ink text-paper' : 'border-rule bg-paper text-ink-2',
                        )}
                      >
                        {ws.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Beyond-Giants: Optimal Crew Slot Finder */}
            {!allDay && (
              <div className="border border-rule bg-paper-2 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-orange">
                    Optimal Crew Slot Finder · {date}
                  </span>
                  {bestSlot && (
                    <span className="font-mono text-[10px] text-green">
                      Best window: {bestSlot.start}–{bestSlot.end} ({bestSlot.availablePct}% crew free)
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-6">
                  {slotRecommendations.map((s) => {
                    const selected = startTime === s.start && endTime === s.end
                    return (
                      <button
                        key={s.start}
                        type="button"
                        onClick={() => {
                          setStartTime(s.start)
                          setEndTime(s.end)
                        }}
                        className={cn(
                          'border p-2 text-left transition-colors',
                          selected
                            ? 'border-ink bg-ink text-paper'
                            : 'border-rule bg-paper text-ink hover:border-ink',
                        )}
                      >
                        <div className="font-mono text-[11px] font-medium">
                          {s.start}–{s.end}
                        </div>
                        <div className={cn('font-mono text-[10px]', selected ? 'text-paper/80' : 'text-muted')}>
                          {s.availablePct}% free · {s.shiftConflicts} on shift
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-4">
              {!allDay && (
                <>
                  <div>
                    <label className="mono-label mb-1 block" htmlFor="evt-start">
                      Start time
                    </label>
                    <input
                      id="evt-start"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="min-h-[40px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                    />
                  </div>
                  <div>
                    <label className="mono-label mb-1 block" htmlFor="evt-end">
                      End time
                    </label>
                    <input
                      id="evt-end"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="min-h-[40px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="mono-label mb-1 block" htmlFor="evt-loc">
                  Location / Room
                </label>
                <input
                  id="evt-loc"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Main Floor / Zoom"
                  className="min-h-[40px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="evt-cap">
                  Capacity (optional)
                </label>
                <input
                  id="evt-cap"
                  type="number"
                  min={1}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  placeholder="Unlimited"
                  className="min-h-[40px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mono-label mb-1 block" htmlFor="evt-url">
                  Virtual meeting link (optional)
                </label>
                <input
                  id="evt-url"
                  type="url"
                  value={meetingUrl}
                  onChange={(e) => setMeetingUrl(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="min-h-[40px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="evt-dept">
                  Optional department tag
                </label>
                <select
                  id="evt-dept"
                  value={departmentTag}
                  onChange={(e) => setDepartmentTag(e.target.value)}
                  className="min-h-[40px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                >
                  <option value="">All departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="mono-label" htmlFor="evt-desc">
                  Agenda & details
                </label>
                <button
                  type="button"
                  disabled={polishingAi}
                  onClick={() => void handlePolishAgenda()}
                  className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-orange hover:underline disabled:opacity-50"
                >
                  <Sparkles className="size-3" /> {polishingAi ? 'Polishing…' : 'Polish Agenda with AI'}
                </button>
              </div>
              <textarea
                id="evt-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Share agenda, dress code, or prep notes..."
                className="w-full border border-rule bg-paper p-3 text-[13px] text-ink"
              />
            </div>

            <div className="flex flex-wrap items-center gap-5 text-[12px] text-ink">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
                All-day event
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={mandatory} onChange={(e) => setMandatory(e.target.checked)} />
                Mandatory attendance
              </label>
              {!editingEventId && (
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={notifyCrew} onChange={(e) => setNotifyCrew(e.target.checked)} />
                  Notify crew inbox on publish
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="min-h-[42px] bg-ink px-5 font-mono text-[11px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
            >
              {saving ? 'Saving…' : editingEventId ? 'Save Event Changes' : 'Publish Workforce Event'}
            </button>
          </form>
        </SectionCard>
      )}

      {/* Filter & View Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-rule bg-paper-2 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex border border-rule bg-paper">
            <button
              type="button"
              onClick={() => {
                const d = new Date(cursor)
                if (viewMode === 'week') d.setDate(d.getDate() - 7)
                else d.setMonth(d.getMonth() - 1)
                setCursor(d)
              }}
              aria-label={viewMode === 'week' ? 'Previous week' : 'Previous month'}
              className="p-2 text-ink hover:bg-paper-2"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="flex items-center px-3 font-mono text-[11px] uppercase tracking-[0.08em] text-ink">
              {viewMode === 'week' ? `${weekDays[0].label} – ${weekDays[6].label}` : monthLabel}
            </span>
            <button
              type="button"
              onClick={() => {
                const d = new Date(cursor)
                if (viewMode === 'week') d.setDate(d.getDate() + 7)
                else d.setMonth(d.getMonth() + 1)
                setCursor(d)
              }}
              aria-label={viewMode === 'week' ? 'Next week' : 'Next month'}
              className="p-2 text-ink hover:bg-paper-2"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              const now = new Date()
              setCursor(new Date(now.getFullYear(), now.getMonth(), now.getDate()))
            }}
            className="min-h-[36px] border border-rule bg-paper px-3 font-mono text-[10px] uppercase text-ink hover:border-ink"
          >
            Today
          </button>
          <select
            value={workspaceFilter}
            onChange={(e) => setWorkspaceFilter(e.target.value)}
            aria-label="Filter by workspace scope"
            className="min-h-[36px] border border-rule bg-paper px-2.5 text-[12px] text-ink"
          >
            <option value="all">All scopes</option>
            <option value="org">Org-wide only</option>
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="min-h-[36px] border border-rule bg-paper px-2.5 text-[12px] text-ink"
          >
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events…"
            aria-label="Search events"
            className="min-h-[36px] border border-rule bg-paper px-2.5 text-[12px] text-ink"
          />
        </div>
        <div className="flex border border-rule bg-paper">
          {(['month', 'week', 'agenda'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setViewMode(m)}
              className={cn(
                'px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em]',
                viewMode === m ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
              )}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div>
          {viewMode === 'month' ? (
            <div className="border border-rule bg-paper">
              <div className="grid grid-cols-7 border-b border-rule bg-paper-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="px-2 py-2 text-center font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-px bg-rule">
                {monthDays.map((cell) => {
                  const dayEvents = eventsByDate.get(cell.dateIso) ?? []
                  const dayHolidays = holidaysByDate.get(cell.dateIso) ?? []
                  const leaveCount = approvedLeaveByDate.get(cell.dateIso) ?? 0
                  const isToday = cell.dateIso === todayIso
                  return (
                    <div
                      key={cell.dateIso}
                      className={cn(
                        'min-h-[96px] bg-paper p-1.5',
                        !cell.inMonth && 'bg-paper-2/60 text-muted',
                        isToday && 'ring-1 ring-inset ring-orange',
                      )}
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span className={cn('font-mono text-[11px]', isToday ? 'font-bold text-orange' : 'text-ink-2')}>
                          {cell.dayNum}
                        </span>
                        {leaveCount > 0 && (
                          <span className="font-mono text-[9px] text-muted">{leaveCount} off</span>
                        )}
                      </div>
                      <div className="space-y-1">
                        {dayHolidays.map((h) => (
                          <div key={h} className="truncate border border-rule bg-paper-2 px-1 py-0.5 font-mono text-[9px] text-ink-2">
                            ★ {h}
                          </div>
                        ))}
                        {dayEvents.slice(0, 3).map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => setSelectedEventId(ev.id)}
                            className={cn(
                              'block w-full truncate border px-1.5 py-0.5 text-left font-mono text-[10px]',
                              ev.status === 'cancelled'
                                ? 'border-rule bg-paper-2 text-muted line-through'
                                : selectedEvent?.id === ev.id
                                  ? 'border-ink bg-ink text-paper'
                                  : ev.mandatory
                                    ? 'border-orange/50 bg-orange/10 text-ink hover:border-orange'
                                    : 'border-rule bg-paper-2 text-ink hover:border-ink',
                            )}
                          >
                            {!ev.allDay && `${ev.startTime} `}
                            {ev.title}
                          </button>
                        ))}
                        {dayEvents.length > 3 && (
                          <div className="font-mono text-[9px] text-muted">+{dayEvents.length - 3} more</div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : viewMode === 'week' ? (
            <div className="overflow-x-auto border border-rule bg-paper">
              <div className="min-w-[640px]">
                <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-rule bg-paper-2">
                  <div className="px-2 py-2 font-mono text-[10px] text-muted">HR</div>
                  {weekDays.map((wd) => (
                    <div
                      key={wd.dateIso}
                      className={cn(
                        'border-l border-rule px-2 py-2 text-center font-mono text-[10px] uppercase',
                        wd.dateIso === todayIso ? 'font-bold text-orange' : 'text-ink-2',
                      )}
                    >
                      {wd.label}
                    </div>
                  ))}
                </div>
                {WEEK_HOURS.map((hr) => {
                  const hrPrefix = `${pad2(hr)}:`
                  return (
                    <div key={hr} className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-rule last:border-b-0">
                      <div className="px-2 py-2 font-mono text-[10px] text-muted">{pad2(hr)}:00</div>
                      {weekDays.map((wd) => {
                        const slotEvents = (eventsByDate.get(wd.dateIso) ?? []).filter(
                          (ev) => (ev.allDay && hr === 7) || (!ev.allDay && ev.startTime.startsWith(hrPrefix)),
                        )
                        return (
                          <div key={wd.dateIso} className="min-h-[42px] border-l border-rule p-1 space-y-1">
                            {slotEvents.map((ev) => (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => setSelectedEventId(ev.id)}
                                className={cn(
                                  'block w-full truncate border px-1.5 py-0.5 text-left font-mono text-[10px]',
                                  selectedEvent?.id === ev.id
                                    ? 'border-ink bg-ink text-paper'
                                    : 'border-orange/40 bg-orange/10 text-ink hover:border-ink',
                                )}
                              >
                                {ev.title}
                              </button>
                            ))}
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <SectionCard title="Upcoming agenda" eyebrow="Chronological feed">
              {visibleEvents.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-muted">No workforce events match these filters.</p>
              ) : (
                <ul className="divide-y divide-rule">
                  {visibleEvents.map((ev) => {
                    const meta = categoryMeta(ev.category)
                    const goingCount = Object.values(ev.rsvps ?? {}).filter((s) => s === 'going').length
                    return (
                      <li key={ev.id} className="py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedEventId(ev.id)}
                          className="flex w-full items-start justify-between gap-3 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={cn('text-[14px] font-medium text-ink', ev.status === 'cancelled' && 'line-through text-muted')}>
                                {ev.title}
                              </span>
                              <Tag tone={meta.tone}>{meta.label}</Tag>
                              {ev.mandatory && <Tag tone="red">Mandatory</Tag>}
                            </div>
                            <div className="mt-1 font-mono text-[11px] text-muted">
                              {ev.date} · {ev.allDay ? 'All day' : `${ev.startTime}–${ev.endTime}`} · {ev.location}
                            </div>
                          </div>
                          <span className="font-mono text-[11px] text-ink-2">{goingCount} going</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </SectionCard>
          )}
        </div>

        {/* Selected Event Inspector */}
        <SectionCard title="Event inspector" eyebrow={selectedEvent ? categoryMeta(selectedEvent.category).label : 'Details'}>
          {!selectedEvent ? (
            <div className="py-10 text-center text-[13px] text-muted">
              <CalendarIcon className="mx-auto mb-2 size-6 text-muted" />
              Select an event on the calendar or create a new org/workspace event.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Tag tone={categoryMeta(selectedEvent.category).tone}>{categoryMeta(selectedEvent.category).label}</Tag>
                  {selectedEvent.mandatory && <Tag tone="red">Mandatory</Tag>}
                  {selectedEvent.status === 'cancelled' && <Tag tone="red">Cancelled</Tag>}
                  {selectedEvent.recurrence !== 'none' && (
                    <Tag tone="muted">
                      <Repeat className="mr-1 inline size-3" />
                      {selectedEvent.recurrence}
                    </Tag>
                  )}
                </div>
                <h3 className="font-display text-[20px] leading-tight text-ink">{selectedEvent.title}</h3>
                <p className="text-[12px] text-muted">
                  Organized by {selectedEvent.organizerName}
                  {selectedEvent.departmentTag ? ` · ${selectedEvent.departmentTag}` : ''}
                </p>
              </div>

              <div className="space-y-2 border-y border-rule py-3 font-mono text-[11px] text-ink-2">
                <div className="flex items-center gap-2">
                  <Clock className="size-3.5 text-orange" />
                  <span>
                    {selectedEvent.date}
                    {selectedEvent.endDate && selectedEvent.endDate !== selectedEvent.date ? ` → ${selectedEvent.endDate}` : ''} ·{' '}
                    {selectedEvent.allDay ? 'All day' : `${selectedEvent.startTime}–${selectedEvent.endTime}`} ({org?.timezone || 'UTC'})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="size-3.5 text-orange" />
                  <span>{selectedEvent.location}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Users className="size-3.5 text-orange" />
                  <span>
                    Scope:{' '}
                    {selectedEvent.scope === 'org'
                      ? 'Entire Organization'
                      : selectedEvent.workspaceIds.map((id) => workspaceMap.get(id)?.name ?? id).join(', ') || 'Workspaces'}
                  </span>
                </div>
                {selectedEvent.meetingUrl && (
                  <a
                    href={selectedEvent.meetingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-orange hover:underline"
                  >
                    <ExternalLink className="size-3.5" /> Join virtual link
                  </a>
                )}
              </div>

              {/* Beyond-Giants: Live Shift & Leave Conflict Telemetry */}
              <div className="grid grid-cols-3 gap-px border border-rule bg-rule text-center">
                <div className="bg-paper-2 p-2">
                  <div className="font-mono text-[10px] uppercase text-muted">Available</div>
                  <div className="font-mono text-[13px] font-semibold text-green">{selectedEventConflicts.available}</div>
                </div>
                <div className="bg-paper-2 p-2">
                  <div className="font-mono text-[10px] uppercase text-muted">On Shift</div>
                  <div className="font-mono text-[13px] font-semibold text-amber">{selectedEventConflicts.onShift}</div>
                </div>
                <div className="bg-paper-2 p-2">
                  <div className="font-mono text-[10px] uppercase text-muted">On Leave</div>
                  <div className="font-mono text-[13px] font-semibold text-red">{selectedEventConflicts.onLeave}</div>
                </div>
              </div>

              {selectedEvent.description && (
                <p className="text-[13px] leading-relaxed text-ink-2 whitespace-pre-wrap">{selectedEvent.description}</p>
              )}

              {/* RSVP + Live Event Check-In */}
              {actingMember && selectedEvent.status === 'scheduled' && (
                <div className="space-y-2.5 border border-rule bg-paper-2 p-3">
                  <div className="mono-label">Your RSVP & Check-In</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { val: 'going', label: 'Going', icon: Check },
                        { val: 'maybe', label: 'Maybe', icon: HelpCircle },
                        { val: 'declined', label: "Can't go", icon: X },
                      ] as const
                    ).map(({ val, label, icon: Icon }) => {
                      const active = selectedEvent.rsvps?.[actingMember.id] === val
                      const goingCount = Object.values(selectedEvent.rsvps ?? {}).filter((s) => s === 'going').length
                      const full =
                        val === 'going' &&
                        !active &&
                        typeof selectedEvent.capacity === 'number' &&
                        goingCount >= selectedEvent.capacity
                      return (
                        <button
                          key={val}
                          type="button"
                          disabled={full}
                          onClick={() => void rsvpWorkforceEvent(selectedEvent.id, val as EventRsvpStatus)}
                          className={cn(
                            'flex min-h-[36px] items-center justify-center gap-1 border font-mono text-[10px] uppercase disabled:opacity-40',
                            active ? 'border-ink bg-ink text-paper' : 'border-rule bg-paper text-ink hover:border-ink',
                          )}
                        >
                          <Icon className="size-3" /> {label}
                        </button>
                      )
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {(selectedEvent.checkedInMemberIds ?? []).includes(actingMember.id) ? (
                      <Tag tone="green">
                        <CheckCircle2 className="mr-1 inline size-3" /> Checked in
                      </Tag>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void checkInWorkforceEvent(selectedEvent.id)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 bg-ink px-3 font-mono text-[10px] uppercase text-paper hover:bg-orange"
                      >
                        <CheckCircle2 className="size-3.5" /> Check In Now
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowCheckInQr((v) => !v)}
                      className="inline-flex min-h-[34px] items-center gap-1 border border-rule bg-paper px-2.5 font-mono text-[10px] uppercase text-ink hover:border-ink"
                    >
                      <QrCode className="size-3.5" /> {showCheckInQr ? 'Hide QR' : 'Check-In QR'}
                    </button>
                  </div>
                  {showCheckInQr && checkInQrUrl && (
                    <div className="flex items-center gap-3 border border-rule bg-white p-2">
                      <img src={checkInQrUrl} alt="Event check-in QR" className="size-20 border border-rule" />
                      <div className="text-[11px] text-ink-2">
                        Scan or tap Check In Now to record verified attendance ({(selectedEvent.checkedInMemberIds ?? []).length} checked in).
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Attendee Roster */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="mono-label">Attendee roster</span>
                  <span className="font-mono text-[10px] text-muted">
                    {Object.values(selectedEvent.rsvps ?? {}).filter((s) => s === 'going').length} going ·{' '}
                    {(selectedEvent.checkedInMemberIds ?? []).length} checked in
                    {selectedEvent.capacity ? ` / ${selectedEvent.capacity} cap` : ''}
                  </span>
                </div>
                <div className="max-h-36 space-y-1 overflow-y-auto border border-rule bg-paper-2 p-2">
                  {Object.entries(selectedEvent.rsvps ?? {}).length === 0 ? (
                    <p className="text-[11px] text-muted">No RSVPs recorded yet.</p>
                  ) : (
                    Object.entries(selectedEvent.rsvps ?? {}).map(([mid, st]) => {
                      const checked = (selectedEvent.checkedInMemberIds ?? []).includes(mid)
                      return (
                        <div key={mid} className="flex items-center justify-between text-[11px]">
                          <span className="text-ink">
                            {memberMap.get(mid)?.displayName ?? mid}
                            {checked ? ' ✓' : ''}
                          </span>
                          <Tag tone={st === 'going' ? 'green' : st === 'maybe' ? 'amber' : 'muted'}>{st}</Tag>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-rule pt-3">
                <button
                  type="button"
                  onClick={() =>
                    downloadIcs(`${selectedEvent.id}.ics`, buildIcsContent([selectedEvent], org?.name ?? 'CrewOS'))
                  }
                  className="inline-flex min-h-[34px] items-center gap-1 border border-rule bg-white px-2.5 font-mono text-[10px] uppercase text-ink hover:border-ink"
                >
                  <Download className="size-3" /> .ICS
                </button>
                {canManage && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditStudio(selectedEvent)}
                      className="inline-flex min-h-[34px] items-center gap-1 border border-rule bg-white px-2.5 font-mono text-[10px] uppercase text-ink hover:border-ink"
                    >
                      <Pencil className="size-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void sendEventReminder(selectedEvent.id)}
                      className="inline-flex min-h-[34px] items-center gap-1 border border-rule bg-white px-2.5 font-mono text-[10px] uppercase text-ink hover:border-ink"
                    >
                      <BellRing className="size-3" /> Ping Crew
                    </button>
                    {actingMember && (
                      <button
                        type="button"
                        onClick={() =>
                          void createTask({
                            title: `Prep: ${selectedEvent.title}`,
                            description: `Event preparation for ${selectedEvent.date} (${selectedEvent.location}).`,
                            priority: selectedEvent.mandatory ? 'high' : 'medium',
                            workspaceId: selectedEvent.workspaceIds[0] || workspaces[0]?.id || '',
                            assigneeMemberId: actingMember.id,
                            dueDate: selectedEvent.date,
                            checklistLabels: ['Confirm room/link readiness', 'Verify crew attendance'],
                          })
                        }
                        className="inline-flex min-h-[34px] items-center gap-1 border border-rule bg-white px-2.5 font-mono text-[10px] uppercase text-ink hover:border-ink"
                      >
                        <ListTodo className="size-3" /> Prep Task
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void updateWorkforceEvent(selectedEvent.id, {
                          status: selectedEvent.status === 'cancelled' ? 'scheduled' : 'cancelled',
                        })
                      }
                      className="inline-flex min-h-[34px] items-center gap-1 border border-rule bg-white px-2.5 font-mono text-[10px] uppercase text-amber hover:border-amber"
                    >
                      <ShieldAlert className="size-3" />
                      {selectedEvent.status === 'cancelled' ? 'Restore' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void deleteWorkforceEvent(selectedEvent.id)
                        setSelectedEventId(null)
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 border border-rule bg-white px-2.5 font-mono text-[10px] uppercase text-red hover:border-red"
                    >
                      <Trash2 className="size-3" /> Delete
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  )
}
