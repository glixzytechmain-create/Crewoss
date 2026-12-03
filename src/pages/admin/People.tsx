import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { Check, Copy, Link2, Plus, Shield, UserMinus, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import {
  MEMBER_PERMISSION_CATALOG,
  type ChatModerationScope,
  type MemberPermission,
  type OrgMember,
  type OrgRole,
  type ProvisionedEmployeeReceipt,
} from '@/types/crewos'
import { cn } from '@/lib/utils'

function generateTempPassword(): string {
  return `Crew#${Math.random().toString(36).slice(2, 6).toUpperCase()}${Math.floor(10 + Math.random() * 89)}`
}

export default function AdminPeople() {
  const {
    actingMember,
    members,
    workspaces,
    departments,
    invites,
    attendanceSessions,
    enrollEmployeeAccount,
    updateMemberAssignments,
    createInvite,
    revokeInvite,
  } = useCrewOS()

  const [showEnroll, setShowEnroll] = useState(false)
  const [showInvite, setShowInvite] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'employee' | 'manager' | 'admin'>('employee')
  const [inviteWsId, setInviteWsId] = useState('')
  const [inviteUrl, setInviteUrl] = useState<string | null>(null)
  const [inviteQrUrl, setInviteQrUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!inviteUrl) {
      setInviteQrUrl(null)
      return
    }
    let cancelled = false
    QRCode.toDataURL(inviteUrl, { width: 140, margin: 1 })
      .then((url) => {
        if (!cancelled) setInviteQrUrl(url)
      })
      .catch(() => {
        if (!cancelled) setInviteQrUrl(null)
      })
    return () => {
      cancelled = true
    }
  }, [inviteUrl])
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [tempPassword, setTempPassword] = useState(() => generateTempPassword())
  const [whatsappPhone, setWhatsappPhone] = useState('')
  const [title, setTitle] = useState('Crew Member')
  const [selectedWsId, setSelectedWsId] = useState('')
  const [selectedDeptId, setSelectedDeptId] = useState('')
  const [selectedPerks, setSelectedPerks] = useState<MemberPermission[]>([])
  const [chatModScope, setChatModScope] = useState<ChatModerationScope | ''>('')
  const [enrolling, setEnrolling] = useState(false)
  const [receipt, setReceipt] = useState<ProvisionedEmployeeReceipt | null>(null)
  const [copied, setCopied] = useState(false)

  const [editingMember, setEditingMember] = useState<OrgMember | null>(null)

  const workspaceMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces])
  const activeSet = useMemo(() => {
    const s = new Set<string>()
    for (const sess of attendanceSessions) {
      if (sess.status === 'checked_in' || sess.status === 'on_break') s.add(sess.employeeId)
    }
    return s
  }, [attendanceSessions])

  const togglePerk = (perk: MemberPermission) => {
    setSelectedPerks((prev) => (prev.includes(perk) ? prev.filter((p) => p !== perk) : [...prev, perk]))
  }

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault()
    const wsId = selectedWsId || workspaces[0]?.id
    if (!displayName.trim() || !email.trim() || !wsId) {
      toast.error('Enter name, email, and workspace.')
      return
    }
    setEnrolling(true)
    try {
      const res = await enrollEmployeeAccount({
        displayName: displayName.trim(),
        email: email.trim(),
        tempPassword,
        whatsappPhone: whatsappPhone.trim(),
        title: title.trim() || 'Crew Member',
        workspaceIds: [wsId],
        departmentIds: selectedDeptId ? [selectedDeptId] : [],
        permissions: selectedPerks,
        chatModerationScope: chatModScope || undefined,
        primaryManagerId: actingMember?.id ?? members[0]?.id ?? '',
      })
      if (res.ok && res.receipt) {
        setReceipt(res.receipt)
        toast.success(`Provisioned ${res.receipt.displayName}`)
        setDisplayName('')
        setEmail('')
        setWhatsappPhone('')
        setTempPassword(generateTempPassword())
        setSelectedPerks([])
        setChatModScope('')
        setShowEnroll(false)
      } else {
        toast.error(res.error || 'Failed to provision employee')
      }
    } finally {
      setEnrolling(false)
    }
  }

  const handleCopyReceipt = async () => {
    if (!receipt) return
    const text = `Welcome to ${receipt.orgName} (${receipt.workspaceName})!\nLogin Email: ${receipt.email}\nTemp Password: ${receipt.tempPassword}\n8-Digit Workspace Code: ${receipt.workspaceCode8}`
    await navigator.clipboard.writeText(text)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  const handleToggleMemberPerk = async (m: OrgMember, perk: MemberPermission) => {
    const next = m.permissions.includes(perk)
      ? m.permissions.filter((p) => p !== perk)
      : [...m.permissions, perk]
    await updateMemberAssignments(m.id, { permissions: next })
    setEditingMember({ ...m, permissions: next })
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Admin"
        title="People & Perks"
        meta={`${members.length} total crew & staff`}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowInvite((v) => !v)}
              className="inline-flex min-h-[38px] items-center gap-1.5 border border-rule-2 bg-white px-3.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink hover:border-ink"
            >
              <Link2 className="size-3.5 text-orange" /> Invite link
            </button>
            <button
              type="button"
              onClick={() => setShowEnroll((v) => !v)}
              className="inline-flex min-h-[38px] items-center gap-1.5 bg-ink px-3.5 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange"
            >
              <UserPlus className="size-3.5" /> Enroll employee
            </button>
          </div>
        }
      />

      {showInvite && (
        <SectionCard title="Single-use Invite Link" eyebrow="72h expiry · org-bound">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const wsId = inviteWsId || workspaces[0]?.id
              if (!inviteEmail.trim() || !wsId) return
              const res = await createInvite({
                targetRole: inviteRole,
                targetEmail: inviteEmail.trim(),
                teamIds: [],
                workspaceIds: [wsId],
                primaryManagerId: actingMember?.id ?? members[0]?.id ?? '',
                expiresHours: 72,
              })
              setInviteUrl(res.shareUrl)
              setInviteEmail('')
              toast.success('Invite link generated')
            }}
            className="grid gap-3 sm:grid-cols-4"
          >
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Staff email"
              className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as 'employee' | 'manager' | 'admin')}
              className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
            >
              <option value="employee">Employee</option>
              <option value="manager">Manager</option>
              <option value="admin">Admin</option>
            </select>
            <select
              value={inviteWsId || workspaces[0]?.id || ''}
              onChange={(e) => setInviteWsId(e.target.value)}
              className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!inviteEmail.trim()}
              className="min-h-[40px] bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange disabled:opacity-50"
            >
              Generate link
            </button>
          </form>

          {inviteUrl && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border border-green/30 bg-green/5 px-3 py-2.5 font-mono text-[11px] text-ink">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                {inviteQrUrl && (
                  <img
                    src={inviteQrUrl}
                    alt="Invite QR code"
                    className="size-16 shrink-0 border border-rule bg-white p-1"
                  />
                )}
                <span className="truncate">{inviteUrl}</span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(inviteUrl)
                  toast.success('Invite URL copied')
                }}
                className="border border-rule-2 bg-white px-2.5 py-1 text-[10px] uppercase hover:border-ink"
              >
                Copy link
              </button>
            </div>
          )}

          {invites.filter((i) => i.status === 'pending').length > 0 && (
            <ul className="mt-3 divide-y divide-rule border-t border-rule">
              {invites
                .filter((i) => i.status === 'pending')
                .map((inv) => (
                  <li key={inv.id} className="flex items-center justify-between py-2 text-[12px]">
                    <span>
                      {inv.targetEmail || 'Open invite'} · <span className="uppercase">{inv.targetRole}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void revokeInvite(inv.id)}
                      className="font-mono text-[10px] uppercase text-red hover:underline"
                    >
                      Revoke
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </SectionCard>
      )}

      {receipt && (
        <div className="border border-green/40 bg-green/5 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-green font-semibold">
              Employee Account Provisioned · {receipt.displayName}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyReceipt()}
              className="inline-flex items-center gap-1.5 border border-rule-2 bg-white px-3 py-1 font-mono text-[10px] uppercase text-ink hover:border-ink"
            >
              {copied ? <Check className="size-3 text-green" /> : <Copy className="size-3" />}
              {copied ? 'Copied' : 'Copy credentials'}
            </button>
          </div>
          <div className="grid gap-2 font-mono text-[12px] text-ink sm:grid-cols-3">
            <div>Email: {receipt.email}</div>
            <div>Temp Password: {receipt.tempPassword}</div>
            <div>Workspace Code: {receipt.workspaceCode8}</div>
          </div>
        </div>
      )}

      {showEnroll && (
        <SectionCard title="Enroll & provision employee" eyebrow="Creates Firebase Auth + workspace access">
          <form onSubmit={(e) => void handleEnroll(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Full name"
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <input
                type="text"
                value={tempPassword}
                onChange={(e) => setTempPassword(e.target.value)}
                placeholder="Temporary password"
                className="min-h-[40px] border border-rule bg-paper px-3 font-mono text-[13px] text-ink"
              />
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Job title (e.g. Line Cook)"
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <input
                type="tel"
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(e.target.value)}
                placeholder="WhatsApp / Phone"
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <select
                value={selectedWsId || workspaces[0]?.id || ''}
                onChange={(e) => setSelectedWsId(e.target.value)}
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.workspaceCode8})
                  </option>
                ))}
              </select>
              {departments.length > 0 && (
                <select
                  value={selectedDeptId}
                  onChange={(e) => setSelectedDeptId(e.target.value)}
                  className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
                >
                  <option value="">No department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={chatModScope}
                onChange={(e) => setChatModScope(e.target.value as ChatModerationScope | '')}
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              >
                <option value="">Standard chat member</option>
                <option value="entire_workspace">Chat Mod · Entire Workspace</option>
                <option value="department_hierarchy">Chat Mod · Department Hierarchy</option>
              </select>
            </div>

            <div>
              <div className="mono-label mb-2">Delegated Perks (Play the Role)</div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {MEMBER_PERMISSION_CATALOG.map((p) => {
                  const checked = selectedPerks.includes(p.key)
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => togglePerk(p.key)}
                      className={cn(
                        'flex items-start gap-2 border p-2.5 text-left transition-colors',
                        checked ? 'border-orange bg-orange/5' : 'border-rule bg-paper',
                      )}
                    >
                      <Plus className={cn('mt-0.5 size-3.5 shrink-0', checked ? 'rotate-45 text-orange' : 'text-muted')} />
                      <div>
                        <div className="text-[12px] font-medium text-ink">{p.label}</div>
                        <div className="text-[11px] text-muted">{p.category}</div>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={enrolling}
              className="min-h-[42px] bg-ink px-5 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange disabled:opacity-50"
            >
              {enrolling ? 'Provisioning…' : 'Provision account'}
            </button>
          </form>
        </SectionCard>
      )}

      {editingMember && (
        <SectionCard
          title={`Manage Member · ${editingMember.displayName}`}
          eyebrow="Multi-branch, multi-department, attendance window & perks"
          action={
            <button
              type="button"
              onClick={() => setEditingMember(null)}
              className="font-mono text-[10px] uppercase text-muted hover:text-ink"
            >
              Close
            </button>
          }
        >
          <div className="space-y-5">
            {/* Title, WhatsApp & Primary Supervisor */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-mem-title">
                  Job title
                </label>
                <input
                  id="edit-mem-title"
                  type="text"
                  value={editingMember.title}
                  onChange={(e) => setEditingMember({ ...editingMember, title: e.target.value })}
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-mem-phone">
                  WhatsApp phone
                </label>
                <input
                  id="edit-mem-phone"
                  type="text"
                  value={editingMember.whatsappPhone ?? ''}
                  onChange={(e) => setEditingMember({ ...editingMember, whatsappPhone: e.target.value })}
                  placeholder="+1..."
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-mem-mgr">
                  Primary supervisor
                </label>
                <select
                  id="edit-mem-mgr"
                  value={editingMember.primaryManagerId ?? ''}
                  onChange={(e) => setEditingMember({ ...editingMember, primaryManagerId: e.target.value })}
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[12px] text-ink"
                >
                  <option value="">None / Auto</option>
                  {members
                    .filter((m) => m.id !== editingMember.id && (m.role === 'owner' || m.role === 'admin' || m.role === 'manager'))
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.displayName} ({m.role})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {/* Role */}
            <div>
              <div className="mono-label mb-1.5">Role</div>
              <div className="flex flex-wrap gap-2">
                {(['employee', 'manager', 'admin'] as OrgRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={async () => {
                      await updateMemberAssignments(editingMember.id, { role: r })
                      setEditingMember({ ...editingMember, role: r })
                    }}
                    className={cn(
                      'border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em]',
                      editingMember.role === r ? 'border-ink bg-ink text-paper' : 'border-rule bg-paper text-muted',
                    )}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {/* Multi-Workspace & Multi-Branch Assignment */}
            <div>
              <div className="mono-label mb-1.5">
                Assigned Workspaces &amp; Branches ({editingMember.workspaceIds.length} selected)
              </div>
              <div className="flex flex-wrap gap-2">
                {workspaces.map((ws) => {
                  const selected = editingMember.workspaceIds.includes(ws.id)
                  const parent = ws.parentWorkspaceId ? workspaceMap.get(ws.parentWorkspaceId) : undefined
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => {
                        const next = selected
                          ? editingMember.workspaceIds.filter((id) => id !== ws.id)
                          : [...editingMember.workspaceIds, ws.id]
                        setEditingMember({ ...editingMember, workspaceIds: next })
                      }}
                      className={cn(
                        'border px-3 py-1.5 font-mono text-[11px]',
                        selected ? 'border-ink bg-ink text-paper' : 'border-rule bg-paper text-ink-2',
                      )}
                    >
                      {ws.name}
                      {parent ? ` (Branch of ${parent.code})` : ''}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Multi-Department Assignment (Branch-linked) */}
            <div>
              <div className="mono-label mb-1.5">
                Assigned Branch Departments ({editingMember.departmentIds.length} selected)
              </div>
              {departments.length === 0 ? (
                <p className="text-[12px] text-muted">No departments created yet (create them under Admin → Organization).</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {departments
                    .filter(
                      (d) =>
                        editingMember.workspaceIds.length === 0 || editingMember.workspaceIds.includes(d.workspaceId),
                    )
                    .map((d) => {
                      const selected = editingMember.departmentIds.includes(d.id)
                      const ws = workspaceMap.get(d.workspaceId)
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            const next = selected
                              ? editingMember.departmentIds.filter((id) => id !== d.id)
                              : [...editingMember.departmentIds, d.id]
                            setEditingMember({ ...editingMember, departmentIds: next })
                          }}
                          className={cn(
                            'border px-3 py-1.5 font-mono text-[11px]',
                            selected ? 'border-orange bg-orange text-paper' : 'border-rule bg-paper text-ink-2',
                          )}
                        >
                          {d.name} {ws ? `· ${ws.code}` : ''}
                        </button>
                      )
                    })}
                </div>
              )}
            </div>

            {/* Attendance Window + Chat Moderation */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-win-start">
                  Attendance eligible from
                </label>
                <input
                  id="edit-win-start"
                  type="time"
                  value={editingMember.attendanceWindowStart ?? ''}
                  onChange={(e) => setEditingMember({ ...editingMember, attendanceWindowStart: e.target.value })}
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-win-end">
                  Attendance eligible until
                </label>
                <input
                  id="edit-win-end"
                  type="time"
                  value={editingMember.attendanceWindowEnd ?? ''}
                  onChange={(e) => setEditingMember({ ...editingMember, attendanceWindowEnd: e.target.value })}
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-chat-mod">
                  Chat moderation scope
                </label>
                <select
                  id="edit-chat-mod"
                  value={editingMember.chatModerationScope ?? ''}
                  onChange={(e) =>
                    setEditingMember({
                      ...editingMember,
                      chatModerationScope: (e.target.value || undefined) as ChatModerationScope | undefined,
                    })
                  }
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[12px] text-ink"
                >
                  <option value="">None</option>
                  <option value="department_hierarchy">Own Departments</option>
                  <option value="entire_workspace">Entire Workspace</option>
                  <option value="custom_departments">Custom Departments</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                await updateMemberAssignments(editingMember.id, {
                  title: editingMember.title,
                  whatsappPhone: editingMember.whatsappPhone ?? '',
                  primaryManagerId: editingMember.primaryManagerId ?? '',
                  workspaceIds: editingMember.workspaceIds,
                  departmentIds: editingMember.departmentIds,
                  attendanceWindowStart: editingMember.attendanceWindowStart ?? '',
                  attendanceWindowEnd: editingMember.attendanceWindowEnd ?? '',
                  ...(editingMember.chatModerationScope ? { chatModerationScope: editingMember.chatModerationScope } : {}),
                })
                toast.success(`Updated ${editingMember.displayName}'s profile & assignments`)
              }}
              className="min-h-[40px] bg-ink px-5 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange"
            >
              Save Profile &amp; Branch Assignments
            </button>

            {/* Delegated Perks */}
            <div className="border-t border-rule pt-4">
              <div className="mono-label mb-2">Delegated Perks</div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {MEMBER_PERMISSION_CATALOG.map((p) => {
                  const active = editingMember.permissions.includes(p.key)
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => void handleToggleMemberPerk(editingMember, p.key)}
                      className={cn(
                        'flex items-center justify-between border px-3 py-2 text-left text-[12px]',
                        active ? 'border-green bg-green/5 text-ink' : 'border-rule bg-paper text-muted',
                      )}
                    >
                      <span>{p.label}</span>
                      {active && <Check className="size-3.5 text-green" />}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </SectionCard>
      )}

      <SectionCard title="All members" eyebrow="Roster">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-rule font-mono text-[11px] uppercase text-muted">
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Site</th>
                <th className="py-2 pr-3">Perks</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {members.map((m) => {
                const site = workspaceMap.get(m.workspaceIds[0])
                const onShift = activeSet.has(m.id)
                return (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 font-medium text-ink">{m.displayName}</td>
                    <td className="py-2.5 pr-3 capitalize text-ink-2">
                      {m.role} · {m.title}
                    </td>
                    <td className="py-2.5 pr-3 text-muted">{site?.name ?? '—'}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-muted">
                      {m.permissions.length} perk{m.permissions.length === 1 ? '' : 's'}
                    </td>
                    <td className="py-2.5 pr-3">
                      {m.status === 'offboarded' ? (
                        <Tag tone="red">Offboarded</Tag>
                      ) : (
                        <Tag tone={onShift ? 'green' : 'muted'}>{onShift ? 'On shift' : 'Off shift'}</Tag>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingMember(m)}
                          className="inline-flex items-center gap-1 border border-rule bg-paper px-2.5 py-1 font-mono text-[10px] uppercase text-ink hover:border-ink"
                        >
                          <Shield className="size-3 text-orange" /> Perks
                        </button>
                        {m.role !== 'owner' && m.id !== actingMember?.id && (
                          <button
                            type="button"
                            onClick={async () => {
                              const nextStatus = m.status === 'offboarded' ? 'active' : 'offboarded'
                              await updateMemberAssignments(m.id, { status: nextStatus })
                              toast.success(
                                nextStatus === 'offboarded'
                                  ? `${m.displayName} offboarded`
                                  : `${m.displayName} reactivated`,
                              )
                            }}
                            className="inline-flex items-center gap-1 border border-rule bg-white px-2 py-1 font-mono text-[10px] uppercase text-muted hover:border-red hover:text-red"
                          >
                            <UserMinus className="size-3" /> {m.status === 'offboarded' ? 'Restore' : 'Offboard'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  )
}
