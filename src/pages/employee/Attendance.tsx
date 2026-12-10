import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  Coffee,
  Delete,
  LogOut,
  MapPin,
  RefreshCw,
} from 'lucide-react'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { StatusDot, Tag } from '@/components/ui/StatusDot'
import { PinCells } from '@/components/product/PinCells'
import { GeofenceMapView } from '@/components/GeofenceMapView'
import { useCrewOS } from '@/context/CrewOSContext'
import { getAuthHeader } from '@/lib/firebase'
import { cn } from '@/lib/utils'

type Step = 'location' | 'pin' | 'done'

const STEPS = [
  { id: 'location', n: '01', label: 'Location' },
  { id: 'pin', n: '02', label: 'ManagerKey' },
  { id: 'done', n: '03', label: 'Confirm' },
] as const

interface GeofenceResult {
  inside: boolean
  distanceMeters: number
  accuracyMeters?: number
  matchedZoneId?: string
  matchedZoneName?: string
  attestationToken?: string
  reason?: string
  offsite?: boolean
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'CR'
}

function formatClock(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export default function Attendance() {
  const {
    org,
    actingMember,
    members,
    workspaces,
    shifts,
    attendanceSessions,
    attendanceEvents,
    managerKeyRequests,
    persistManagerKeyRequest,
    updateManagerKeyRequest,
    createAttendanceSession,
    updateAttendanceSession,
    answerProductivityPing,
    recordAttendanceEvent,
    createNotification,
  } = useCrewOS()

  const assignedWorkspaces = useMemo(() => {
    if (!actingMember) return workspaces
    const filtered = workspaces.filter((w) => actingMember.workspaceIds.includes(w.id))
    return filtered.length > 0 ? filtered : workspaces
  }, [actingMember, workspaces])

  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>('')
  const activeWorkspace = useMemo(
    () => assignedWorkspaces.find((w) => w.id === selectedWorkspaceId) ?? assignedWorkspaces[0],
    [assignedWorkspaces, selectedWorkspaceId],
  )

  const activeSession = useMemo(() => {
    if (!actingMember) return undefined
    return attendanceSessions.find(
      (s) => s.employeeId === actingMember.id && (s.status === 'checked_in' || s.status === 'on_break'),
    )
  }, [actingMember, attendanceSessions])

  const today = new Date().toISOString().slice(0, 10)
  const todayShift = useMemo(() => {
    if (!actingMember) return undefined
    return shifts.find(
      (s) => s.assignedMemberId === actingMember.id && s.date === today && s.status !== 'cancelled',
    )
  }, [actingMember, shifts, today])

  const primaryManager = useMemo(() => {
    if (!actingMember) return undefined
    return (
      members.find((m) => m.id === actingMember.primaryManagerId) ??
      members.find((m) => m.role === 'manager' || m.role === 'owner' || m.role === 'admin')
    )
  }, [actingMember, members])

  const [step, setStep] = useState<Step>('location')
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null)
  const [geoResult, setGeoResult] = useState<GeofenceResult | null>(null)
  const [challengeId, setChallengeId] = useState<string | null>(null)
  const [issuedExpiresAt, setIssuedExpiresAt] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attemptsLeft, setAttemptsLeft] = useState(5)
  const [lockedLeft, setLockedLeft] = useState(0)
  const [canRequestOffsite, setCanRequestOffsite] = useState(false)
  const [offsiteRequest, setOffsiteRequest] = useState(false)
  const [lastReceipt, setLastReceipt] = useState<{
    eventId: string
    site: string
    issuer: string
    distance: string
    timestamp: string
    intent: 'clock_in' | 'clock_out'
  } | null>(null)

  const [correctionReason, setCorrectionReason] = useState('')
  const [correctionSent, setCorrectionSent] = useState(false)
  const [hybridChoice, setHybridChoice] = useState<'onsite' | 'remote'>('onsite')
  const [shiftIntent, setShiftIntent] = useState('')
  const [wrapUpNote, setWrapUpNote] = useState('')
  const [pingNote, setPingNote] = useState('')
  const [confirmClockOut, setConfirmClockOut] = useState(false)
  const [pendingGeoForClockOut, setPendingGeoForClockOut] = useState<{
    distanceMeters?: number
    accuracyMeters?: number
    serverTimestampIso?: string
  } | null>(null)
  const [nowTick, setNowTick] = useState(() => Date.now())

  const memberWorkMode = actingMember?.workMode ?? 'onsite'

  const hybridEligibility = useMemo(() => {
    if (!actingMember || memberWorkMode !== 'hybrid') {
      return { canRemoteToday: memberWorkMode === 'remote', label: '' }
    }
    const now = new Date()
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const todayName = dayNames[now.getDay()]
    if (actingMember.hybridModeType === 'fixed_days') {
      const allowedDays = actingMember.hybridRemoteDays ?? []
      const can = allowedDays.includes(todayName)
      return {
        canRemoteToday: can,
        label: can
          ? `Remote scheduled (${todayName})`
          : `On-site required today (${allowedDays.length > 0 ? allowedDays.join(', ') : 'no'} remote days)`,
      }
    }
    const maxDays = actingMember.hybridRemoteDaysPerWeek ?? 2
    const dayOfWeek = now.getDay()
    const diffToMon = (dayOfWeek + 6) % 7
    const monStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMon)
    const usedDates = new Set(
      attendanceSessions
        .filter((s) => {
          if (s.employeeId !== actingMember.id || s.workMode !== 'remote' || s.status === 'rejected') return false
          const d = new Date(s.clockInAt)
          return d >= monStart
        })
        .map((s) => s.clockInAt.slice(0, 10)),
    )
    const can = usedDates.size < maxDays
    return {
      canRemoteToday: can,
      label: `${usedDates.size}/${maxDays} remote days used this week`,
    }
  }, [actingMember, attendanceSessions, memberWorkMode])

  const effectiveWorkMode: 'onsite' | 'remote' = activeSession
    ? (activeSession.workMode === 'remote' ? 'remote' : 'onsite')
    : memberWorkMode === 'remote'
      ? 'remote'
      : memberWorkMode === 'hybrid'
        ? hybridEligibility.canRemoteToday
          ? hybridChoice
          : 'onsite'
        : 'onsite'

  const pendingPing = useMemo(() => {
    const pings = activeSession?.productivityPings ?? []
    return pings.find((p) => p.status === 'pending' && new Date(p.expiresAt).getTime() > nowTick)
  }, [activeSession, nowTick])

  useEffect(() => {
    if (!pendingPing) return
    const id = setInterval(() => setNowTick(Date.now()), 1000)
    return () => clearInterval(id)
  }, [pendingPing])

  function getWindowStatus(): { allowed: boolean; reason?: string; isHalfDay: boolean } {
    if (!actingMember) return { allowed: true, isHalfDay: false }
    const now = new Date()
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    const start = actingMember.attendanceWindowStart || ''
    const end = actingMember.attendanceWindowEnd || ''
    if (start && end) {
      const inWindow = start <= end ? hhmm >= start && hhmm <= end : hhmm >= start || hhmm <= end
      if (!inWindow) {
        return { allowed: false, reason: `Attendance window restricted: eligible only between ${start} and ${end}.`, isHalfDay: false }
      }
    } else if (start && hhmm < start) {
      return { allowed: false, reason: `Attendance opens at ${start}.`, isHalfDay: false }
    } else if (end && hhmm > end) {
      return { allowed: false, reason: `Attendance locked after ${end}. Request a Manager Correction instead.`, isHalfDay: false }
    }
    const isHalfDay = Boolean(actingMember.halfDayCutoff && hhmm >= actingMember.halfDayCutoff)
    return { allowed: true, isHalfDay }
  }

  useEffect(() => {
    if (lockedLeft <= 0) return
    const t = setInterval(() => setLockedLeft((l) => Math.max(0, l - 1)), 1000)
    return () => clearInterval(t)
  }, [lockedLeft])

  // Resume a check-in after the demo switches to the manager and back:
  // once a supervisor has issued a PIN, restore the waiting challenge.
  useEffect(() => {
    if (step !== 'location' || activeSession) return
    const pending = managerKeyRequests.find(
      (r) =>
        r.employeeId === actingMember?.id &&
        r.status === 'pin_issued' &&
        r.intent === 'clock_in',
    )
    if (!pending) return
    const ws = workspaces.find((w) => w.id === pending.workspaceId)
    if (ws) setSelectedWorkspaceId(ws.id)
    setChallengeId(pending.id)
    setIssuedExpiresAt(null)
    setAttemptsLeft(5)
    setPin('')
    setOffsiteRequest(pending.offsite === true)
    setGeoResult({
      inside: true,
      distanceMeters: pending.distanceMeters,
      accuracyMeters: pending.accuracyMeters,
      matchedZoneName: pending.matchedZoneName,
      offsite: pending.offsite === true,
    })
    setStep('pin')
  }, [managerKeyRequests, step, activeSession, actingMember, workspaces])

  const intent: 'clock_in' | 'clock_out' = activeSession ? 'clock_out' : 'clock_in'
  const stepIndex = STEPS.findIndex((s) => s.id === step)

  const myAuditTrail = useMemo(() => {
    if (!actingMember) return []
    return attendanceEvents
      .filter((e) => e.employeeId === actingMember.id)
      .slice(0, 6)
  }, [actingMember, attendanceEvents])

  const handleVerifyLocationAndRequestKey = async (requestOffsite = false) => {
    if (!actingMember || !activeWorkspace) return
    setError(null)
    setCanRequestOffsite(false)

    if (intent === 'clock_in') {
      const win = getWindowStatus()
      if (!win.allowed) {
        setError(win.reason ?? 'Outside attendance window.')
        return
      }
    }

    setBusy(true)

    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error('Geolocation is not supported by this browser.'))
          return
        }
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 0,
        })
      })

      const lat = pos.coords.latitude
      const lng = pos.coords.longitude
      const accuracyMeters = Math.round(pos.coords.accuracy || 25)
      setCoords({ lat, lng, accuracy: accuracyMeters })

      const headers = await getAuthHeader()
      const currentOrgId = org?.id ?? actingMember.orgId
      const geoRes = await fetch('/api/attendance/verify-geofence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          orgId: currentOrgId,
          employeeId: actingMember.id,
          workspaceId: activeWorkspace.id,
          assignedWorkspaceIds: actingMember.workspaceIds ?? [],
          lat,
          lng,
          accuracyMeters,
          observedAtMs: pos.timestamp || Date.now(),
          zones: activeWorkspace.geofences ?? [],
          requestOffsite,
        }),
      })
      const geoJson = await geoRes.json()
      if (!geoRes.ok || !geoJson.allowed) {
        setGeoResult({
          inside: false,
          distanceMeters: geoJson.distanceMeters ?? 0,
          reason: geoJson.reason || geoJson.error || 'Outside workspace geofence.',
        })
        await recordAttendanceEvent({
          employeeId: actingMember.id,
          workspaceId: activeWorkspace.id,
          eventType: 'geofence_denied',
          reason: geoJson.reason || 'Outside geofence',
          distanceMeters: geoJson.distanceMeters,
          accuracyMeters,
        })
        setCanRequestOffsite(
          !requestOffsite &&
            ['OUTSIDE_ZONE', 'POOR_ACCURACY', 'STALE_LOCATION', 'NO_ACTIVE_ZONES'].includes(
              String(geoJson.code),
            ),
        )
        setError(geoJson.reason || geoJson.error || 'You appear to be outside the workspace perimeter.')
        setBusy(false)
        return
      }

      setOffsiteRequest(geoJson.offsite === true)
      setGeoResult({
        inside: true,
        distanceMeters: geoJson.distanceMeters,
        accuracyMeters,
        matchedZoneId: geoJson.matchedZone?.id,
        matchedZoneName: geoJson.matchedZone?.name,
        attestationToken: geoJson.attestationToken,
        offsite: geoJson.offsite === true,
      })

      if (intent === 'clock_out' && activeSession) {
        setPendingGeoForClockOut({
          distanceMeters: geoJson.distanceMeters,
          accuracyMeters,
          serverTimestampIso: geoJson.serverTimestampIso || new Date().toISOString(),
        })
        setConfirmClockOut(true)
        setBusy(false)
        return
      }

      const idempotencyKey = `mk_${actingMember.id}_${activeWorkspace.id}_${intent}_${Date.now()}`
      const challengeRes = await fetch('/api/managerkey/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          orgId: currentOrgId,
          employeeId: actingMember.id,
          workspaceId: activeWorkspace.id,
          shiftId: todayShift?.id,
          intent,
          primaryManagerId: primaryManager?.id ?? 'manager',
          backupManagerIds: actingMember.managerIds ?? [],
          attestationToken: geoJson.attestationToken,
          idempotencyKey,
        }),
      })
      const challengeJson = await challengeRes.json()
      if (!challengeRes.ok) {
        throw new Error(challengeJson.error || 'Failed to issue ManagerKey challenge.')
      }

      await persistManagerKeyRequest({
        id: challengeJson.challengeId,
        orgId: currentOrgId,
        employeeId: actingMember.id,
        employeeName: actingMember.displayName,
        workspaceId: activeWorkspace.id,
        workspaceName: activeWorkspace.name,
        shiftId: todayShift?.id,
        intent,
        primaryManagerId: primaryManager?.id ?? 'manager',
        backupManagerIds: actingMember.managerIds ?? [],
        status: 'pending',
        distanceMeters: geoJson.distanceMeters ?? 0,
        accuracyMeters,
        matchedZoneName: geoJson.matchedZone?.name,
        offsite: geoJson.offsite === true,
        attempts: 0,
      })

      if (primaryManager?.id && primaryManager.id !== actingMember.id) {
        void createNotification({
          recipientMemberId: primaryManager.id,
          type: 'managerkey',
          title: `ManagerKey ${intent === 'clock_out' ? 'clock-out' : 'check-in'} request`,
          summary:
            geoJson.offsite === true
              ? `${actingMember.displayName} requested an off-site ${intent === 'clock_out' ? 'clock-out' : 'check-in'} (${Math.round(geoJson.distanceMeters ?? 0)} m from ${activeWorkspace.name}) and needs your approval.`
              : `${actingMember.displayName} is on-site at ${activeWorkspace.name} (${Math.round(geoJson.distanceMeters ?? 0)} m) awaiting a 6-digit PIN.`,
          linkTo: '/manager/managerkey',
        })
      }

      setChallengeId(challengeJson.challengeId)
      setIssuedExpiresAt(challengeJson.expiresAtIso ?? null)
      setAttemptsLeft(5)
      setPin('')
      setStep('pin')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to verify GPS location.'
      setError(msg)
    } finally {
      setBusy(false)
    }
  }

  function press(d: string) {
    if (lockedLeft > 0 || busy) return
    setError(null)
    setPin((p) => (p.length < 6 ? p + d : p))
  }

  function backspace() {
    if (lockedLeft > 0 || busy) return
    setPin((p) => p.slice(0, -1))
  }

  async function verifyPin() {
    if (!actingMember || !activeWorkspace || !challengeId) return
    if (lockedLeft > 0 || pin.length < 6) return
    setBusy(true)
    setError(null)

    try {
      const headers = await getAuthHeader()
      const currentOrgId = org?.id ?? actingMember.orgId

      // Re-read and re-verify location at the exact moment of PIN submission.
      // The server accepts only a fresh, signed attestation, so a check-in cannot
      // be completed from a different location than the one being verified.
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error('Geolocation is not supported by this browser.'))
          return
        }
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 0,
        })
      })
      const freshAccuracy = Math.round(pos.coords.accuracy || 25)
      const geoRes = await fetch('/api/attendance/verify-geofence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          orgId: currentOrgId,
          employeeId: actingMember.id,
          workspaceId: activeWorkspace.id,
          assignedWorkspaceIds: actingMember.workspaceIds ?? [],
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: freshAccuracy,
          observedAtMs: pos.timestamp || Date.now(),
          zones: activeWorkspace.geofences ?? [],
          requestOffsite: offsiteRequest,
        }),
      })
      const geoJson = await geoRes.json()
      if (!geoRes.ok || !geoJson.allowed) {
        setGeoResult({
          inside: false,
          distanceMeters: geoJson.distanceMeters ?? 0,
          reason: geoJson.reason || geoJson.error || 'Outside workspace geofence.',
        })
        setError(geoJson.reason || geoJson.error || 'You appear to be outside the workspace perimeter. Move on-site and try again.')
        setStep('location')
        setBusy(false)
        return
      }
      setGeoResult({
        inside: true,
        distanceMeters: geoJson.distanceMeters,
        accuracyMeters: freshAccuracy,
        matchedZoneId: geoJson.matchedZone?.id,
        matchedZoneName: geoJson.matchedZone?.name,
        attestationToken: geoJson.attestationToken,
        offsite: geoJson.offsite === true,
      })

      const res = await fetch('/api/managerkey/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          challengeId,
          orgId: currentOrgId,
          employeeId: actingMember.id,
          workspaceId: activeWorkspace.id,
          pin,
          attestationToken: geoJson.attestationToken,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.verified) {
        const nextLeft = Math.max(0, attemptsLeft - 1)
        setAttemptsLeft(nextLeft)
        await recordAttendanceEvent({
          employeeId: actingMember.id,
          workspaceId: activeWorkspace.id,
          eventType: 'pin_failed',
          reason: json.error || 'Invalid ManagerKey PIN',
        })
        if (res.status === 423 || nextLeft === 0) {
          setLockedLeft(30)
          setError('Incorrect PIN. Locked out for 30s — request a fresh ManagerKey.')
        } else {
          setError(json.error || `Incorrect ManagerKey (${nextLeft} attempts left).`)
        }
        setBusy(false)
        return
      }

      await updateManagerKeyRequest(challengeId, { status: 'verified' })

      const nowIso = json.serverTimestampIso || new Date().toISOString()
      const verifiedDistance = json.distanceMeters ?? geoJson.distanceMeters
      const verifiedAccuracy = json.accuracyMeters ?? freshAccuracy
      const verifiedOffsite = json.offsite === true
      if (intent === 'clock_in') {
        const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
        await createAttendanceSession({
          id: sessionId,
          orgId: currentOrgId,
          employeeId: actingMember.id,
          workspaceId: activeWorkspace.id,
          shiftId: todayShift?.id,
          matchedZoneId: json.matchedZoneId ?? geoJson.matchedZone?.id,
          status: 'checked_in',
          clockInAt: nowIso,
          breakMinutes: 0,
          verificationMethod: 'managerkey_pin',
          verifiedByManagerId: json.verifiedByManagerId ?? primaryManager?.id,
          workMode: 'onsite',
          dayClassification: getWindowStatus().isHalfDay ? 'half_day' : 'full_day',
          distanceMeters: verifiedDistance,
          accuracyMeters: verifiedAccuracy,
        })
        await recordAttendanceEvent({
          sessionId,
          employeeId: actingMember.id,
          workspaceId: activeWorkspace.id,
          eventType: 'clock_in',
          ...(verifiedOffsite ? { reason: 'Manager-approved off-site check-in' } : {}),
          distanceMeters: verifiedDistance,
          accuracyMeters: verifiedAccuracy,
          serverTimestampIso: nowIso,
        })
        setLastReceipt({
          eventId: sessionId.slice(0, 8).toUpperCase(),
          site: verifiedOffsite ? `${activeWorkspace.name} (Off-site)` : activeWorkspace.name,
          issuer: primaryManager?.displayName ?? 'Supervisor',
          distance: `${Math.round(verifiedDistance ?? 0)} m`,
          timestamp: formatClock(nowIso),
          intent: 'clock_in',
        })
      } else if (activeSession) {
        await updateAttendanceSession(activeSession.id, {
          status: 'checked_out',
          clockOutAt: nowIso,
        })
        await recordAttendanceEvent({
          sessionId: activeSession.id,
          employeeId: actingMember.id,
          workspaceId: activeWorkspace.id,
          eventType: 'clock_out',
          distanceMeters: verifiedDistance,
          accuracyMeters: verifiedAccuracy,
          serverTimestampIso: nowIso,
        })
        setLastReceipt({
          eventId: activeSession.id.slice(0, 8).toUpperCase(),
          site: activeWorkspace.name,
          issuer: primaryManager?.displayName ?? 'Supervisor',
          distance: `${Math.round(verifiedDistance ?? 0)} m`,
          timestamp: formatClock(nowIso),
          intent: 'clock_out',
        })
      }

      setStep('done')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PIN verification failed.')
    } finally {
      setBusy(false)
    }
  }

  async function finalizeClockOut() {
    if (!actingMember || !activeSession) return
    setBusy(true)
    setError(null)
    try {
      const nowIso = pendingGeoForClockOut?.serverTimestampIso || new Date().toISOString()
      const isRemote = effectiveWorkMode === 'remote'
      const wsId = activeWorkspace?.id ?? 'remote'
      const wsName = activeWorkspace?.name ?? 'Remote'
      await updateAttendanceSession(activeSession.id, {
        status: 'checked_out',
        clockOutAt: nowIso,
        ...(isRemote && wrapUpNote.trim() ? { wrapUpNote: wrapUpNote.trim() } : {}),
      })
      await recordAttendanceEvent({
        sessionId: activeSession.id,
        employeeId: actingMember.id,
        workspaceId: wsId,
        eventType: 'clock_out',
        ...(isRemote && wrapUpNote.trim() ? { reason: `Remote wrap-up: ${wrapUpNote.trim()}` } : {}),
        ...(pendingGeoForClockOut?.distanceMeters !== undefined
          ? { distanceMeters: pendingGeoForClockOut.distanceMeters }
          : {}),
        ...(pendingGeoForClockOut?.accuracyMeters !== undefined
          ? { accuracyMeters: pendingGeoForClockOut.accuracyMeters }
          : {}),
        serverTimestampIso: nowIso,
      })
      setLastReceipt({
        eventId: activeSession.id.slice(0, 8).toUpperCase(),
        site: isRemote ? `${wsName} (Remote)` : wsName,
        issuer: isRemote ? 'Remote Wrap-Up' : 'Geofence verified (No PIN)',
        distance: isRemote ? 'Remote' : `${Math.round(pendingGeoForClockOut?.distanceMeters ?? 0)} m`,
        timestamp: formatClock(nowIso),
        intent: 'clock_out',
      })
      setWrapUpNote('')
      setConfirmClockOut(false)
      setPendingGeoForClockOut(null)
      setStep('done')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clock-out failed.')
    } finally {
      setBusy(false)
    }
  }

  async function handleRemoteCheckInOrOut() {
    if (!actingMember) return
    const wsId = activeWorkspace?.id ?? 'remote'
    const wsName = activeWorkspace?.name ?? 'Remote (No Site)'
    setError(null)
    if (intent === 'clock_in') {
      const win = getWindowStatus()
      if (!win.allowed) {
        setError(win.reason ?? 'Outside attendance window.')
        return
      }
      if (shiftIntent.trim().length < 5) {
        setError('Enter your Shift Kickoff Intent (what tasks/goals you are tackling today).')
        return
      }
    } else {
      if (wrapUpNote.trim().length < 5) {
        setError('Enter a brief Shift Wrap-Up note before clocking out.')
        return
      }
      setConfirmClockOut(true)
      return
    }

    setBusy(true)
    try {
      const nowIso = new Date().toISOString()
      const win = getWindowStatus()
      const sessionId = `att_${Date.now().toString(36)}`
        await createAttendanceSession({
          id: sessionId,
          orgId: org?.id ?? actingMember.orgId,
          employeeId: actingMember.id,
          workspaceId: wsId,
          shiftId: todayShift?.id,
          status: 'checked_in',
          clockInAt: nowIso,
          breakMinutes: 0,
          verificationMethod: 'remote_checkin',
          workMode: 'remote',
          shiftIntent: shiftIntent.trim(),
          dayClassification: win.isHalfDay ? 'half_day' : 'full_day',
        })
        await recordAttendanceEvent({
          sessionId,
          employeeId: actingMember.id,
          workspaceId: wsId,
          eventType: 'clock_in',
          reason: `Remote kickoff: ${shiftIntent.trim()}`,
          serverTimestampIso: nowIso,
        })
        setLastReceipt({
          eventId: sessionId.slice(0, 8).toUpperCase(),
          site: wsName,
        issuer: 'Remote Kickoff',
        distance: 'Remote',
        timestamp: formatClock(nowIso),
        intent: 'clock_in',
      })
      setShiftIntent('')
      setStep('done')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Remote check-in failed.')
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleBreak() {
    if (!actingMember || !activeSession || !activeWorkspace) return
    setBusy(true)
    try {
      const nowIso = new Date().toISOString()
      if (activeSession.status === 'checked_in') {
        await updateAttendanceSession(activeSession.id, {
          status: 'on_break',
          breakStartedAt: nowIso,
        })
        await recordAttendanceEvent({
          sessionId: activeSession.id,
          employeeId: actingMember.id,
          workspaceId: activeWorkspace.id,
          eventType: 'break_start',
          serverTimestampIso: nowIso,
        })
      } else if (activeSession.status === 'on_break') {
        const startedMs = activeSession.breakStartedAt ? new Date(activeSession.breakStartedAt).getTime() : Date.now()
        const extraMins = Math.max(1, Math.round((Date.now() - startedMs) / 60000))
        await updateAttendanceSession(activeSession.id, {
          status: 'checked_in',
          breakMinutes: (activeSession.breakMinutes || 0) + extraMins,
        })
        await recordAttendanceEvent({
          sessionId: activeSession.id,
          employeeId: actingMember.id,
          workspaceId: activeWorkspace.id,
          eventType: 'break_end',
          serverTimestampIso: nowIso,
        })
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleCorrectionRequest(e: React.FormEvent) {
    e.preventDefault()
    if (!actingMember || !activeWorkspace || !correctionReason.trim()) return
    setBusy(true)
    try {
      await recordAttendanceEvent({
        sessionId: activeSession?.id,
        employeeId: actingMember.id,
        workspaceId: activeWorkspace.id,
        eventType: 'correction_requested',
        reason: correctionReason.trim(),
      })
      setCorrectionReason('')
      setCorrectionSent(true)
    } finally {
      setBusy(false)
    }
  }

  function resetFlow() {
    setPin('')
    setStep('location')
    setChallengeId(null)
    setError(null)
    setAttemptsLeft(3)
    setLockedLeft(0)
  }

  if (!actingMember) return null

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Attendance"
        title={activeSession ? 'Active Shift & Check-out' : 'Check in'}
        meta={`${today} · ${activeWorkspace?.name ?? 'No workspace'} · ${todayShift ? `${todayShift.startTime}–${todayShift.endTime}` : 'Unscheduled'}`}
        actions={
          <Tag tone={activeSession ? (activeSession.status === 'on_break' ? 'amber' : 'green') : 'orange'}>
            <StatusDot tone={activeSession ? (activeSession.status === 'on_break' ? 'amber' : 'green') : 'orange'} pulse />
            {activeSession ? (activeSession.status === 'on_break' ? 'On break' : 'Checked in') : 'Ready to check in'}
          </Tag>
        }
      />

      {activeSession && pendingPing && (
        <div className="border-2 border-orange bg-orange/10 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
              <BellRing className="size-4 text-orange animate-bounce" />
              Manager Productivity Check ({(activeSession.productivityPings?.length ?? 1)}/3)
            </div>
            <span className="font-mono text-[12px] font-bold text-orange">
              {(() => {
                const secs = Math.max(0, Math.floor((new Date(pendingPing.expiresAt).getTime() - nowTick) / 1000))
                return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} left`
              })()}
            </span>
          </div>
          <p className="text-[12px] text-ink-2">
            Confirm you are actively working before the 5-minute timer expires to avoid being flagged as unpresent.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={pingNote}
              onChange={(e) => setPingNote(e.target.value)}
              placeholder="Optional quick update (e.g. Finishing bay prep)…"
              className="min-h-[38px] flex-1 min-w-[200px] border border-rule bg-paper px-3 text-[12px] text-ink"
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  const res = await answerProductivityPing(activeSession.id, pendingPing.id, pingNote)
                  if (res.ok) setPingNote('')
                  else setError(res.error ?? 'Ping expired')
                } finally {
                  setBusy(false)
                }
              }}
              className="min-h-[38px] bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-green disabled:opacity-50"
            >
              Confirm I&apos;m Working
            </button>
          </div>
        </div>
      )}

      {activeSession && step === 'location' && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-green/30 bg-green/5 px-4 py-3">
          <div className="text-[13px] text-ink">
            <span className="font-semibold">Shift in progress</span> · Clocked in at{' '}
            <span className="font-mono">{formatClock(activeSession.clockInAt)}</span> · Break used:{' '}
            <span className="font-mono">{activeSession.breakMinutes}m</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggleBreak()}
              className="inline-flex min-h-[38px] items-center gap-1.5 border border-rule-2 bg-white px-3 text-[12px] font-medium text-ink hover:border-ink disabled:opacity-50"
            >
              <Coffee className="size-3.5 text-amber" />
              {activeSession.status === 'on_break' ? 'End break' : 'Start break'}
            </button>
          </div>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_336px]">
        <div className="docket overflow-hidden">
          <div className="grid grid-cols-3 divide-x divide-rule border-b border-rule bg-paper-2">
            {STEPS.map((s, i) => {
              const active = s.id === step
              const done = stepIndex > i
              return (
                <div key={s.id} className="flex items-center gap-2 px-3 py-2.5">
                  <span
                    className={cn(
                      'flex size-5 items-center justify-center border font-mono text-[9px]',
                      done
                        ? 'border-green bg-green text-white'
                        : active
                          ? 'border-orange bg-orange text-white'
                          : 'border-rule-2 bg-white text-muted',
                    )}
                  >
                    {done ? <Check className="size-3" /> : s.n}
                  </span>
                  <span
                    className={cn(
                      'font-mono text-[10px] uppercase tracking-[0.1em]',
                      active || done ? 'text-ink' : 'text-muted',
                    )}
                  >
                    {s.label}
                  </span>
                </div>
              )
            })}
          </div>

          <div className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center bg-ink font-mono text-[11px] text-paper">
                  {getInitials(actingMember.displayName)}
                </div>
                <div>
                  <div className="font-display text-sm font-bold">{actingMember.displayName}</div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                    {actingMember.title}
                  </div>
                </div>
              </div>
              {assignedWorkspaces.length > 1 ? (
                <select
                  aria-label="Select workspace"
                  value={activeWorkspace?.id ?? ''}
                  onChange={(e) => setSelectedWorkspaceId(e.target.value)}
                  className="border border-rule bg-paper px-2.5 py-1.5 font-mono text-[11px] text-ink"
                >
                  {assignedWorkspaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.code})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="text-right">
                  <div className="mono-label !text-[9px]">Site</div>
                  <div className="font-mono text-[11px] text-ink">{activeWorkspace?.name ?? '—'}</div>
                </div>
              )}
            </div>

            {step === 'location' && (
              <div className="mt-5">
                {!activeSession && memberWorkMode === 'hybrid' && (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border border-rule bg-paper-2 px-3 py-2">
                    <div>
                      <span className="mono-label block">Hybrid Mode · Today&apos;s Location</span>
                      <span className="font-mono text-[10px] text-muted">{hybridEligibility.label}</span>
                    </div>
                    <div className="inline-flex border border-rule bg-paper">
                      <button
                        type="button"
                        onClick={() => setHybridChoice('onsite')}
                        className={cn(
                          'px-3 py-1 font-mono text-[10px] uppercase',
                          hybridChoice === 'onsite' || !hybridEligibility.canRemoteToday
                            ? 'bg-ink text-paper'
                            : 'text-muted hover:text-ink',
                        )}
                      >
                        On-Site (Geofence)
                      </button>
                      <button
                        type="button"
                        disabled={!hybridEligibility.canRemoteToday}
                        onClick={() => setHybridChoice('remote')}
                        className={cn(
                          'border-l border-rule px-3 py-1 font-mono text-[10px] uppercase disabled:opacity-40',
                          hybridChoice === 'remote' && hybridEligibility.canRemoteToday
                            ? 'bg-ink text-paper'
                            : 'text-muted hover:text-ink',
                        )}
                      >
                        Remote (WFH)
                      </button>
                    </div>
                  </div>
                )}

                {effectiveWorkMode === 'remote' ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="mono-label">
                        {intent === 'clock_in' ? 'Remote Shift Kickoff' : 'Remote Shift Wrap-Up'}
                      </span>
                      <span className="font-mono text-[10px] text-green">No Geofence Required</span>
                    </div>

                    {intent === 'clock_in' ? (
                      <div className="space-y-2 border border-rule bg-paper-2 p-3">
                        <label className="mono-label block" htmlFor="remote-intent">
                          What are your 1–3 focus goals for this shift?
                        </label>
                        <textarea
                          id="remote-intent"
                          rows={3}
                          value={shiftIntent}
                          onChange={(e) => setShiftIntent(e.target.value)}
                          placeholder="e.g. 1) Complete Q4 onboarding audit, 2) Clear 12 support tickets…"
                          className="w-full border border-rule bg-paper p-2.5 text-[13px] text-ink"
                        />
                        {actingMember?.halfDayCutoff && (
                          <div className="font-mono text-[10px] text-muted">
                            Half-day cutoff: {actingMember.halfDayCutoff}
                            {actingMember.compulsoryPeriodStart && actingMember.compulsoryPeriodEnd
                              ? ` · Core hours: ${actingMember.compulsoryPeriodStart}–${actingMember.compulsoryPeriodEnd}`
                              : ''}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2 border border-rule bg-paper-2 p-3">
                        {activeSession?.shiftIntent && (
                          <div className="border-b border-rule pb-2 text-[12px] text-muted">
                            <span className="mono-label">Kickoff Goal:</span> {activeSession.shiftIntent}
                          </div>
                        )}
                        <label className="mono-label block" htmlFor="remote-wrapup">
                          Shift Wrap-Up Proof (completed work / links / blockers)
                        </label>
                        <textarea
                          id="remote-wrapup"
                          rows={3}
                          value={wrapUpNote}
                          onChange={(e) => setWrapUpNote(e.target.value)}
                          placeholder="Summarize what you completed this shift before clocking out…"
                          className="w-full border border-rule bg-paper p-2.5 text-[13px] text-ink"
                        />
                      </div>
                    )}

                    {error && (
                      <p className="border border-red/30 bg-red/5 px-3 py-2 text-[12px] text-red">{error}</p>
                    )}

                    {confirmClockOut ? (
                      <div className="border-2 border-orange bg-orange/5 p-4 space-y-3">
                        <div className="text-[13px] font-semibold text-ink">
                          Are you sure you want to clock out?
                        </div>
                        <p className="text-[12px] text-ink-2">
                          This will end your active shift at {activeWorkspace?.name} (no Manager PIN required).
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void finalizeClockOut()}
                            className="inline-flex h-10 items-center justify-center gap-2 bg-ink px-5 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
                          >
                            {busy ? 'Clocking out…' : 'Clock out'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmClockOut(false)}
                            className="inline-flex h-10 items-center justify-center border border-rule bg-paper px-4 font-mono text-[10px] uppercase text-muted hover:text-ink"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || (memberWorkMode !== 'remote' && !activeWorkspace)}
                        onClick={() => void handleRemoteCheckInOrOut()}
                        className="inline-flex h-11 w-full items-center justify-center gap-2 bg-ink text-sm font-medium text-paper transition-colors hover:bg-orange disabled:opacity-50"
                      >
                        {busy
                          ? 'Submitting…'
                          : intent === 'clock_in'
                            ? 'Submit Kickoff & Clock In (Remote)'
                            : 'Submit Wrap-Up & Clock Out'}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-medium text-ink">Check location</span>
                      <span className="text-[11px] text-muted">Read once</span>
                    </div>
                <div className="mt-2.5">
                  <GeofenceMapView
                    workspaceName={activeWorkspace?.name ?? 'Workspace'}
                    zones={activeWorkspace?.geofences ?? []}
                    userPoint={
                      coords && geoResult
                        ? {
                            lat: coords.lat,
                            lng: coords.lng,
                            inside: geoResult.inside,
                            label: `${actingMember?.displayName ?? 'You'} (${Math.round(geoResult.distanceMeters)}m)`,
                          }
                        : null
                    }
                    heightClass="h-56"
                  />
                </div>
                <div className="mt-4 border border-rule bg-paper-2 p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-[13px] text-ink-2">
                      <MapPin className={cn('size-4', geoResult?.inside === false ? 'text-red' : 'text-green')} />
                      {geoResult
                        ? geoResult.offsite
                          ? `Off-site request to ${activeWorkspace?.name}`
                          : geoResult.inside
                            ? `Inside ${activeWorkspace?.name}`
                            : `Outside ${activeWorkspace?.name}`
                        : `Ready to read GPS for ${activeWorkspace?.name ?? 'site'}`}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                      {intent === 'clock_in' ? 'Clock in' : 'Clock out'}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-muted">
                    {intent === 'clock_out'
                      ? 'We confirm your location, then clock you out. No manager code needed.'
                      : 'Your manager gets a one-time code once you are inside the site.'}
                  </div>
                </div>

                {error && (
                  <p className="mt-3 border border-red/30 bg-red/5 px-3 py-2 text-[12px] text-red">{error}</p>
                )}

                {confirmClockOut ? (
                  <div className="mt-4 border-2 border-orange bg-orange/5 p-4 space-y-3">
                    <div className="text-[13px] font-semibold text-ink">
                      Are you sure you want to clock out?
                    </div>
                    <p className="text-[12px] text-ink-2">
                      Location verified ({Math.round(pendingGeoForClockOut?.distanceMeters ?? 0)} m). This ends your shift at {activeWorkspace?.name}.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void finalizeClockOut()}
                        className="inline-flex h-10 items-center justify-center gap-2 bg-ink px-5 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
                      >
                        {busy ? 'Clocking out…' : 'Clock out'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setConfirmClockOut(false)
                          setPendingGeoForClockOut(null)
                        }}
                        className="inline-flex h-10 items-center justify-center border border-rule bg-paper px-4 font-mono text-[10px] uppercase text-muted hover:text-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy || !activeWorkspace}
                    onClick={() => void handleVerifyLocationAndRequestKey()}
                    className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 bg-ink text-sm font-medium text-paper transition-colors hover:bg-orange disabled:opacity-50"
                  >
                    {busy ? (
                      <>
                        <RefreshCw className="size-4 animate-spin" /> Checking location…
                      </>
                    ) : (
                      <>
                        {intent === 'clock_out' ? 'Clock out' : 'Check in at this site'}{' '}
                        <ArrowRight className="size-4" />
                      </>
                    )}
                  </button>
                )}

                {canRequestOffsite && !confirmClockOut && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleVerifyLocationAndRequestKey(true)}
                    className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 border border-rule bg-paper text-[13px] font-medium text-ink transition-colors hover:border-orange hover:text-orange disabled:opacity-50"
                  >
                    {busy ? 'Submitting…' : 'Request off-site check-in (supervisor approval)'}
                  </button>
                )}
                  </>
                )}
              </div>
            )}

            {step === 'pin' && (
              <div className="mx-auto mt-5 max-w-[380px]">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-ink">Enter manager code</span>
                  <span className="text-[11px] text-muted">
                    {issuedExpiresAt ? `Expires ${formatClock(issuedExpiresAt)}` : 'Expires in 60s'}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-muted">
                  Ask <span className="font-medium text-ink">{primaryManager?.displayName ?? 'your manager'}</span> for
                  the 6-digit code.
                </p>
                {offsiteRequest && (
                  <p className="mt-1 border border-orange/40 bg-orange/5 px-2.5 py-1.5 font-mono text-[10px] text-orange">
                    Off-site request · your supervisor approves it by sharing this code
                  </p>
                )}

                <div className="mt-3">
                  <PinCells value={pin} />
                </div>

                <div className="mt-2 min-h-[18px]">
                  {error && (
                    <p className="font-mono text-[10px] text-red">
                      {error}
                      {lockedLeft > 0 && ` (${lockedLeft}s)`}
                    </p>
                  )}
                </div>

                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      disabled={lockedLeft > 0 || busy}
                      onClick={() => press(d)}
                      className="h-11 border border-rule bg-white font-mono text-lg text-ink transition-colors hover:bg-paper-2 active:translate-y-px disabled:opacity-50"
                    >
                      {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={lockedLeft > 0 || busy}
                    onClick={() => setPin('')}
                    className="h-11 border border-rule bg-paper-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted transition-colors hover:text-ink active:translate-y-px"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={lockedLeft > 0 || busy}
                    onClick={() => press('0')}
                    className="h-11 border border-rule bg-white font-mono text-lg text-ink transition-colors hover:bg-paper-2 active:translate-y-px"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    disabled={lockedLeft > 0 || busy}
                    onClick={backspace}
                    aria-label="Delete digit"
                    className="flex h-11 items-center justify-center border border-rule bg-white text-ink transition-colors hover:bg-paper-2 active:translate-y-px"
                  >
                    <Delete className="size-4" />
                  </button>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={resetFlow}
                    className="inline-flex h-11 items-center gap-1.5 border border-rule-2 bg-white px-4 text-sm font-medium text-ink transition-colors hover:border-ink"
                  >
                    <ArrowLeft className="size-4" /> Back
                  </button>
                  <button
                    type="button"
                    onClick={() => void verifyPin()}
                    disabled={pin.length < 6 || lockedLeft > 0 || busy}
                    className={cn(
                      'inline-flex h-11 flex-1 items-center justify-center gap-2 text-sm font-medium transition-colors',
                      pin.length === 6 && lockedLeft === 0 && !busy
                        ? 'bg-ink text-paper hover:bg-orange'
                        : 'cursor-not-allowed bg-paper-3 text-muted',
                    )}
                  >
                    {busy ? 'Verifying…' : intent === 'clock_in' ? 'Confirm check-in' : 'Confirm check-out'}
                    {intent === 'clock_in' ? <ArrowRight className="size-4" /> : <LogOut className="size-4" />}
                  </button>
                </div>
                <p className="mt-2 text-center text-[11px] text-muted">Works once · expires in 60 seconds</p>
                {challengeId && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      await updateManagerKeyRequest(challengeId, { status: 'escalated' })
                      setError('Escalated to backup manager / admin review.')
                    }}
                    className="mt-3 w-full text-center text-[11px] text-orange hover:underline disabled:opacity-50"
                  >
                    No manager? Request backup
                  </button>
                )}
              </div>
            )}

            {step === 'done' && lastReceipt && (
              <div className="mt-5 flex flex-col items-center border border-green/30 bg-green/5 px-6 py-8 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-green text-white">
                  <Check className="size-6" />
                </div>
                <h2 className="mt-4 font-display text-xl font-extrabold">
                  {lastReceipt.intent === 'clock_in' ? 'Checked in' : 'Checked out'} at {lastReceipt.timestamp}
                </h2>
                <p className="mt-1 max-w-xs text-[13px] text-muted">
                  Verified by {lastReceipt.issuer} · location recorded once.
                </p>
                <div className="mt-4 grid w-full max-w-xs grid-cols-2 gap-px border border-rule bg-rule">
                  {[
                    ['Event', lastReceipt.eventId],
                    ['Site', lastReceipt.site],
                    ['Issuer', lastReceipt.issuer],
                    ['Location', lastReceipt.distance],
                  ].map(([k, v]) => (
                    <div key={k} className="bg-white px-3 py-2 text-left">
                      <div className="mono-label !text-[9px]">{k}</div>
                      <div className="font-mono text-[11px] text-ink">{v}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-5 flex gap-2">
                  <button
                    type="button"
                    onClick={resetFlow}
                    className="inline-flex h-10 items-center border border-rule-2 bg-white px-4 text-[13px] font-medium text-ink hover:border-ink"
                  >
                    Done
                  </button>
                  <Link
                    to="/app/home"
                    className="inline-flex h-10 items-center gap-1.5 bg-ink px-4 text-[13px] font-medium text-paper hover:bg-orange"
                  >
                    Today&apos;s tasks <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <SectionCard title="Shift details" bodyClassName="divide-y divide-rule">
            {[
              ['Site', activeWorkspace?.name ?? '—'],
              ['Role', actingMember.title],
              ['Shift', todayShift ? `${todayShift.startTime}–${todayShift.endTime}` : 'Unscheduled'],
              ['Break', todayShift ? `${todayShift.breakMinutes} min` : `${activeSession?.breakMinutes ?? 0} min used`],
              ['Supervisor', primaryManager?.displayName ?? '—'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between px-4 py-2.5">
                <span className="text-[12px] text-muted">{k}</span>
                <span className="text-[13px] text-ink">{v}</span>
              </div>
            ))}
          </SectionCard>

          <SectionCard title="Today" bodyClassName="p-4">
            {myAuditTrail.length === 0 ? (
              <p className="text-[12px] text-muted">Nothing yet.</p>
            ) : (
              <ol className="space-y-3">
                {myAuditTrail.map((evt, i) => (
                  <li key={evt.id} className="flex gap-3">
                    <span
                      className={cn('mt-1 size-1.5 shrink-0 rounded-full', i === 0 ? 'bg-orange' : 'bg-rule-2')}
                    />
                    <div>
                      <div className="font-mono text-[10px] text-muted">{formatClock(evt.serverTimestampIso)}</div>
                      <div className="text-[12px] text-ink-2 capitalize">
                        {evt.eventType.replace(/_/g, ' ')}
                        {typeof evt.distanceMeters === 'number' ? ` · ${Math.round(evt.distanceMeters)} m` : ''}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </SectionCard>

          <SectionCard title="Request a correction" bodyClassName="p-4">
            <form onSubmit={(e) => void handleCorrectionRequest(e)} className="space-y-2.5">
              <textarea
                rows={2}
                value={correctionReason}
                onChange={(e) => {
                  setCorrectionReason(e.target.value)
                  setCorrectionSent(false)
                }}
                placeholder="What happened?"
                className="w-full border border-rule bg-paper p-2.5 text-[12px] text-ink"
              />
              {correctionSent && (
                <p className="font-mono text-[10px] text-green">Correction request sent to manager.</p>
              )}
              <button
                type="submit"
                disabled={busy || !correctionReason.trim()}
                className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 border border-rule-2 bg-white px-3 font-mono text-[10px] uppercase tracking-[0.1em] text-ink hover:border-ink disabled:opacity-50"
              >
                <AlertTriangle className="size-3 text-amber" /> Request correction
              </button>
            </form>
          </SectionCard>

          <p className="px-1 text-[11px] leading-relaxed text-muted">
            Location is read once when you check in or out. No background tracking.
          </p>
        </div>
      </div>
    </div>
  )
}
