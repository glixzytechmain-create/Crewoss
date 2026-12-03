import { useMemo, useState } from 'react'
import { AlertTriangle, ExternalLink, Eye, Flag, MapPin, Plus, Power, Search, ShieldAlert, Siren, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import { getAuthHeader } from '@/lib/firebase'
import type { IncidentReport, OrgRole, Workspace, WorkstationResource } from '@/types/crewos'

export default function EmployeeWorkstation() {
  const {
    actingMember,
    isAdmin,
    hasPerk,
    workspaces,
    attendanceSessions,
    resources,
    incidents,
    members,
    createResource,
    toggleResourceActive,
    reportBrokenResource,
    updateWorkspaceDna,
    submitIncident,
  } = useCrewOS()
  const [confirmSos, setConfirmSos] = useState(false)
  const [incCategory, setIncCategory] = useState<IncidentReport['category']>('hazard')
  const [incSeverity, setIncSeverity] = useState<IncidentReport['severity']>('medium')
  const [incTitle, setIncTitle] = useState('')
  const [incDesc, setIncDesc] = useState('')
  const [submittingInc, setSubmittingInc] = useState(false)
  const [kbQuestion, setKbQuestion] = useState('')
  const [kbBusy, setKbBusy] = useState(false)
  const [kbAnswer, setKbAnswer] = useState<{
    answer: string
    supported: boolean
    citations: Array<{ id: string; title: string; collectionName: string }>
  } | null>(null)
  const [reportedId, setReportedId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [collectionFilter, setCollectionFilter] = useState('all')
  const [previewRole, setPreviewRole] = useState<'actual' | OrgRole>('actual')
  const [showAdd, setShowAdd] = useState(false)
  const [resTitle, setResTitle] = useState('')
  const [resType, setResType] = useState<WorkstationResource['resourceType']>('sop')
  const [resDest, setResDest] = useState('')
  const [resCollection, setResCollection] = useState('Operations')
  const [resScope, setResScope] = useState<WorkstationResource['visibilityScope']>('org')
  const [savingRes, setSavingRes] = useState(false)

  const activeWorkspace = useMemo(() => {
    if (!actingMember) return workspaces[0]
    return workspaces.find((w) => actingMember.workspaceIds.includes(w.id)) ?? workspaces[0]
  }, [actingMember, workspaces])

  const lastAttendedWorkspace = useMemo(() => {
    if (!actingMember) return activeWorkspace
    const latest = [...attendanceSessions]
      .filter((s) => s.employeeId === actingMember.id)
      .sort((a, b) => new Date(b.clockInAt).getTime() - new Date(a.clockInAt).getTime())[0]
    if (!latest) return activeWorkspace
    return workspaces.find((w) => w.id === latest.workspaceId) ?? activeWorkspace
  }, [actingMember, attendanceSessions, workspaces, activeWorkspace])

  const hasRecordedAttendance = useMemo(
    () => Boolean(actingMember && attendanceSessions.some((s) => s.employeeId === actingMember.id)),
    [actingMember, attendanceSessions],
  )

  const supervisor = useMemo(() => {
    if (!actingMember) return undefined
    return (
      members.find((m) => m.id === actingMember.primaryManagerId) ??
      members.find((m) => m.role === 'manager' || m.role === 'owner')
    )
  }, [actingMember, members])

  const canManageHub = isAdmin || actingMember?.role === 'manager' || hasPerk('manage_hub')
  const effectiveRole = previewRole === 'actual' ? actingMember?.role : previewRole

  const collections = useMemo(() => {
    const set = new Set(resources.map((r) => r.collectionName || 'General'))
    return ['all', ...Array.from(set)]
  }, [resources])

  const visibleResources = useMemo(() => {
    if (!actingMember) return []
    const q = search.trim().toLowerCase()
    const todayIso = new Date().toISOString().slice(0, 10)
    return resources.filter((r) => {
      if (!r.active && !canManageHub) return false
      if (!canManageHub && r.expiresAt && r.expiresAt < todayIso) return false
      if (collectionFilter !== 'all' && (r.collectionName || 'General') !== collectionFilter) return false
      if (q && !r.title.toLowerCase().includes(q) && !(r.description ?? '').toLowerCase().includes(q)) return false
      if (r.visibilityScope === 'org') return true
      if (r.visibilityScope === 'workspace') {
        return r.visibilityTargets.some((id) => actingMember.workspaceIds.includes(id))
      }
      if (r.visibilityScope === 'team') {
        return r.visibilityTargets.some((id) => actingMember.teamIds.includes(id))
      }
      if (r.visibilityScope === 'role') {
        return !!effectiveRole && r.visibilityTargets.includes(effectiveRole)
      }
      return true
    })
  }, [actingMember, resources, canManageHub, collectionFilter, search, effectiveRole])

  const handleReportBroken = async (id: string) => {
    await reportBrokenResource(id)
    setReportedId(id)
  }

  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resTitle.trim() || !resDest.trim()) return
    setSavingRes(true)
    try {
      await createResource({
        title: resTitle.trim(),
        resourceType: resType,
        destination: resDest.trim(),
        collectionName: resCollection.trim() || 'General',
        visibilityScope: resScope,
        visibilityTargets: resScope === 'workspace' && activeWorkspace ? [activeWorkspace.id] : [],
        pinned: false,
        active: true,
      })
      setResTitle('')
      setResDest('')
      setShowAdd(false)
    } finally {
      setSavingRes(false)
    }
  }

  if (!actingMember) return null

  const mapWorkspace = lastAttendedWorkspace ?? activeWorkspace
  const primaryZone = mapWorkspace?.geofences?.find((g) => g.active) ?? mapWorkspace?.geofences?.[0]
  const osmEmbedUrl = useMemo(() => {
    if (!primaryZone) return null
    const radius = Math.max(40, primaryZone.radiusMeters || 100)
    const latPad = (radius * 1.9) / 111_320
    const cosLat = Math.max(0.2, Math.cos((primaryZone.centerLat * Math.PI) / 180))
    const lngPad = (radius * 1.9) / (111_320 * cosLat)
    const minLng = (primaryZone.centerLng - lngPad).toFixed(6)
    const minLat = (primaryZone.centerLat - latPad).toFixed(6)
    const maxLng = (primaryZone.centerLng + lngPad).toFixed(6)
    const maxLat = (primaryZone.centerLat + latPad).toFixed(6)
    return `https://www.openstreetmap.org/export/embed.html?bbox=${minLng}%2C${minLat}%2C${maxLng}%2C${maxLat}&layer=mapnik&marker=${primaryZone.centerLat.toFixed(6)}%2C${primaryZone.centerLng.toFixed(6)}`
  }, [primaryZone])

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Employee"
        title="Workstation"
        meta={activeWorkspace ? `${activeWorkspace.name} · ${activeWorkspace.code}` : 'No workspace assigned'}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard title="Active site perimeter" eyebrow="Geofence">
          {activeWorkspace ? (
            <div className="space-y-3 text-[14px]">
              <div className="flex items-center justify-between border-b border-rule pb-2">
                <span className="text-muted">Address</span>
                <span className="font-medium text-ink">{activeWorkspace.address || '—'}</span>
              </div>
              <div className="flex items-center justify-between border-b border-rule pb-2">
                <span className="text-muted">Geofence radius</span>
                <Tag tone="green">
                  <MapPin className="size-3" /> {primaryZone ? `${primaryZone.radiusMeters}m` : 'Not set'}
                </Tag>
              </div>
              <div className="flex items-center justify-between border-b border-rule pb-2">
                <span className="text-muted">Coordinates</span>
                <span className="font-mono text-[12px] text-ink">
                  {primaryZone ? `${primaryZone.centerLat.toFixed(4)}, ${primaryZone.centerLng.toFixed(4)}` : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Operating hours</span>
                <span className="font-mono text-[12px] text-ink">{activeWorkspace.operatingHours || 'Standard'}</span>
              </div>
              {primaryZone && osmEmbedUrl && (
                <div className="mt-2 overflow-hidden border border-rule bg-paper">
                  <div className="flex items-center justify-between border-b border-rule bg-paper-2 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-2">
                    <span>
                      {hasRecordedAttendance ? 'Last attendance site' : 'Assigned site'}: {mapWorkspace?.name}
                    </span>
                    <span className="text-green">{primaryZone.radiusMeters}m perimeter</span>
                  </div>
                  <iframe
                    title={`Map of ${mapWorkspace?.name ?? 'workspace'}`}
                    src={osmEmbedUrl}
                    className="h-[220px] w-full border-0"
                    loading="lazy"
                  />
                </div>
              )}
            </div>
          ) : (
            <p className="text-[13px] text-muted">No workspace assigned to your profile yet.</p>
          )}
        </SectionCard>

        <SectionCard title="Site safety & emergency" eyebrow="Protocols">
          <div className="space-y-3 text-[13px] text-ink-2">
            <div className="flex items-start gap-2.5 border border-rule bg-paper p-3">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-orange" />
              <div>
                <div className="font-medium text-ink">Emergency &amp; site protocol</div>
                <p className="text-muted">
                  {activeWorkspace?.emergencyInfo ||
                    'Follow posted site safety SOPs and check in with your supervisor for hazards.'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between border-b border-rule pb-2">
              <span className="text-muted">Site Supervisor</span>
              <span className="font-medium text-ink">
                {supervisor ? `${supervisor.displayName}${supervisor.whatsappPhone ? ` · ${supervisor.whatsappPhone}` : ''}` : 'Unassigned'}
              </span>
            </div>
            {activeWorkspace && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-2">
                <span className="text-muted">Workspace DNA status</span>
                <div className="flex items-center gap-2">
                  <Tag
                    tone={
                      activeWorkspace.operationalStatus === 'closed'
                        ? 'red'
                        : activeWorkspace.operationalStatus === 'restricted' ||
                            activeWorkspace.operationalStatus === 'maintenance'
                          ? 'amber'
                          : 'green'
                    }
                  >
                    {activeWorkspace.operationalStatus || 'normal'}
                  </Tag>
                  {canManageHub && (
                    <select
                      aria-label="Workspace operational status"
                      value={activeWorkspace.operationalStatus || 'normal'}
                      onChange={(e) =>
                        void updateWorkspaceDna(activeWorkspace.id, {
                          operationalStatus: e.target.value as Workspace['operationalStatus'],
                        })
                      }
                      className="border border-rule bg-paper px-2 py-1 font-mono text-[10px] text-ink"
                    >
                      <option value="normal">normal</option>
                      <option value="restricted">restricted</option>
                      <option value="maintenance">maintenance</option>
                      <option value="closed">closed</option>
                    </select>
                  )}
                </div>
              </div>
            )}
            <div className="border border-red/30 bg-red/5 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-red">
                  <Siren className="size-3.5" /> Urgent Assistance (SOS)
                </span>
                {!confirmSos ? (
                  <button
                    type="button"
                    disabled={!activeWorkspace}
                    onClick={() => setConfirmSos(true)}
                    className="bg-red px-3 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-white hover:bg-red/90"
                  >
                    Trigger SOS
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmSos(false)}
                      className="border border-rule bg-white px-2.5 py-1 font-mono text-[10px] uppercase text-muted"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={submittingInc || !activeWorkspace}
                      onClick={async () => {
                        if (!activeWorkspace) return
                        setSubmittingInc(true)
                        const res = await submitIncident({
                          workspaceId: activeWorkspace.id,
                          category: 'sos_urgent',
                          severity: 'critical',
                          title: `Urgent SOS at ${activeWorkspace.name}`,
                          description: `Triggered by ${actingMember.displayName} from Workstation Hub.`,
                        })
                        setSubmittingInc(false)
                        setConfirmSos(false)
                        if (res.ok) toast.error('SOS alert sent to site responders')
                      }}
                      className="bg-red px-3 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-white"
                    >
                      Confirm SOS
                    </button>
                  </div>
                )}
              </div>
              <p className="text-[11px] text-muted">
                Notifies site managers and safety officers immediately. For life-threatening emergencies, call local
                emergency services first.
              </p>
            </div>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Incident & Hazard Center" eyebrow="Structured safety reporting">
        <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!activeWorkspace || !incTitle.trim() || !incDesc.trim()) return
              setSubmittingInc(true)
              const res = await submitIncident({
                workspaceId: activeWorkspace.id,
                category: incCategory,
                severity: incSeverity,
                title: incTitle.trim(),
                description: incDesc.trim(),
              })
              setSubmittingInc(false)
              if (res.ok) {
                toast.success('Incident report submitted')
                setIncTitle('')
                setIncDesc('')
              }
            }}
            className="space-y-2.5"
          >
            <div className="grid grid-cols-2 gap-2">
              <select
                value={incCategory}
                onChange={(e) => setIncCategory(e.target.value as IncidentReport['category'])}
                className="min-h-[38px] border border-rule bg-paper px-2.5 text-[13px] text-ink"
              >
                <option value="hazard">Hazard</option>
                <option value="equipment">Equipment</option>
                <option value="security">Security</option>
                <option value="other">Other</option>
              </select>
              <select
                value={incSeverity}
                onChange={(e) => setIncSeverity(e.target.value as IncidentReport['severity'])}
                className="min-h-[38px] border border-rule bg-paper px-2.5 text-[13px] text-ink"
              >
                <option value="low">Low severity</option>
                <option value="medium">Medium severity</option>
                <option value="high">High severity</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <input
              type="text"
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              placeholder="Incident summary (e.g. Wet floor in Bay 2)"
              className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
            />
            <textarea
              rows={2}
              value={incDesc}
              onChange={(e) => setIncDesc(e.target.value)}
              placeholder="Location details and immediate risk…"
              className="w-full border border-rule bg-paper p-2.5 text-[13px] text-ink"
            />
            <button
              type="submit"
              disabled={submittingInc || !activeWorkspace || !incTitle.trim() || !incDesc.trim()}
              className="inline-flex min-h-[38px] items-center gap-1.5 bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
            >
              <AlertTriangle className="size-3.5" /> Submit report
            </button>
          </form>

          <div>
            <div className="mono-label mb-2">Recent reports ({incidents.length})</div>
            {incidents.length === 0 ? (
              <p className="py-4 text-[13px] text-muted">No incidents reported.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {incidents.slice(0, 5).map((inc) => (
                  <li key={inc.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-ink">{inc.title}</div>
                      <div className="font-mono text-[10px] uppercase text-muted">
                        {inc.category.replace('_', ' ')} · {inc.severity}
                      </div>
                    </div>
                    <Tag tone={inc.status === 'resolved' || inc.status === 'closed' ? 'green' : 'amber'}>
                      {inc.status}
                    </Tag>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Workstation Hub"
        eyebrow="SOPs, links & forms"
        action={
          canManageHub ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase text-muted">
                <Eye className="size-3" />
                <select
                  aria-label="Preview role"
                  value={previewRole}
                  onChange={(e) => setPreviewRole(e.target.value as 'actual' | OrgRole)}
                  className="border border-rule bg-paper px-2 py-1 text-[10px] uppercase text-ink"
                >
                  <option value="actual">My view</option>
                  <option value="employee">Preview: Employee</option>
                  <option value="manager">Preview: Manager</option>
                </select>
              </label>
              <button
                type="button"
                onClick={() => setShowAdd((v) => !v)}
                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] text-orange hover:underline"
              >
                <Plus className="size-3" /> Add resource
              </button>
            </div>
          ) : undefined
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SOPs, links, forms…"
              className="min-h-[36px] w-full border border-rule bg-paper pl-8 pr-3 text-[12px] text-ink"
            />
          </div>
          <select
            aria-label="Filter collection"
            value={collectionFilter}
            onChange={(e) => setCollectionFilter(e.target.value)}
            className="min-h-[36px] border border-rule bg-paper px-2.5 font-mono text-[11px] text-ink"
          >
            {collections.map((c) => (
              <option key={c} value={c}>
                {c === 'all' ? 'All collections' : c}
              </option>
            ))}
          </select>
        </div>

        {showAdd && canManageHub && (
          <form onSubmit={(e) => void handleCreateResource(e)} className="mb-4 grid gap-2.5 border border-rule bg-paper-2 p-3 sm:grid-cols-2 lg:grid-cols-6">
            <input
              type="text"
              value={resTitle}
              onChange={(e) => setResTitle(e.target.value)}
              placeholder="Title (e.g. Opening Checklist)"
              className="min-h-[38px] border border-rule bg-white px-2.5 text-[13px] text-ink"
            />
            <input
              type="text"
              value={resCollection}
              onChange={(e) => setResCollection(e.target.value)}
              placeholder="Collection (e.g. Safety)"
              className="min-h-[38px] border border-rule bg-white px-2.5 text-[13px] text-ink"
            />
            <select
              value={resType}
              onChange={(e) => setResType(e.target.value as WorkstationResource['resourceType'])}
              className="min-h-[38px] border border-rule bg-white px-2.5 text-[13px] text-ink"
            >
              <option value="sop">SOP</option>
              <option value="link">Link</option>
              <option value="form">Form</option>
              <option value="contact">Contact</option>
            </select>
            <input
              type="text"
              value={resDest}
              onChange={(e) => setResDest(e.target.value)}
              placeholder="URL or destination"
              className="min-h-[38px] border border-rule bg-white px-2.5 text-[13px] text-ink"
            />
            <select
              value={resScope}
              onChange={(e) => setResScope(e.target.value as WorkstationResource['visibilityScope'])}
              className="min-h-[38px] border border-rule bg-white px-2.5 text-[13px] text-ink"
            >
              <option value="org">Org-wide</option>
              <option value="workspace">Current Workspace</option>
            </select>
            <button
              type="submit"
              disabled={savingRes || !resTitle.trim() || !resDest.trim()}
              className="min-h-[38px] bg-ink px-3 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
            >
              {savingRes ? 'Saving…' : 'Publish'}
            </button>
          </form>
        )}
        {visibleResources.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">
            No workstation resources published for your role or site yet.
          </p>
        ) : (
          <ul className="divide-y divide-rule">
            {visibleResources.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-medium text-ink">{r.title}</span>
                    <Tag tone={r.pinned ? 'orange' : 'muted'}>{r.resourceType}</Tag>
                    {!r.active && <Tag tone="muted">Disabled</Tag>}
                    {r.expiresAt && <Tag tone="amber">Exp {r.expiresAt}</Tag>}
                    {r.brokenReported && <Tag tone="red">Broken reported</Tag>}
                  </div>
                  {r.description && <p className="mt-0.5 text-[12px] text-muted">{r.description}</p>}
                  <div className="mt-0.5 font-mono text-[10px] text-muted">{r.collectionName}</div>
                </div>
                <div className="flex items-center gap-2">
                  {canManageHub && (
                    <button
                      type="button"
                      onClick={() => void toggleResourceActive(r.id, !r.active)}
                      className="inline-flex min-h-[34px] items-center gap-1 border border-rule px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-muted hover:text-ink"
                    >
                      <Power className="size-3" /> {r.active ? 'Disable' : 'Enable'}
                    </button>
                  )}
                  {r.destination && (
                    <a
                      href={r.destination.startsWith('http') ? r.destination : '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1 border border-rule-2 bg-white px-3 font-mono text-[10px] uppercase tracking-[0.08em] text-ink hover:border-ink"
                    >
                      Open <ExternalLink className="size-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={r.brokenReported || reportedId === r.id}
                    onClick={() => void handleReportBroken(r.id)}
                    className="inline-flex min-h-[34px] items-center gap-1 border border-rule px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-muted hover:text-red disabled:opacity-50"
                  >
                    <Flag className="size-3" /> {r.brokenReported || reportedId === r.id ? 'Reported' : 'Flag'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="Knowledge Assistant" eyebrow="ACL-filtered SOP Q&A">
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (!kbQuestion.trim()) return
            setKbBusy(true)
            try {
              const headers = await getAuthHeader()
              const res = await fetch('/api/ai/knowledge-ask', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...headers },
                body: JSON.stringify({
                  question: kbQuestion.trim(),
                  resources: visibleResources.map((r) => ({
                    id: r.id,
                    title: r.title,
                    description: r.description,
                    resourceType: r.resourceType,
                    collectionName: r.collectionName,
                    destination: r.destination,
                  })),
                }),
              })
              const json = await res.json()
              setKbAnswer({
                answer: json.answer || 'No matching policy found.',
                supported: Boolean(json.supported),
                citations: Array.isArray(json.citations) ? json.citations : [],
              })
            } finally {
              setKbBusy(false)
            }
          }}
          className="flex flex-wrap gap-2"
        >
          <input
            type="text"
            value={kbQuestion}
            onChange={(e) => setKbQuestion(e.target.value)}
            placeholder="Ask about SOPs, forms, or safety links you have access to…"
            className="min-h-[40px] min-w-[200px] flex-1 border border-rule bg-paper px-3 text-[13px] text-ink"
          />
          <button
            type="submit"
            disabled={kbBusy || !kbQuestion.trim()}
            className="inline-flex min-h-[40px] items-center gap-1.5 bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
          >
            <Sparkles className="size-3.5" /> {kbBusy ? 'Searching…' : 'Ask Hub'}
          </button>
        </form>
        {kbAnswer && (
          <div className="mt-3 border border-rule bg-paper-2 p-3 space-y-2">
            <p className="text-[13px] text-ink-2">{kbAnswer.answer}</p>
            {kbAnswer.citations.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {kbAnswer.citations.map((c) => (
                  <Tag key={c.id} tone="green">
                    {c.title} ({c.collectionName})
                  </Tag>
                ))}
              </div>
            )}
          </div>
        )}
      </SectionCard>
    </div>
  )
}
