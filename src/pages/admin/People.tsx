import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { BookmarkPlus, Check, Copy, Link2, Plus, Shield, Trash2, UserMinus, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { TimePicker24 } from '@/components/ui/TimePicker24'
import { useCrewOS } from '@/context/CrewOSContext'
import {
  DEFAULT_MANAGER_PERKS,
  MEMBER_PERMISSION_CATALOG,
  type ChatModerationScope,
  type MemberPermission,
  type OrgMember,
  type OrgRole,
  type ProvisionedEmployeeReceipt,
  type RoleTemplate,
  type Workspace,
} from '@/types/crewos'
import { cn } from '@/lib/utils'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

function HybridPolicyControls({
  hybridModeType,
  onTypeChange,
  hybridRemoteDays,
  onDaysChange,
  hybridRemoteDaysPerWeek,
  onCountChange,
}: {
  hybridModeType: 'fixed_days' | 'flexible_count'
  onTypeChange: (t: 'fixed_days' | 'flexible_count') => void
  hybridRemoteDays: string[]
  onDaysChange: (days: string[]) => void
  hybridRemoteDaysPerWeek: number
  onCountChange: (n: number) => void
}) {
  return (
    <div className="border border-rule bg-paper-2 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="mono-label">Hybrid Remote Allowance</span>
        <div className="inline-flex border border-rule bg-paper">
          <button
            type="button"
            onClick={() => onTypeChange('fixed_days')}
            className={cn(
              'px-2.5 py-1 font-mono text-[10px] uppercase',
              hybridModeType === 'fixed_days' ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
            )}
          >
            Specific Days
          </button>
          <button
            type="button"
            onClick={() => onTypeChange('flexible_count')}
            className={cn(
              'border-l border-rule px-2.5 py-1 font-mono text-[10px] uppercase',
              hybridModeType === 'flexible_count' ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
            )}
          >
            Any X Days / Week
          </button>
        </div>
      </div>

      {hybridModeType === 'fixed_days' ? (
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAYS.map((day) => {
            const active = hybridRemoteDays.includes(day)
            return (
              <button
                key={day}
                type="button"
                onClick={() =>
                  onDaysChange(active ? hybridRemoteDays.filter((d) => d !== day) : [...hybridRemoteDays, day])
                }
                className={cn(
                  'border px-2.5 py-1 font-mono text-[10px] uppercase',
                  active ? 'border-orange bg-orange text-paper' : 'border-rule bg-paper text-ink-2',
                )}
              >
                {day}
              </button>
            )
          })}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] text-ink-2">Remote days allowed per week:</span>
          <select
            value={hybridRemoteDaysPerWeek}
            onChange={(e) => onCountChange(Number(e.target.value))}
            className="min-h-[34px] border border-rule bg-paper px-2.5 font-mono text-[12px] text-ink"
          >
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n} day{n === 1 ? '' : 's'} / week
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="text-[11px] text-muted">
        Staff are always free to come on-site any day (geofence + ManagerKey applies when on-site).
      </div>
    </div>
  )
}

function generateTempPassword(): string {
  return `Crew#${Math.random().toString(36).slice(2, 6).toUpperCase()}${Math.floor(10 + Math.random() * 89)}`
}

interface RoleTemplateAndPerksPanelProps {
  role: Exclude<OrgRole, 'owner'>
  isOwnerTarget?: boolean
  onRoleChange: (nextRole: Exclude<OrgRole, 'owner'>) => void
  perkScope: 'org' | 'branches'
  onPerkScopeChange: (nextScope: 'org' | 'branches') => void
  samePerksForAllBranches: boolean
  onSamePerksChange: (same: boolean) => void
  permissions: MemberPermission[]
  onPermissionsChange: (next: MemberPermission[]) => void
  branchPermissions: Record<string, MemberPermission[]>
  onBranchPermissionsChange: (next: Record<string, MemberPermission[]>) => void
  selectedWorkspaceIds: string[]
  workspaces: Workspace[]
  roleTemplates: RoleTemplate[]
  onSaveTemplate: (params: {
    id?: string
    name: string
    baseRole: Exclude<OrgRole, 'owner'>
    permissions: MemberPermission[]
  }) => Promise<void>
  onDeleteTemplate: (templateId: string) => Promise<void>
}

function RoleTemplateAndPerksPanel({
  role,
  isOwnerTarget,
  onRoleChange,
  perkScope,
  onPerkScopeChange,
  samePerksForAllBranches,
  onSamePerksChange,
  permissions,
  onPermissionsChange,
  branchPermissions,
  onBranchPermissionsChange,
  selectedWorkspaceIds,
  workspaces,
  roleTemplates,
  onSaveTemplate,
  onDeleteTemplate,
}: RoleTemplateAndPerksPanelProps) {
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('')
  const [templateName, setTemplateName] = useState('')
  const [savingTpl, setSavingTpl] = useState(false)
  const [activeBranchId, setActiveBranchId] = useState<string>('')

  const activeBranches = useMemo(
    () => workspaces.filter((w) => selectedWorkspaceIds.includes(w.id)),
    [workspaces, selectedWorkspaceIds],
  )
  const focusedBranchId = useMemo(() => {
    if (activeBranches.some((b) => b.id === activeBranchId)) return activeBranchId
    return activeBranches[0]?.id ?? ''
  }, [activeBranches, activeBranchId])

  const isPerBranchMode = perkScope === 'branches' && !samePerksForAllBranches
  const currentPerks: MemberPermission[] = isPerBranchMode && focusedBranchId
    ? branchPermissions[focusedBranchId] ?? permissions
    : permissions

  const applyPerks = (next: MemberPermission[]) => {
    if (isPerBranchMode && focusedBranchId) {
      onBranchPermissionsChange({ ...branchPermissions, [focusedBranchId]: next })
    } else {
      onPermissionsChange(next)
    }
  }

  const togglePerk = (perk: MemberPermission) => {
    const next = currentPerks.includes(perk)
      ? currentPerks.filter((p) => p !== perk)
      : [...currentPerks, perk]
    applyPerks(next)
  }

  const applyTemplate = (tplId: string, baseRole: Exclude<OrgRole, 'owner'>, tplPerks: MemberPermission[]) => {
    setSelectedTemplateId(tplId)
    if (!isOwnerTarget) onRoleChange(baseRole)
    applyPerks([...tplPerks])
  }

  const activeCustomTpl = roleTemplates.find((t) => t.id === selectedTemplateId)

  const handleSaveNewTemplate = async () => {
    const trimmed = templateName.trim()
    if (!trimmed) {
      toast.error('Enter a template name first.')
      return
    }
    setSavingTpl(true)
    try {
      await onSaveTemplate({ name: trimmed, baseRole: role, permissions: currentPerks })
      toast.success(`Saved role template "${trimmed}"`)
      setTemplateName('')
    } finally {
      setSavingTpl(false)
    }
  }

  const handleUpdateSelectedTemplate = async () => {
    if (!activeCustomTpl) return
    setSavingTpl(true)
    try {
      await onSaveTemplate({
        id: activeCustomTpl.id,
        name: activeCustomTpl.name,
        baseRole: role,
        permissions: currentPerks,
      })
      toast.success(`Updated template "${activeCustomTpl.name}"`)
    } finally {
      setSavingTpl(false)
    }
  }

  return (
    <div className="space-y-4 border-t border-rule pt-4">
      {/* Role Templates */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="mono-label">Role Templates &amp; Base Role</span>
          {!isOwnerTarget && (
            <select
              value={role}
              onChange={(e) => onRoleChange(e.target.value as Exclude<OrgRole, 'owner'>)}
              className="min-h-[34px] border border-rule bg-paper px-2.5 text-[12px] text-ink"
            >
              <option value="employee">Role: Employee</option>
              <option value="manager">Role: Manager</option>
              <option value="admin">Role: Admin</option>
            </select>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => applyTemplate('builtin-manager', 'manager', DEFAULT_MANAGER_PERKS)}
            className={cn(
              'border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.06em]',
              selectedTemplateId === 'builtin-manager'
                ? 'border-orange bg-orange/10 text-ink'
                : 'border-rule bg-paper text-ink-2 hover:border-ink',
            )}
          >
            Manager (Built-in · {DEFAULT_MANAGER_PERKS.length} perks)
          </button>
          {roleTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl.id, tpl.baseRole, tpl.permissions)}
              className={cn(
                'border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.06em]',
                selectedTemplateId === tpl.id
                  ? 'border-orange bg-orange/10 text-ink'
                  : 'border-rule bg-paper text-ink-2 hover:border-ink',
              )}
            >
              {tpl.name} ({tpl.baseRole} · {tpl.permissions.length})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            type="text"
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
            placeholder="New template name (e.g. Shift Lead)…"
            className="min-h-[34px] flex-1 min-w-[200px] border border-rule bg-paper px-2.5 text-[12px] text-ink"
          />
          <button
            type="button"
            disabled={savingTpl}
            onClick={() => void handleSaveNewTemplate()}
            className="inline-flex min-h-[34px] items-center gap-1.5 border border-rule-2 bg-white px-3 font-mono text-[10px] uppercase text-ink hover:border-ink disabled:opacity-50"
          >
            <BookmarkPlus className="size-3.5 text-orange" /> Save as Template
          </button>
          {activeCustomTpl && (
            <>
              <button
                type="button"
                disabled={savingTpl}
                onClick={() => void handleUpdateSelectedTemplate()}
                className="inline-flex min-h-[34px] items-center gap-1 border border-green/50 bg-green/5 px-3 font-mono text-[10px] uppercase text-green hover:bg-green/10"
              >
                Update &ldquo;{activeCustomTpl.name}&rdquo;
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteTemplate(activeCustomTpl.id)
                  setSelectedTemplateId('')
                  toast.success(`Deleted template "${activeCustomTpl.name}"`)
                }}
                className="inline-flex min-h-[34px] items-center gap-1 border border-rule bg-white px-2.5 font-mono text-[10px] uppercase text-red hover:border-red"
              >
                <Trash2 className="size-3" /> Delete
              </button>
            </>
          )}
        </div>
      </div>

      {/* Perk Transfer Hierarchy */}
      <div className="space-y-2.5 border border-rule bg-paper-2 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="mono-label">Perk Transfer Scope</span>
          <div className="inline-flex border border-rule bg-paper">
            <button
              type="button"
              onClick={() => onPerkScopeChange('org')}
              className={cn(
                'px-3 py-1 font-mono text-[10px] uppercase',
                perkScope === 'org' ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
              )}
            >
              Entire Organization
            </button>
            <button
              type="button"
              onClick={() => onPerkScopeChange('branches')}
              className={cn(
                'border-l border-rule px-3 py-1 font-mono text-[10px] uppercase',
                perkScope === 'branches' ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
              )}
            >
              Selected Branches ({activeBranches.length})
            </button>
          </div>
        </div>

        {perkScope === 'branches' && (
          <div className="space-y-2 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-[12px] text-ink">
              <input
                type="checkbox"
                checked={samePerksForAllBranches}
                onChange={(e) => onSamePerksChange(e.target.checked)}
                className="size-3.5 accent-orange"
              />
              <span>Keep perks same for all selected branches</span>
            </label>

            {!samePerksForAllBranches && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {activeBranches.length === 0 ? (
                  <span className="font-mono text-[11px] text-red">
                    Select at least one branch above to configure per-branch perks.
                  </span>
                ) : (
                  <>
                    {activeBranches.map((ws) => (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => setActiveBranchId(ws.id)}
                        className={cn(
                          'border px-2.5 py-1 font-mono text-[10px] uppercase',
                          focusedBranchId === ws.id
                            ? 'border-orange bg-orange/10 text-ink'
                            : 'border-rule bg-paper text-muted hover:text-ink',
                        )}
                      >
                        {ws.name} ({(branchPermissions[ws.id] ?? permissions).length})
                      </button>
                    ))}
                    {activeBranches.length > 1 && focusedBranchId && (
                      <button
                        type="button"
                        onClick={() => {
                          const updated = { ...branchPermissions }
                          for (const b of activeBranches) {
                            updated[b.id] = [...currentPerks]
                          }
                          onBranchPermissionsChange(updated)
                          toast.success('Copied perks to all selected branches')
                        }}
                        className="ml-auto font-mono text-[10px] uppercase text-orange hover:underline"
                      >
                        Copy to all branches
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Perks Grid */}
      <div>
        <div className="mono-label mb-2">
          {isPerBranchMode && focusedBranchId
            ? `Delegated Perks · ${activeBranches.find((b) => b.id === focusedBranchId)?.name ?? 'Branch'}`
            : 'Delegated Perks'}
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {MEMBER_PERMISSION_CATALOG.map((p) => {
            const active = currentPerks.includes(p.key)
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => togglePerk(p.key)}
                className={cn(
                  'flex items-start gap-2 border p-2.5 text-left transition-colors',
                  active ? 'border-orange bg-orange/5 text-ink' : 'border-rule bg-paper text-muted',
                )}
              >
                <Plus className={cn('mt-0.5 size-3.5 shrink-0', active ? 'rotate-45 text-orange' : 'text-muted')} />
                <div>
                  <div className="text-[12px] font-medium text-ink">{p.label}</div>
                  <div className="text-[11px] text-muted">{p.category}</div>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default function AdminPeople() {
  const {
    actingMember,
    members,
    workspaces,
    departments,
    invites,
    attendanceSessions,
    roleTemplates,
    shiftTemplates,
    enrollEmployeeAccount,
    updateMemberAssignments,
    saveRoleTemplate,
    deleteRoleTemplate,
    saveShiftTemplate,
    deleteShiftTemplate,
    createShift,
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
  const [enrollRole, setEnrollRole] = useState<Exclude<OrgRole, 'owner'>>('employee')
  const [enrollWorkMode, setEnrollWorkMode] = useState<'onsite' | 'hybrid' | 'remote'>('onsite')
  const [enrollHybridType, setEnrollHybridType] = useState<'fixed_days' | 'flexible_count'>('flexible_count')
  const [enrollHybridDays, setEnrollHybridDays] = useState<string[]>(['Wed', 'Fri'])
  const [enrollHybridCount, setEnrollHybridCount] = useState<number>(2)
  const [enrollShiftDate, setEnrollShiftDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [enrollShiftStart, setEnrollShiftStart] = useState('09:00')
  const [enrollShiftEnd, setEnrollShiftEnd] = useState('17:00')
  const [enrollShiftBreak, setEnrollShiftBreak] = useState(30)
  const [enrollShiftLabel, setEnrollShiftLabel] = useState('')
  const [selectedShiftTplId, setSelectedShiftTplId] = useState('')
  const [shiftTplName, setShiftTplName] = useState('')
  const [savingShiftTpl, setSavingShiftTpl] = useState(false)
  const [enrollWsIds, setEnrollWsIds] = useState<string[]>([])
  const [enrollDeptIds, setEnrollDeptIds] = useState<string[]>([])
  const [selectedPerks, setSelectedPerks] = useState<MemberPermission[]>([])
  const [enrollPerkScope, setEnrollPerkScope] = useState<'org' | 'branches'>('org')
  const [enrollSamePerks, setEnrollSamePerks] = useState(true)
  const [enrollBranchPerks, setEnrollBranchPerks] = useState<Record<string, MemberPermission[]>>({})
  const [chatModScope, setChatModScope] = useState<ChatModerationScope | ''>('')
  const [enrolling, setEnrolling] = useState(false)
  const [receipt, setReceipt] = useState<ProvisionedEmployeeReceipt | null>(null)
  const [copied, setCopied] = useState(false)

  const [editingMember, setEditingMember] = useState<OrgMember | null>(null)
  const [savingMember, setSavingMember] = useState(false)

  const effectiveEnrollWsIds = useMemo(
    () =>
      enrollWorkMode === 'remote'
        ? []
        : enrollWsIds.length > 0
          ? enrollWsIds
          : workspaces[0]?.id
            ? [workspaces[0].id]
            : [],
    [enrollWorkMode, enrollWsIds, workspaces],
  )

  const workspaceMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces])
  const activeSet = useMemo(() => {
    const s = new Set<string>()
    for (const sess of attendanceSessions) {
      if (sess.status === 'checked_in' || sess.status === 'on_break') s.add(sess.employeeId)
    }
    return s
  }, [attendanceSessions])

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!displayName.trim() || !email.trim() || (enrollWorkMode !== 'remote' && effectiveEnrollWsIds.length === 0)) {
      toast.error('Enter name, email, and at least one workspace/branch.')
      return
    }
    if (!enrollShiftStart || !enrollShiftEnd || !enrollShiftDate) {
      toast.error('Mandatory shift schedule required: select date, start time, and end time.')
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
        role: enrollRole,
        workMode: enrollWorkMode,
        ...(enrollWorkMode === 'hybrid'
          ? {
              hybridModeType: enrollHybridType,
              hybridRemoteDays: enrollHybridDays,
              hybridRemoteDaysPerWeek: enrollHybridCount,
            }
          : {}),
        workspaceIds: effectiveEnrollWsIds,
        departmentIds: enrollDeptIds,
        permissions: selectedPerks,
        perkScope: enrollPerkScope,
        samePerksForAllBranches: enrollSamePerks,
        branchPermissions: enrollBranchPerks,
        chatModerationScope: chatModScope || undefined,
        primaryManagerId: actingMember?.id ?? members[0]?.id ?? '',
      })
      if (res.ok && res.receipt) {
        const shiftRes = await createShift({
          title: enrollShiftLabel.trim() || title.trim() || 'Opening Shift',
          workspaceId: effectiveEnrollWsIds[0] ?? workspaces[0]?.id ?? 'remote',
          teamId: enrollDeptIds[0] ?? '',
          assignedMemberId: res.receipt.memberId,
          date: enrollShiftDate,
          startTime: enrollShiftStart,
          endTime: enrollShiftEnd,
          breakMinutes: enrollShiftBreak,
          status: 'published',
        })
        if (!shiftRes.ok) {
          toast.error(shiftRes.error || 'Account created, but initial shift could not be scheduled.')
        }
        setReceipt(res.receipt)
        toast.success(`Provisioned ${res.receipt.displayName} & scheduled shift`)
        setDisplayName('')
        setEmail('')
        setWhatsappPhone('')
        setTempPassword(generateTempPassword())
        setEnrollRole('employee')
        setEnrollWsIds([])
        setEnrollDeptIds([])
        setSelectedPerks([])
        setEnrollPerkScope('org')
        setEnrollSamePerks(true)
        setEnrollBranchPerks({})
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
                value={enrollWorkMode}
                onChange={(e) => setEnrollWorkMode(e.target.value as 'onsite' | 'hybrid' | 'remote')}
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              >
                <option value="onsite">Work Mode · On-Site (Geofence)</option>
                <option value="hybrid">Work Mode · Hybrid</option>
                <option value="remote">Work Mode · Remote (Kickoff + Wrap-Up)</option>
              </select>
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

            {enrollWorkMode === 'hybrid' && (
              <HybridPolicyControls
                hybridModeType={enrollHybridType}
                onTypeChange={setEnrollHybridType}
                hybridRemoteDays={enrollHybridDays}
                onDaysChange={setEnrollHybridDays}
                hybridRemoteDaysPerWeek={enrollHybridCount}
                onCountChange={setEnrollHybridCount}
              />
            )}

            {/* Multi-Branch Selection */}
            {enrollWorkMode === 'remote' ? (
              <div className="border border-rule bg-paper-2 px-3 py-2 text-[12px] text-muted">
                Full Remote worker — no site or geofence assigned.
              </div>
            ) : (
            <div>
              <div className="mono-label mb-1.5">
                Assigned Workspaces &amp; Branches ({effectiveEnrollWsIds.length} selected)
              </div>
              <div className="flex flex-wrap gap-2">
                {workspaces.map((ws) => {
                  const selected = effectiveEnrollWsIds.includes(ws.id)
                  const parent = ws.parentWorkspaceId ? workspaceMap.get(ws.parentWorkspaceId) : undefined
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => {
                        const base = effectiveEnrollWsIds
                        const next = selected ? base.filter((id) => id !== ws.id) : [...base, ws.id]
                        if (next.length > 0) setEnrollWsIds(next)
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
            )}

            {/* Multi-Department Selection */}
            {departments.length > 0 && (
              <div>
                <div className="mono-label mb-1.5">
                  Assigned Branch Departments ({enrollDeptIds.length} selected)
                </div>
                <div className="flex flex-wrap gap-2">
                  {departments
                    .filter((d) => effectiveEnrollWsIds.length === 0 || effectiveEnrollWsIds.includes(d.workspaceId))
                    .map((d) => {
                      const selected = enrollDeptIds.includes(d.id)
                      const ws = workspaceMap.get(d.workspaceId)
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() =>
                            setEnrollDeptIds((prev) =>
                              prev.includes(d.id) ? prev.filter((id) => id !== d.id) : [...prev, d.id],
                            )
                          }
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
              </div>
            )}

            <RoleTemplateAndPerksPanel
              role={enrollRole}
              onRoleChange={setEnrollRole}
              perkScope={enrollPerkScope}
              onPerkScopeChange={setEnrollPerkScope}
              samePerksForAllBranches={enrollSamePerks}
              onSamePerksChange={setEnrollSamePerks}
              permissions={selectedPerks}
              onPermissionsChange={setSelectedPerks}
              branchPermissions={enrollBranchPerks}
              onBranchPermissionsChange={setEnrollBranchPerks}
              selectedWorkspaceIds={effectiveEnrollWsIds}
              workspaces={workspaces}
              roleTemplates={roleTemplates}
              onSaveTemplate={saveRoleTemplate}
              onDeleteTemplate={deleteRoleTemplate}
            />

            {/* Mandatory Initial Shift + Optional Shift Templates */}
            <div className="space-y-3 border-t border-rule pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="mono-label">Initial Shift Schedule (Mandatory)</span>
                <span className="font-mono text-[10px] text-orange">Required to provision account</span>
              </div>

              {/* Optional Shift Templates */}
              <div className="space-y-2 border border-rule bg-paper-2 p-3">
                <div className="mono-label">Shift Templates (Optional)</div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'builtin-morning', name: 'Morning', startTime: '09:00', endTime: '17:00', breakMinutes: 30, roleLabel: 'Morning Shift' },
                    { id: 'builtin-afternoon', name: 'Afternoon', startTime: '13:00', endTime: '21:00', breakMinutes: 30, roleLabel: 'Afternoon Shift' },
                  ].map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setSelectedShiftTplId(preset.id)
                        setEnrollShiftStart(preset.startTime)
                        setEnrollShiftEnd(preset.endTime)
                        setEnrollShiftBreak(preset.breakMinutes)
                        setEnrollShiftLabel(preset.roleLabel)
                      }}
                      className={cn(
                        'border px-2.5 py-1 font-mono text-[10px] uppercase',
                        selectedShiftTplId === preset.id
                          ? 'border-orange bg-orange/10 text-ink'
                          : 'border-rule bg-paper text-ink-2 hover:border-ink',
                      )}
                    >
                      {preset.name} ({preset.startTime}–{preset.endTime})
                    </button>
                  ))}
                  {shiftTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setSelectedShiftTplId(tpl.id)
                        setEnrollShiftStart(tpl.startTime)
                        setEnrollShiftEnd(tpl.endTime)
                        setEnrollShiftBreak(tpl.breakMinutes)
                        setEnrollShiftLabel(tpl.roleLabel ?? tpl.name)
                      }}
                      className={cn(
                        'border px-2.5 py-1 font-mono text-[10px] uppercase',
                        selectedShiftTplId === tpl.id
                          ? 'border-orange bg-orange/10 text-ink'
                          : 'border-rule bg-paper text-ink-2 hover:border-ink',
                      )}
                    >
                      {tpl.name} ({tpl.startTime}–{tpl.endTime})
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={shiftTplName}
                    onChange={(e) => setShiftTplName(e.target.value)}
                    placeholder="Save current shift as template (optional)…"
                    className="min-h-[34px] flex-1 min-w-[200px] border border-rule bg-paper px-2.5 text-[12px] text-ink"
                  />
                  <button
                    type="button"
                    disabled={savingShiftTpl}
                    onClick={async () => {
                      const trimmed = shiftTplName.trim()
                      if (!trimmed || !enrollShiftStart || !enrollShiftEnd) {
                        toast.error('Enter a template name and valid start/end times.')
                        return
                      }
                      setSavingShiftTpl(true)
                      try {
                        await saveShiftTemplate({
                          name: trimmed,
                          startTime: enrollShiftStart,
                          endTime: enrollShiftEnd,
                          breakMinutes: enrollShiftBreak,
                          roleLabel: enrollShiftLabel.trim() || trimmed,
                        })
                        setShiftTplName('')
                      } finally {
                        setSavingShiftTpl(false)
                      }
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1.5 border border-rule-2 bg-white px-3 font-mono text-[10px] uppercase text-ink hover:border-ink disabled:opacity-50"
                  >
                    <BookmarkPlus className="size-3.5 text-orange" /> Save Shift Template
                  </button>
                  {shiftTemplates.find((t) => t.id === selectedShiftTplId) && (
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteShiftTemplate(selectedShiftTplId)
                        setSelectedShiftTplId('')
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 border border-rule bg-white px-2.5 font-mono text-[10px] uppercase text-red hover:border-red"
                    >
                      <Trash2 className="size-3" /> Delete
                    </button>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="mono-label mb-1 block" htmlFor="enroll-shift-date">
                    Shift Date *
                  </label>
                  <input
                    id="enroll-shift-date"
                    type="date"
                    value={enrollShiftDate}
                    onChange={(e) => setEnrollShiftDate(e.target.value)}
                    className="min-h-[38px] w-full border border-rule bg-paper px-2.5 text-[12px] text-ink"
                  />
                </div>
                <TimePicker24
                  id="enroll-shift-start"
                  label="Shift Start *"
                  value={enrollShiftStart}
                  onChange={setEnrollShiftStart}
                />
                <TimePicker24
                  id="enroll-shift-end"
                  label="Shift End *"
                  value={enrollShiftEnd}
                  onChange={setEnrollShiftEnd}
                />
                <div>
                  <label className="mono-label mb-1 block" htmlFor="enroll-shift-break">
                    Break (mins)
                  </label>
                  <input
                    id="enroll-shift-break"
                    type="number"
                    min={0}
                    max={180}
                    value={enrollShiftBreak}
                    onChange={(e) => setEnrollShiftBreak(Math.max(0, Number(e.target.value) || 0))}
                    className="min-h-[38px] w-full border border-rule bg-paper px-2.5 font-mono text-[12px] text-ink"
                  />
                </div>
                <div>
                  <label className="mono-label mb-1 block" htmlFor="enroll-shift-label">
                    Shift Label
                  </label>
                  <input
                    id="enroll-shift-label"
                    type="text"
                    value={enrollShiftLabel}
                    onChange={(e) => setEnrollShiftLabel(e.target.value)}
                    placeholder="e.g. Opening Shift"
                    className="min-h-[38px] w-full border border-rule bg-paper px-2.5 text-[12px] text-ink"
                  />
                </div>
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
            {/* Name, Title, WhatsApp & Primary Supervisor */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-mem-name">
                  Full name
                </label>
                <input
                  id="edit-mem-name"
                  type="text"
                  value={editingMember.displayName}
                  onChange={(e) => setEditingMember({ ...editingMember, displayName: e.target.value })}
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
                />
              </div>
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

            {/* Work Mode + Chat Moderation */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mono-label mb-1 block" htmlFor="edit-work-mode">
                  Work Mode
                </label>
                <select
                  id="edit-work-mode"
                  value={editingMember.workMode ?? 'onsite'}
                  onChange={(e) => {
                    const nextMode = e.target.value as 'onsite' | 'hybrid' | 'remote'
                    setEditingMember({
                      ...editingMember,
                      workMode: nextMode,
                      ...(nextMode === 'remote' ? { workspaceIds: [] } : {}),
                    })
                  }}
                  className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[12px] text-ink"
                >
                  <option value="onsite">On-Site (Strict Geofence + ManagerKey)</option>
                  <option value="hybrid">Hybrid (Scheduled / X Remote Days + Free On-Site)</option>
                  <option value="remote">Remote (No Site / No Geofence)</option>
                </select>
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

            {(editingMember.workMode ?? 'onsite') === 'hybrid' && (
              <HybridPolicyControls
                hybridModeType={editingMember.hybridModeType ?? 'flexible_count'}
                onTypeChange={(t) => setEditingMember({ ...editingMember, hybridModeType: t })}
                hybridRemoteDays={editingMember.hybridRemoteDays ?? ['Wed', 'Fri']}
                onDaysChange={(days) => setEditingMember({ ...editingMember, hybridRemoteDays: days })}
                hybridRemoteDaysPerWeek={editingMember.hybridRemoteDaysPerWeek ?? 2}
                onCountChange={(n) => setEditingMember({ ...editingMember, hybridRemoteDaysPerWeek: n })}
              />
            )}

            {/* Attendance Policy Time Controls */}
            <div className="border border-rule bg-paper-2 p-3 space-y-2.5">
              <div className="mono-label">Attendance Policy Time Controls (24h)</div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <TimePicker24
                  id="edit-win-start"
                  label="Eligible From"
                  hint="Earliest clock-in"
                  value={editingMember.attendanceWindowStart ?? ''}
                  onChange={(v) => setEditingMember({ ...editingMember, attendanceWindowStart: v })}
                />
                <TimePicker24
                  id="edit-core-start"
                  label="Compulsory Start"
                  hint="Core presence starts"
                  value={editingMember.compulsoryPeriodStart ?? ''}
                  onChange={(v) => setEditingMember({ ...editingMember, compulsoryPeriodStart: v })}
                />
                <TimePicker24
                  id="edit-core-end"
                  label="Compulsory End"
                  hint="Core presence ends"
                  value={editingMember.compulsoryPeriodEnd ?? ''}
                  onChange={(v) => setEditingMember({ ...editingMember, compulsoryPeriodEnd: v })}
                />
                <TimePicker24
                  id="edit-half-day"
                  label="Half-Day Starts At"
                  hint="Clock-in ≥ this = Half Day"
                  value={editingMember.halfDayCutoff ?? ''}
                  onChange={(v) => setEditingMember({ ...editingMember, halfDayCutoff: v })}
                />
                <TimePicker24
                  id="edit-win-end"
                  label="Lock / Cutoff"
                  hint="Blocked after this time"
                  value={editingMember.attendanceWindowEnd ?? ''}
                  onChange={(v) => setEditingMember({ ...editingMember, attendanceWindowEnd: v })}
                />
              </div>
            </div>

            <RoleTemplateAndPerksPanel
              role={editingMember.role === 'owner' ? 'admin' : editingMember.role}
              isOwnerTarget={editingMember.role === 'owner'}
              onRoleChange={(nextRole) => setEditingMember({ ...editingMember, role: nextRole })}
              perkScope={editingMember.perkScope ?? 'org'}
              onPerkScopeChange={(nextScope) => setEditingMember({ ...editingMember, perkScope: nextScope })}
              samePerksForAllBranches={editingMember.samePerksForAllBranches ?? true}
              onSamePerksChange={(same) => setEditingMember({ ...editingMember, samePerksForAllBranches: same })}
              permissions={editingMember.permissions}
              onPermissionsChange={(nextPerks) => setEditingMember({ ...editingMember, permissions: nextPerks })}
              branchPermissions={editingMember.branchPermissions ?? {}}
              onBranchPermissionsChange={(nextBranchPerks) =>
                setEditingMember({ ...editingMember, branchPermissions: nextBranchPerks })
              }
              selectedWorkspaceIds={editingMember.workspaceIds}
              workspaces={workspaces}
              roleTemplates={roleTemplates}
              onSaveTemplate={saveRoleTemplate}
              onDeleteTemplate={deleteRoleTemplate}
            />

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                disabled={savingMember}
                onClick={async () => {
                  setSavingMember(true)
                  try {
                    const saved = await updateMemberAssignments(editingMember.id, {
                      displayName: editingMember.displayName.trim() || editingMember.displayName,
                      title: editingMember.title,
                      whatsappPhone: editingMember.whatsappPhone ?? '',
                      primaryManagerId: editingMember.primaryManagerId ?? '',
                      ...(editingMember.role !== 'owner' ? { role: editingMember.role } : {}),
                      workspaceIds: editingMember.workspaceIds,
                      departmentIds: editingMember.departmentIds,
                      workMode: editingMember.workMode ?? 'onsite',
                      ...(editingMember.workMode === 'hybrid'
                        ? {
                            hybridModeType: editingMember.hybridModeType ?? 'flexible_count',
                            hybridRemoteDays: editingMember.hybridRemoteDays ?? ['Wed', 'Fri'],
                            hybridRemoteDaysPerWeek: editingMember.hybridRemoteDaysPerWeek ?? 2,
                          }
                        : {}),
                      attendanceWindowStart: editingMember.attendanceWindowStart ?? '',
                      compulsoryPeriodStart: editingMember.compulsoryPeriodStart ?? '',
                      compulsoryPeriodEnd: editingMember.compulsoryPeriodEnd ?? '',
                      halfDayCutoff: editingMember.halfDayCutoff ?? '',
                      attendanceWindowEnd: editingMember.attendanceWindowEnd ?? '',
                      permissions: editingMember.permissions,
                      perkScope: editingMember.perkScope ?? 'org',
                      samePerksForAllBranches: editingMember.samePerksForAllBranches ?? true,
                      branchPermissions: editingMember.branchPermissions ?? {},
                      ...(editingMember.chatModerationScope
                        ? { chatModerationScope: editingMember.chatModerationScope }
                        : {}),
                    })
                    if (saved) {
                      setEditingMember(null)
                    }
                  } finally {
                    setSavingMember(false)
                  }
                }}
                className="min-h-[40px] bg-ink px-5 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
              >
                {savingMember ? 'Saving…' : 'Save All Member Changes'}
              </button>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="min-h-[40px] border border-rule bg-paper px-4 font-mono text-[10px] uppercase text-muted hover:text-ink"
              >
                Cancel
              </button>
            </div>
          </div>
        </SectionCard>
      )}

      <SectionCard title="All members" eyebrow="Roster">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="whitespace-nowrap border-b border-rule font-mono text-[11px] uppercase text-muted">
                <th className="py-2 pr-3">Name</th>
                <th className="hidden py-2 pr-3 lg:table-cell">Role</th>
                <th className="hidden py-2 pr-3 lg:table-cell">Sites</th>
                <th className="hidden py-2 pr-3 lg:table-cell">Perks</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {members.map((m) => {
                const site = workspaceMap.get(m.workspaceIds[0])
                const onShift = activeSet.has(m.id)
                const isPerBranch = m.perkScope === 'branches' && m.samePerksForAllBranches === false
                return (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 font-medium text-ink">{m.displayName}</td>
                    <td className="hidden py-2.5 pr-3 capitalize text-ink-2 lg:table-cell">
                      {m.role} · {m.title}
                    </td>
                    <td className="hidden py-2.5 pr-3 text-muted lg:table-cell">
                      {site?.name ?? '—'}
                      {m.workspaceIds.length > 1 ? ` +${m.workspaceIds.length - 1}` : ''}
                    </td>
                    <td className="hidden py-2.5 pr-3 font-mono text-[11px] text-muted lg:table-cell">
                      {isPerBranch
                        ? `Per-branch (${Object.keys(m.branchPermissions ?? {}).length})`
                        : `${m.permissions.length} perk${m.permissions.length === 1 ? '' : 's'}${
                            m.perkScope === 'branches' ? ' · branches' : ''
                          }`}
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
                          <Shield className="size-3 text-orange" /> Manage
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
