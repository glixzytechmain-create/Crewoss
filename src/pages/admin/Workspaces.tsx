import { useMemo, useState } from 'react'
import { MapPin, Pencil, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { WorkspaceLocationPicker, type WorkspaceLocationValue } from '@/components/WorkspaceLocationPicker'
import { useCrewOS } from '@/context/CrewOSContext'
import type { Workspace } from '@/types/crewos'

export default function AdminWorkspaces() {
  const { workspaces, members, attendanceSessions, createWorkspace, updateWorkspace } = useCrewOS()

  const [showCreate, setShowCreate] = useState(false)
  const [editingWs, setEditingWs] = useState<Workspace | null>(null)
  const [editLocation, setEditLocation] = useState<WorkspaceLocationValue>({
    lat: null,
    lng: null,
    radiusMeters: 120,
    address: '',
  })
  const [savingEdit, setSavingEdit] = useState(false)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [parentWorkspaceId, setParentWorkspaceId] = useState('')
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
  const [location, setLocation] = useState<WorkspaceLocationValue>({
    lat: null,
    lng: null,
    radiusMeters: 120,
    address: '',
  })
  const [saving, setSaving] = useState(false)

  const activeByWorkspace = useMemo(() => {
    const counts = new Map<string, number>()
    for (const s of attendanceSessions) {
      if (s.status === 'checked_in' || s.status === 'on_break') {
        counts.set(s.workspaceId, (counts.get(s.workspaceId) ?? 0) + 1)
      }
    }
    return counts
  }, [attendanceSessions])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !code.trim()) {
      toast.error('Enter a workspace name and short code.')
      return
    }
    if (location.lat === null || location.lng === null) {
      toast.error('Drop a pin or search an address on the map for the geofence center.')
      return
    }

    setSaving(true)
    try {
      const res = await createWorkspace({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        address: location.address || `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`,
        timezone,
        centerLat: location.lat,
        centerLng: location.lng,
        radiusMeters: location.radiusMeters,
        ...(parentWorkspaceId ? { parentWorkspaceId } : {}),
      })
      if (res.ok) {
        toast.success(`Workspace "${name.trim()}" created`, {
          description: res.workspaceCode8 ? `8-digit code: ${res.workspaceCode8}` : undefined,
        })
        setName('')
        setCode('')
        setParentWorkspaceId('')
        setLocation({ lat: null, lng: null, radiusMeters: 120, address: '' })
        setShowCreate(false)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Admin"
        title="Sites & Geofences"
        meta={`${workspaces.length} active site${workspaces.length === 1 ? '' : 's'}`}
        actions={
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex min-h-[38px] items-center gap-1.5 bg-ink px-3.5 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange"
          >
            <Plus className="size-3.5" /> New workspace
          </button>
        }
      />

      {showCreate && (
        <SectionCard title="Create workspace & geofence" eyebrow="8-digit login code auto-generated">
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Site / branch name"
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Short code (e.g. DTN)"
                className="min-h-[40px] border border-rule bg-paper px-3 font-mono text-[13px] uppercase text-ink"
              />
              <select
                value={parentWorkspaceId}
                onChange={(e) => setParentWorkspaceId(e.target.value)}
                aria-label="Workspace or Branch of parent workspace"
                className="min-h-[40px] border border-rule bg-paper px-3 text-[12px] text-ink"
              >
                <option value="">Primary Workspace</option>
                {workspaces
                  .filter((w) => !w.parentWorkspaceId)
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      Branch of {w.name}
                    </option>
                  ))}
              </select>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                placeholder="Timezone"
                className="min-h-[40px] border border-rule bg-paper px-3 font-mono text-[13px] text-ink"
              />
            </div>

            <WorkspaceLocationPicker value={location} onChange={setLocation} title="Site perimeter center" />

            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] bg-ink px-5 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange disabled:opacity-50"
            >
              {saving ? 'Creating…' : 'Create workspace'}
            </button>
          </form>
        </SectionCard>
      )}

      {editingWs && (
        <SectionCard
          title={`Manage Workspace · ${editingWs.name}`}
          eyebrow={`Code: ${editingWs.code} · 8-Digit ID: ${editingWs.workspaceCode8}`}
          action={
            <button
              type="button"
              onClick={() => setEditingWs(null)}
              className="font-mono text-[10px] uppercase text-muted hover:text-ink"
            >
              Close
            </button>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-ws-name">
                  Site / branch name
                </label>
                <input
                  id="edit-ws-name"
                  type="text"
                  value={editingWs.name}
                  onChange={(e) => setEditingWs({ ...editingWs, name: e.target.value })}
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-ws-code">
                  Short code
                </label>
                <input
                  id="edit-ws-code"
                  type="text"
                  value={editingWs.code}
                  onChange={(e) => setEditingWs({ ...editingWs, code: e.target.value.toUpperCase() })}
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 font-mono text-[13px] uppercase text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-ws-tz">
                  Timezone
                </label>
                <input
                  id="edit-ws-tz"
                  type="text"
                  value={editingWs.timezone}
                  onChange={(e) => setEditingWs({ ...editingWs, timezone: e.target.value })}
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 font-mono text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-ws-hours">
                  Operating hours
                </label>
                <input
                  id="edit-ws-hours"
                  type="text"
                  value={editingWs.operatingHours ?? ''}
                  onChange={(e) => setEditingWs({ ...editingWs, operatingHours: e.target.value })}
                  placeholder="Mon–Fri 08:00–19:00"
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-ws-addr">
                  Street address
                </label>
                <input
                  id="edit-ws-addr"
                  type="text"
                  value={editingWs.address}
                  onChange={(e) => setEditingWs({ ...editingWs, address: e.target.value })}
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-ws-status">
                  Workspace status
                </label>
                <select
                  id="edit-ws-status"
                  value={editingWs.status}
                  onChange={(e) => setEditingWs({ ...editingWs, status: e.target.value as 'active' | 'inactive' })}
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[12px] text-ink"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive (Disabled)</option>
                </select>
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-ws-ops">
                  Operational status
                </label>
                <select
                  id="edit-ws-ops"
                  value={editingWs.operationalStatus ?? 'normal'}
                  onChange={(e) =>
                    setEditingWs({
                      ...editingWs,
                      operationalStatus: e.target.value as 'normal' | 'restricted' | 'maintenance' | 'closed',
                    })
                  }
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[12px] text-ink"
                >
                  <option value="normal">Normal</option>
                  <option value="restricted">Restricted</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-ws-emerg">
                  Emergency protocol / info
                </label>
                <input
                  id="edit-ws-emerg"
                  type="text"
                  value={editingWs.emergencyInfo ?? ''}
                  onChange={(e) => setEditingWs({ ...editingWs, emergencyInfo: e.target.value })}
                  placeholder="Contact site supervisor or local emergency services"
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-ws-inst">
                  Site instructions
                </label>
                <input
                  id="edit-ws-inst"
                  type="text"
                  value={editingWs.siteInstructions ?? ''}
                  onChange={(e) => setEditingWs({ ...editingWs, siteInstructions: e.target.value })}
                  placeholder="Check in at main reception desk"
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
            </div>

            <WorkspaceLocationPicker
              value={editLocation}
              onChange={(nextLoc) => {
                setEditLocation(nextLoc)
                if (nextLoc.address && nextLoc.address !== editLocation.address) {
                  setEditingWs((prev) => (prev ? { ...prev, address: nextLoc.address ?? prev.address } : prev))
                }
              }}
              title="Geofence perimeter & map pin"
            />

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={savingEdit}
                onClick={async () => {
                  if (!editingWs.name.trim() || !editingWs.code.trim()) {
                    toast.error('Workspace name and short code are required.')
                    return
                  }
                  if (editLocation.lat === null || editLocation.lng === null) {
                    toast.error('Pin a valid location on the map.')
                    return
                  }
                  setSavingEdit(true)
                  try {
                    const existingZones = editingWs.geofences ?? []
                    const primaryZone = existingZones[0]
                    const updatedZones = [
                      {
                        id: primaryZone?.id ?? `zone_${Date.now().toString(36)}`,
                        name: `${editingWs.code.trim().toUpperCase()} Primary Perimeter`,
                        shape: 'circle' as const,
                        centerLat: editLocation.lat,
                        centerLng: editLocation.lng,
                        radiusMeters: editLocation.radiusMeters,
                        active: primaryZone?.active ?? true,
                      },
                      ...existingZones.slice(1),
                    ]
                    const ok = await updateWorkspace(editingWs.id, {
                      name: editingWs.name.trim(),
                      code: editingWs.code.trim().toUpperCase(),
                      address: editingWs.address.trim() || editLocation.address || '',
                      timezone: editingWs.timezone.trim() || 'UTC',
                      operatingHours: editingWs.operatingHours ?? '',
                      emergencyInfo: editingWs.emergencyInfo ?? '',
                      siteInstructions: editingWs.siteInstructions ?? '',
                      operationalStatus: editingWs.operationalStatus ?? 'normal',
                      status: editingWs.status,
                      geofences: updatedZones,
                    })
                    if (ok) setEditingWs(null)
                  } finally {
                    setSavingEdit(false)
                  }
                }}
                className="min-h-[40px] bg-ink px-5 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
              >
                {savingEdit ? 'Saving…' : 'Save Workspace Changes'}
              </button>
              <button
                type="button"
                onClick={() => setEditingWs(null)}
                className="min-h-[40px] border border-rule bg-paper px-4 font-mono text-[10px] uppercase text-muted hover:text-ink"
              >
                Cancel
              </button>
            </div>
          </div>
        </SectionCard>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {workspaces.map((ws) => {
          const onSite = activeByWorkspace.get(ws.id) ?? 0
          const assignedCount = members.filter((m) => m.workspaceIds.includes(ws.id)).length
          const primaryZone = ws.geofences?.[0]
          const parent = ws.parentWorkspaceId ? workspaces.find((p) => p.id === ws.parentWorkspaceId) : undefined
          return (
            <SectionCard
              key={ws.id}
              title={ws.name}
              eyebrow={`${ws.code} · ${ws.workspaceCode8}${parent ? ` · Branch of ${parent.code}` : ''}`}
              action={
                <button
                  type="button"
                  onClick={() => {
                    setEditingWs(ws)
                    setEditLocation({
                      lat: primaryZone?.centerLat ?? null,
                      lng: primaryZone?.centerLng ?? null,
                      radiusMeters: primaryZone?.radiusMeters ?? 120,
                      address: ws.address ?? '',
                    })
                  }}
                  className="inline-flex items-center gap-1 border border-rule bg-paper px-2.5 py-1 font-mono text-[10px] uppercase text-ink hover:border-ink"
                >
                  <Pencil className="size-3 text-orange" /> Edit
                </button>
              }
            >
              <div className="space-y-2 text-[13px]">
                <p className="text-muted">{ws.address || 'No address set'}</p>
                <div className="flex items-center justify-between border-t border-rule pt-2">
                  <span className="text-muted">Geofence</span>
                  <Tag tone="green">
                    <MapPin className="size-3" /> {primaryZone ? `${primaryZone.radiusMeters}m` : 'Unset'}
                  </Tag>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">On-site / Assigned</span>
                  <span className="font-mono font-medium text-ink">
                    {onSite}/{assignedCount}
                  </span>
                </div>
              </div>
            </SectionCard>
          )
        })}
      </div>
    </div>
  )
}
