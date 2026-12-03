import { useMemo, useState } from 'react'
import { Check, CheckCircle2, MessageSquareWarning } from 'lucide-react'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import type { ChecklistItem, Task } from '@/types/crewos'
import { cn } from '@/lib/utils'

export default function EmployeeTasks() {
  const { actingMember, tasks, workspaces, updateTaskProgress } = useCrewOS()
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('all')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})

  const workspaceMap = useMemo(() => new Map(workspaces.map((w) => [w.id, w.name])), [workspaces])

  const myTasks = useMemo(() => {
    if (!actingMember) return []
    return tasks.filter((t) => t.assigneeMemberId === actingMember.id)
  }, [actingMember, tasks])

  const isTaskDone = (t: Task) => t.status === 'submitted' || t.status === 'verified'

  const filtered = useMemo(() => {
    return myTasks.filter((t) => {
      const done = isTaskDone(t)
      if (filter === 'open') return !done
      if (filter === 'done') return done
      return true
    })
  }, [myTasks, filter])

  const completedCount = myTasks.filter(isTaskDone).length

  const handleToggleTask = async (task: Task) => {
    setBusyId(task.id)
    try {
      const done = isTaskDone(task)
      const nextChecklist = task.checklistItems.map((c) => ({ ...c, done: !done }))
      await updateTaskProgress(task.id, done ? 'open' : 'submitted', nextChecklist)
    } finally {
      setBusyId(null)
    }
  }

  const handleToggleChecklistItem = async (task: Task, item: ChecklistItem) => {
    setBusyId(task.id)
    try {
      const nextChecklist = task.checklistItems.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c))
      const allDone = nextChecklist.length > 0 && nextChecklist.every((c) => c.done)
      const nextStatus: Task['status'] = allDone
        ? 'submitted'
        : nextChecklist.some((c) => c.done)
          ? 'in_progress'
          : 'open'
      await updateTaskProgress(task.id, nextStatus, nextChecklist)
    } finally {
      setBusyId(null)
    }
  }

  if (!actingMember) return null

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Employee"
        title="Shift Tasks"
        meta={`${completedCount} of ${myTasks.length} completed`}
        actions={
          <div className="flex border border-rule bg-paper">
            {(['all', 'open', 'done'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={cn(
                  'min-h-[36px] px-3 font-mono text-[11px] uppercase tracking-[0.08em]',
                  filter === f ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
                )}
              >
                {f}
              </button>
            ))}
          </div>
        }
      />

      <SectionCard title="Assigned checklist" eyebrow="Tasks & SOP steps">
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-muted">No tasks match this filter.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {filtered.map((t) => {
              const done = isTaskDone(t)
              const wsName = workspaceMap.get(t.workspaceId) ?? 'Workspace'
              return (
                <li key={t.id} className="py-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => void handleToggleTask(t)}
                      className="flex min-h-[40px] flex-1 items-start gap-3 text-left disabled:opacity-60"
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex size-5 shrink-0 items-center justify-center border transition-colors',
                          done ? 'border-green bg-green text-white' : 'border-rule-2 bg-white hover:border-ink',
                        )}
                      >
                        {done && <Check className="size-3.5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className={cn('text-[14px] font-medium', done ? 'line-through text-muted' : 'text-ink')}>
                          {t.title}
                        </div>
                        {t.description && <p className="mt-0.5 text-[12px] text-muted">{t.description}</p>}
                        <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px] text-muted">
                          <span>{wsName}</span>
                          <span>·</span>
                          <span>Due {t.dueDate}</span>
                          <span>·</span>
                          <span className="uppercase">{t.status.replace('_', ' ')}</span>
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2">
                      {(t.priority === 'high' || t.priority === 'urgent') && (
                        <Tag tone={t.priority === 'urgent' ? 'red' : 'orange'}>{t.priority}</Tag>
                      )}
                      {t.status === 'verified' && (
                        <Tag tone="green">
                          <CheckCircle2 className="size-3" /> Verified
                        </Tag>
                      )}
                      {t.status === 'rework' && <Tag tone="red">Rework</Tag>}
                    </div>
                  </div>

                  {t.checklistItems.length > 0 && (
                    <div className="ml-8 mt-2.5 space-y-1.5 border-l border-rule pl-3">
                      {t.checklistItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => void handleToggleChecklistItem(t, item)}
                          className="flex w-full items-center gap-2.5 py-1 text-left text-[13px]"
                        >
                          <span
                            className={cn(
                              'flex size-4 shrink-0 items-center justify-center border',
                              item.done ? 'border-green bg-green text-white' : 'border-rule-2 bg-white',
                            )}
                          >
                            {item.done && <Check className="size-3" />}
                          </span>
                          <span className={item.done ? 'line-through text-muted' : 'text-ink-2'}>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {t.verificationComment && (
                    <div className="ml-8 mt-2 flex items-start gap-2 border border-rule bg-paper-2 px-3 py-2 text-[12px] text-ink-2">
                      <MessageSquareWarning className="mt-0.5 size-3.5 shrink-0 text-orange" />
                      <span>Note: {t.verificationComment}</span>
                    </div>
                  )}

                  {t.status !== 'verified' && (
                    <div className="ml-8 mt-2 flex gap-2">
                      <input
                        type="text"
                        value={noteDrafts[t.id] ?? ''}
                        onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                        placeholder="Add progress note for supervisor…"
                        className="min-h-[34px] flex-1 border border-rule bg-paper px-2.5 text-[12px] text-ink"
                      />
                      <button
                        type="button"
                        disabled={busyId === t.id || !(noteDrafts[t.id] ?? '').trim()}
                        onClick={async () => {
                          const comment = (noteDrafts[t.id] ?? '').trim()
                          if (!comment) return
                          setBusyId(t.id)
                          try {
                            await updateTaskProgress(t.id, t.status, t.checklistItems, comment)
                            setNoteDrafts((prev) => ({ ...prev, [t.id]: '' }))
                          } finally {
                            setBusyId(null)
                          }
                        }}
                        className="border border-rule-2 bg-white px-2.5 font-mono text-[10px] uppercase text-ink hover:border-ink disabled:opacity-50"
                      >
                        Save note
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}
