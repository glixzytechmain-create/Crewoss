import { useMemo, useState } from 'react'
import { MapPin, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { WorkspaceLocationPicker, type WorkspaceLocationValue } from '@/components/WorkspaceLocationPicker'
import { useCrewOS } from '@/context/CrewOSContext'

export default function AdminWorkspaces() {
  const { workspaces, members, attendanceSessions, createWorkspace } = useCrewOS()

  const [showCreate, setShowCreate] = useState(false)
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
