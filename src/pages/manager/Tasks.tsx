import { useMemo, useState } from 'react'
import { Check, Plus, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import type { Task } from '@/types/crewos'
import { cn } from '@/lib/utils'

export default function ManagerTasks() {
  const { tasks, handovers, members, workspaces, createTask, updateTaskProgress } = useCrewOS()

  const [showCreate, setShowCreate] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState<Task['priority']>('medium')
  const [assigneeId, setAssigneeId] = useState('')
  const [workspaceId, setWorkspaceId] = useState('')
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [checklistText, setChecklistText] = useState('')
  const [saving, setSaving] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'all' | 'submitted' | 'overdue' | 'rework'>('all')

  const today = new Date().toISOString().slice(0, 10)
  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])
  const workspaceMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces])

  const isOverdue = (t: Task) => t.dueDate < today && t.status !== 'verified' && t.status !== 'submitted'
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter === 'submitted') return t.status === 'submitted'
      if (statusFilter === 'rework') return t.status === 'rework'
      if (statusFilter === 'overdue') return isOverdue(t)
      return true
    })
  }, [tasks, statusFilter, today])

  const completedCount = tasks.filter((t) => t.status === 'submitted' || t.status === 'verified').length

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    const empId = assigneeId || members[0]?.id
    const wsId = workspaceId || workspaces[0]?.id
    if (!title.trim() || !empId || !wsId) return

    setSaving(true)
    try {
      const labels = checklistText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
      await createTask({
        title: title.trim(),
        description: description.trim(),
        priority,
        workspaceId: wsId,
        assigneeMemberId: empId,
        dueDate,
        checklistLabels: labels,
      })
      toast.success('Task assigned')
      setTitle('')
      setDescription('')
      setChecklistText('')
      setShowCreate(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Manager"
        title="Crew Tasks"
        meta={`${completedCount}/${tasks.length} submitted or verified`}
        actions={
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex min-h-[38px] items-center gap-1.5 bg-ink px-3.5 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange"
          >
            <Plus className="size-3.5" /> Assign task
          </button>
        }
      />

      {showCreate && (
        <SectionCard title="New shift task" eyebrow="Checklist & verification">
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Task title"
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <select
                value={assigneeId || members[0]?.id || ''}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName}
                  </option>
                ))}
              </select>
              <select
                value={workspaceId || workspaces[0]?.id || ''}
                onChange={(e) => setWorkspaceId(e.target.value)}
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Task['priority'])}
                  className="min-h-[40px] border border-rule bg-paper px-2 text-[13px] text-ink"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="min-h-[40px] border border-rule bg-paper px-2 text-[12px] text-ink"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Instructions (optional)"
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <textarea
                rows={2}
                value={checklistText}
                onChange={(e) => setChecklistText(e.target.value)}
                placeholder="Checklist items (one per line)"
                className="border border-rule bg-paper p-2.5 text-[13px] text-ink"
              />
            </div>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="min-h-[40px] bg-ink px-5 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange disabled:opacity-50"
            >
              {saving ? 'Assigning…' : 'Create & assign'}
            </button>
          </form>
        </SectionCard>
      )}

      {handovers.some((h) => h.pendingItems.length > 0) && (
        <SectionCard title="Handover Pending Items" eyebrow="From outgoing shifts">
          <ul className="divide-y divide-rule">
            {handovers
              .filter((h) => h.pendingItems.length > 0)
              .slice(0, 3)
              .flatMap((h) =>
                h.pendingItems.map((item, idx) => (
                  <li key={`${h.id}_${idx}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <div className="text-[13px] font-medium text-ink">{item}</div>
                      <div className="font-mono text-[10px] text-muted">
                        Handover by {h.authorName} · {workspaceMap.get(h.workspaceId)?.name ?? 'Site'} · {h.shiftDate}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await createTask({
                          title: item,
                          description: `From ${h.authorName}'s shift handover (${h.shiftDate})`,
                          priority: 'medium',
                          workspaceId: h.workspaceId,
                          assigneeMemberId: members[0]?.id ?? h.authorMemberId,
                          dueDate: today,
                          checklistLabels: [],
                        })
                        toast.success('Converted handover item to task')
                      }}
                      className="border border-rule-2 bg-white px-2.5 py-1 font-mono text-[10px] uppercase text-ink hover:border-ink"
                    >
                      Convert to task
                    </button>
                  </li>
                )),
              )}
          </ul>
        </SectionCard>
      )}

      <SectionCard
        title="All site tasks"
        eyebrow="Checklist & verification"
        action={
          <div className="flex border border-rule bg-paper">
            {(['all', 'submitted', 'overdue', 'rework'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={cn(
                  'px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em]',
                  statusFilter === f ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
                )}
              >
                {f}
              </button>
            ))}
          </div>
        }
      >
        {filteredTasks.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">No tasks match this filter.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {filteredTasks.map((t) => {
              const emp = memberMap.get(t.assigneeMemberId)
              const site = workspaceMap.get(t.workspaceId)
              const done = t.status === 'submitted' || t.status === 'verified'
              const overdue = isOverdue(t)
              return (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className={cn('text-[14px] font-medium', done ? 'text-ink' : 'text-ink')}>
                      {t.title}
                    </div>
                    <div className="font-mono text-[11px] text-muted">
                      {emp?.displayName ?? 'Unassigned'} · {site?.name ?? 'Site'} · Due {t.dueDate} ·{' '}
                      <span className="uppercase">{t.status.replace('_', ' ')}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {overdue && <Tag tone="red">Overdue</Tag>}
                    {(t.priority === 'high' || t.priority === 'urgent') && (
                      <Tag tone={t.priority === 'urgent' ? 'red' : 'orange'}>{t.priority}</Tag>
                    )}
                    {t.status === 'submitted' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void updateTaskProgress(t.id, 'verified', t.checklistItems, 'Verified')}
                          className="inline-flex h-8 items-center gap-1 border border-rule bg-white px-2.5 font-mono text-[10px] uppercase text-green hover:border-green"
                        >
                          <Check className="size-3" /> Verify
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void updateTaskProgress(t.id, 'rework', t.checklistItems, 'Please double check steps.')
                          }
                          className="inline-flex h-8 items-center gap-1 border border-rule bg-white px-2.5 font-mono text-[10px] uppercase text-amber hover:border-amber"
                        >
                          <RotateCcw className="size-3" /> Rework
                        </button>
                      </>
                    )}
                    {t.status === 'verified' && <Tag tone="green">Verified</Tag>}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}
