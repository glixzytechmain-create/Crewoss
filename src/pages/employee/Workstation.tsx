import { useMemo, useState } from 'react'
import { ExternalLink, Flag, MapPin, Plus, ShieldAlert } from 'lucide-react'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { GeofenceMap } from '@/components/product/GeofenceMap'
import { useCrewOS } from '@/context/CrewOSContext'
import type { WorkstationResource } from '@/types/crewos'

export default function EmployeeWorkstation() {
  const { actingMember, isAdmin, hasPerk, workspaces, resources, members, createResource, reportBrokenResource } =
    useCrewOS()
  const [reportedId, setReportedId] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [resTitle, setResTitle] = useState('')
  const [resType, setResType] = useState<WorkstationResource['resourceType']>('sop')
  const [resDest, setResDest] = useState('')
  const resCollection = 'Operations'
  const [resScope, setResScope] = useState<WorkstationResource['visibilityScope']>('org')
  const [savingRes, setSavingRes] = useState(false)

  const activeWorkspace = useMemo(() => {
    if (!actingMember) return workspaces[0]
    return workspaces.find((w) => actingMember.workspaceIds.includes(w.id)) ?? workspaces[0]
  }, [actingMember, workspaces])

  const supervisor = useMemo(() => {
    if (!actingMember) return undefined
    return (
      members.find((m) => m.id === actingMember.primaryManagerId) ??
      members.find((m) => m.role === 'manager' || m.role === 'owner')
    )
  }, [actingMember, members])

  const visibleResources = useMemo(() => {
    if (!actingMember) return []
    return resources.filter((r) => {
      if (!r.active) return false
      if (r.visibilityScope === 'org') return true
      if (r.visibilityScope === 'workspace') {
        return r.visibilityTargets.some((id) => actingMember.workspaceIds.includes(id))
      }
      if (r.visibilityScope === 'team') {
        return r.visibilityTargets.some((id) => actingMember.teamIds.includes(id))
      }
      if (r.visibilityScope === 'role') {
        return r.visibilityTargets.includes(actingMember.role)
      }
      return true
    })
  }, [actingMember, resources])

  const handleReportBroken = async (id: string) => {
    await reportBrokenResource(id)
    setReportedId(id)
  }

  const canManageHub = isAdmin || actingMember?.role === 'manager' || hasPerk('manage_hub')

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

  const primaryZone = activeWorkspace?.geofences?.[0]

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
              {primaryZone && (
                <GeofenceMap
                  state="inside"
                  distance={`${primaryZone.radiusMeters} m radius`}
                  site={activeWorkspace.name}
                  gateLabel={primaryZone.name || 'Site perimeter'}
                  className="mt-2 h-[155px]"
                />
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
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title="Workstation Hub"
        eyebrow="SOPs, links & forms"
        action={
          canManageHub ? (
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] text-orange hover:underline"
            >
              <Plus className="size-3" /> Add resource
            </button>
          ) : undefined
        }
      >
        {showAdd && canManageHub && (
          <form onSubmit={(e) => void handleCreateResource(e)} className="mb-4 grid gap-2.5 border border-rule bg-paper-2 p-3 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              value={resTitle}
              onChange={(e) => setResTitle(e.target.value)}
              placeholder="Title (e.g. Opening Checklist)"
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
                    {r.brokenReported && <Tag tone="red">Broken reported</Tag>}
                  </div>
                  {r.description && <p className="mt-0.5 text-[12px] text-muted">{r.description}</p>}
                  <div className="mt-0.5 font-mono text-[10px] text-muted">{r.collectionName}</div>
                </div>
                <div className="flex items-center gap-2">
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
    </div>
  )
}
