import { useMemo, useState } from 'react'
import { Check, Smartphone } from 'lucide-react'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'

export default function EmployeeProfile() {
  const { user, actingMember, workspaces, departments, completeMyOnboarding } = useCrewOS()

  const primarySite = useMemo(() => {
    if (!actingMember) return workspaces[0]
    return workspaces.find((w) => actingMember.workspaceIds.includes(w.id)) ?? workspaces[0]
  }, [actingMember, workspaces])

  const myDepartments = useMemo(() => {
    if (!actingMember) return []
    return departments.filter((d) => actingMember.departmentIds.includes(d.id)).map((d) => d.name)
  }, [actingMember, departments])

  const [phone, setPhone] = useState(actingMember?.whatsappPhone ?? '')
  const [emergencyContact, setEmergencyContact] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  if (!actingMember) return null

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!emergencyContact.trim()) {
      setError('Enter an emergency contact name and number.')
      return
    }
    setSaving(true)
    setError('')
    setSaved(false)
    try {
      await completeMyOnboarding({
        phone: phone.trim() || undefined,
        emergencyContact: emergencyContact.trim(),
      })
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save private profile.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Employee" title="Profile & Device" meta={actingMember.title} />

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard title="Crew member details" eyebrow="Identity">
          <dl className="space-y-3 text-[14px]">
            <div className="flex justify-between border-b border-rule pb-2">
              <dt className="text-muted">Full name</dt>
              <dd className="font-medium text-ink">{actingMember.displayName}</dd>
            </div>
            <div className="flex justify-between border-b border-rule pb-2">
              <dt className="text-muted">Role &amp; title</dt>
              <dd className="font-medium capitalize text-ink">
                {actingMember.role} · {actingMember.title}
              </dd>
            </div>
            <div className="flex justify-between border-b border-rule pb-2">
              <dt className="text-muted">Primary site</dt>
              <dd className="font-medium text-ink">{primarySite?.name ?? 'Unassigned'}</dd>
            </div>
            <div className="flex justify-between border-b border-rule pb-2">
              <dt className="text-muted">Departments</dt>
              <dd className="font-medium text-ink">{myDepartments.length ? myDepartments.join(', ') : '—'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Email</dt>
              <dd className="font-mono text-[13px] text-ink">{actingMember.email ?? user?.email ?? '—'}</dd>
            </div>
          </dl>
        </SectionCard>

        <SectionCard title="Bound session & security" eyebrow="Anti-fraud">
          <div className="flex items-start gap-3 border border-rule bg-paper p-3">
            <Smartphone className="mt-0.5 size-5 shrink-0 text-green" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[12px] font-medium text-ink">
                  UID: {user?.uid ? `${user.uid.slice(0, 12)}…` : 'Active'}
                </span>
                <Tag tone={actingMember.onboardingCompleted ? 'green' : 'amber'}>
                  {actingMember.onboardingCompleted ? 'Onboarded' : 'Needs emergency contact'}
                </Tag>
              </div>
              <p className="text-[12px] text-muted">
                ManagerKey check-ins verify your Firebase session token, single-use PIN, and live GPS perimeter on the
                server.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-3 border-t border-rule pt-4">
            <div className="mono-label">Private emergency contact</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Your WhatsApp / Phone"
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <input
                type="text"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="Emergency contact (Name & Phone)"
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              />
            </div>
            {error && <p className="text-[12px] text-red">{error}</p>}
            {saved && (
              <p className="inline-flex items-center gap-1.5 text-[12px] text-green">
                <Check className="size-3.5" /> Saved to your private encrypted profile.
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[40px] items-center justify-center bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save private details'}
            </button>
          </form>
        </SectionCard>
      </div>
    </div>
  )
}
