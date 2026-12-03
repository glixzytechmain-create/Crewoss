import { useEffect, useMemo, useRef, useState } from 'react'
import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { Flag, ListPlus, Lock, MessageSquarePlus, Pin, Plus, Reply, Send, Settings2, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatusDot, Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import { auth, db, getAuthHeader } from '@/lib/firebase'
import type { Channel, ChannelMessage, Task } from '@/types/crewos'
import { cn } from '@/lib/utils'

function formatMessageTime(createdAt: unknown): string {
  if (!createdAt) return 'Now'
  const maybeTs = createdAt as { toDate?: () => Date; seconds?: number }
  let d: Date | null = null
  if (typeof maybeTs?.toDate === 'function') {
    d = maybeTs.toDate()
  } else if (typeof maybeTs?.seconds === 'number') {
    d = new Date(maybeTs.seconds * 1000)
  } else if (typeof createdAt === 'string') {
    d = new Date(createdAt)
  }
  if (!d || Number.isNaN(d.getTime())) return 'Now'
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function getTimestampMillis(createdAt: unknown): number {
  if (!createdAt) return Date.now()
  const maybeTs = createdAt as { toMillis?: () => number; seconds?: number }
  if (typeof maybeTs?.toMillis === 'function') return maybeTs.toMillis()
  if (typeof maybeTs?.seconds === 'number') return maybeTs.seconds * 1000
  if (typeof createdAt === 'string') return new Date(createdAt).getTime() || 0
  return 0
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'CR'
  )
}

type PostPreset = 'everyone' | 'mods_only' | 'admins_only'

function getPostPreset(postRoles: string[]): PostPreset {
  if (postRoles.includes('employee')) return 'everyone'
  if (postRoles.includes('manager')) return 'mods_only'
  return 'admins_only'
}

const PRESET_ROLES: Record<PostPreset, string[]> = {
  everyone: ['owner', 'admin', 'manager', 'employee'],
  mods_only: ['owner', 'admin', 'manager'],
  admins_only: ['owner', 'admin'],
}

export default function EmployeeChat() {
  const {
    org,
    actingMember,
    isAdmin,
    hasPerk,
    members,
    channels,
    departments,
    workspaces,
    canModerateChannel,
    createChannel,
    createTask,
    updateChannelSettings,
    togglePinMessage,
    moderateDeleteMessage,
    ensureSmartFunnelChannels,
  } = useCrewOS()

  const visibleChannels = useMemo(() => {
    if (!actingMember) return []
    const myBranchIds = new Set(actingMember.workspaceIds)
    const myParentWsIds = new Set(
      workspaces
        .filter((w) => myBranchIds.has(w.id) && w.parentWorkspaceId)
        .map((w) => w.parentWorkspaceId!),
    )

    return channels.filter((ch) => {
      if (isAdmin) return true
      if (ch.kind === 'announcement') return true
      if (ch.kind === 'workspace') {
        return !ch.workspaceId || myBranchIds.has(ch.workspaceId) || myParentWsIds.has(ch.workspaceId)
      }
      if (ch.kind === 'branch') {
        return !!ch.workspaceId && myBranchIds.has(ch.workspaceId)
      }
      if (ch.kind === 'department') {
        const inBranch = !ch.workspaceId || myBranchIds.has(ch.workspaceId)
        const inDept = !!ch.scopeId && actingMember.departmentIds.includes(ch.scopeId)
        const isDeptMod =
          actingMember.chatModerationScope === 'entire_workspace' ||
          (actingMember.chatModerationScope === 'department_hierarchy' &&
            !!ch.scopeId &&
            actingMember.departmentIds.includes(ch.scopeId)) ||
          (actingMember.chatModerationScope === 'custom_departments' &&
            !!ch.scopeId &&
            (actingMember.chatModerationDepartmentIds ?? []).includes(ch.scopeId))
        return inBranch && (inDept || isDeptMod)
      }
      return ch.memberIds.includes(actingMember.id)
    })
  }, [actingMember, channels, workspaces, isAdmin])

  useEffect(() => {
    if (!actingMember || (!isAdmin && !hasPerk('manage_channels'))) return
    if (workspaces.length === 0) return
    void ensureSmartFunnelChannels(true)
  }, [actingMember, isAdmin, hasPerk, workspaces.length, departments.length, ensureSmartFunnelChannels])

  const [chatSearch, setChatSearch] = useState('')
  const filteredVisibleChannels = useMemo(() => {
    const q = chatSearch.trim().toLowerCase()
    if (!q) return visibleChannels
    return visibleChannels.filter((c) => c.name.toLowerCase().includes(q) || c.kind.toLowerCase().includes(q))
  }, [visibleChannels, chatSearch])

  const [activeId, setActiveId] = useState<string>('')
  const activeChannel: Channel | undefined = useMemo(
    () => visibleChannels.find((c) => c.id === activeId) ?? visibleChannels[0],
    [visibleChannels, activeId],
  )

  const [messages, setMessages] = useState<ChannelMessage[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showNewChannel, setShowNewChannel] = useState(false)
  const [showNewDm, setShowNewDm] = useState(false)
  const [dmMemberIds, setDmMemberIds] = useState<string[]>([])
  const [newName, setNewName] = useState('')
  const [newKind, setNewKind] = useState<'workspace' | 'department' | 'announcement'>('workspace')
  const [newScopeId, setNewScopeId] = useState('')
  const [newWorkspaceId, setNewWorkspaceId] = useState('')
  const [taskDraft, setTaskDraft] = useState<{
    title: string
    description: string
    priority: Task['priority']
    dueDate: string
    workspaceId: string
    assigneeMemberId: string
  } | null>(null)
  const [draftingTask, setDraftingTask] = useState(false)
  const [replyTarget, setReplyTarget] = useState<ChannelMessage | null>(null)
  const [aiAssistBusy, setAiAssistBusy] = useState(false)
  const [aiAssistOutput, setAiAssistOutput] = useState<{ label: string; text: string } | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!org?.id || !activeChannel?.id) {
      setMessages([])
      return
    }
    const q = query(
      collection(db, 'orgs', org.id, 'channels', activeChannel.id, 'messages'),
      where('orgId', '==', org.id),
      where('channelId', '==', activeChannel.id),
    )
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChannelMessage, 'id'>) }))
          .filter((m) => !m.deleted)
          .sort((a, b) => getTimestampMillis(a.createdAt) - getTimestampMillis(b.createdAt))
        setMessages(rows)
      },
      (err) => {
        if (!auth.currentUser) return
        console.warn('Chat snapshot warning:', err.message)
      },
    )
    return () => unsub()
  }, [org?.id, activeChannel?.id])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, activeChannel?.id])

  if (!actingMember || !org) return null

  const canModActive = activeChannel ? canModerateChannel(activeChannel) : false
  const canPostActive = activeChannel
    ? canModActive || activeChannel.postRoles.includes(actingMember.role)
    : false
  const pinnedMessages = messages.filter((m) => m.pinned)

  const canDraftTask = isAdmin || actingMember.role === 'manager' || hasPerk('manage_tasks')

  const handleDraftTaskFromMessage = async (bodyText: string) => {
    setDraftingTask(true)
    try {
      const headers = await getAuthHeader()
      const res = await fetch('/api/ai/chat-to-task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          messageBody: bodyText,
          workspaces: workspaces.map((w) => ({ id: w.id, name: w.name })),
          members: members.map((m) => ({ id: m.id, displayName: m.displayName, workspaceIds: m.workspaceIds })),
        }),
      })
      const json = await res.json()
      if (json.draft) {
        setTaskDraft({
          title: json.draft.title || bodyText.slice(0, 72),
          description: json.draft.description || bodyText,
          priority: (json.draft.priority || 'medium') as Task['priority'],
          dueDate: json.draft.dueDate || new Date().toISOString().slice(0, 10),
          workspaceId: json.draft.workspaceId || workspaces[0]?.id || '',
          assigneeMemberId: json.draft.assigneeMemberId || members[0]?.id || '',
        })
      }
    } catch {
      toast.error('Unable to draft task from message.')
    } finally {
      setDraftingTask(false)
    }
  }

  const handleConfirmTaskDraft = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!taskDraft || !taskDraft.title.trim()) return
    await createTask({
      title: taskDraft.title.trim(),
      description: taskDraft.description.trim(),
      priority: taskDraft.priority,
      workspaceId: taskDraft.workspaceId || workspaces[0]?.id || '',
      assigneeMemberId: taskDraft.assigneeMemberId || members[0]?.id || '',
      dueDate: taskDraft.dueDate,
      checklistLabels: [],
    })
    toast.success('Task created from chat message')
    setTaskDraft(null)
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeChannel || !draft.trim() || !canPostActive || sending) return
    setSending(true)
    try {
      await addDoc(collection(db, 'orgs', org.id, 'channels', activeChannel.id, 'messages'), {
        orgId: org.id,
        channelId: activeChannel.id,
        authorMemberId: actingMember.id,
        authorName: actingMember.displayName,
        authorRole: actingMember.role,
        body: draft.trim(),
        pinned: false,
        deleted: false,
        ...(replyTarget
          ? {
              replyToId: replyTarget.id,
              replyPreview: `${replyTarget.authorName}: ${replyTarget.body.slice(0, 80)}`,
            }
          : {}),
        createdAt: serverTimestamp(),
      })
      setDraft('')
      setReplyTarget(null)
    } finally {
      setSending(false)
    }
  }

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    await createChannel({
      name: newName.trim().toLowerCase().replace(/\s+/g, '-'),
      kind: newKind,
      description: `${newKind} channel`,
      scopeId: newKind === 'department' ? newScopeId || departments[0]?.id : undefined,
      workspaceId: newKind === 'workspace' ? newWorkspaceId || workspaces[0]?.id : undefined,
    })
    setNewName('')
    setShowNewChannel(false)
  }

  const handleCreateDm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (dmMemberIds.length === 0) return
    const names = dmMemberIds
      .map((id) => members.find((m) => m.id === id)?.displayName.split(' ')[0] ?? 'Crew')
      .slice(0, 3)
      .join('-')
    await createChannel({
      name: `dm-${names}`,
      kind: 'direct',
      description: `Direct conversation`,
      memberIds: dmMemberIds,
    })
    setDmMemberIds([])
    setShowNewDm(false)
    toast.success('Direct message created')
  }

  const handleToggleReaction = async (m: ChannelMessage, emoji: string) => {
    if (!activeChannel) return
    const current = m.reactions ?? {}
    const list = current[emoji] ?? []
    const nextList = list.includes(actingMember.id)
      ? list.filter((id) => id !== actingMember.id)
      : [...list, actingMember.id]
    await updateDoc(doc(db, 'orgs', org.id, 'channels', activeChannel.id, 'messages', m.id), {
      reactions: { ...current, [emoji]: nextList },
    })
  }

  const handleReportMessage = async (m: ChannelMessage) => {
    if (!activeChannel) return
    await updateDoc(doc(db, 'orgs', org.id, 'channels', activeChannel.id, 'messages', m.id), {
      reportedBy: arrayUnion(actingMember.id),
    })
    toast.success('Message flagged for moderator review')
  }

  const handleCommsAssist = async (action: 'summarize' | 'rewrite' | 'translate') => {
    if (!activeChannel) return
    if (action !== 'summarize' && !draft.trim()) {
      toast.error('Type a message draft first.')
      return
    }
    setAiAssistBusy(true)
    try {
      const headers = await getAuthHeader()
      const res = await fetch('/api/ai/comms-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          action,
          text: draft,
          messages: messages.slice(-20).map((m) => ({ authorName: m.authorName, body: m.body })),
          targetLanguage: 'Spanish',
        }),
      })
      const json = await res.json()
      if (json.outputText) {
        setAiAssistOutput({ label: json.label || 'AI Draft', text: json.outputText })
      }
    } finally {
      setAiAssistBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Smart Funnel Comms"
        title="Team Chat"
        meta={`${visibleChannels.length} channel${visibleChannels.length === 1 ? '' : 's'} · Workspace & Department rooms`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNewDm((v) => !v)}
              className="inline-flex min-h-[36px] items-center gap-1.5 border border-rule-2 bg-white px-3 font-mono text-[10px] uppercase tracking-[0.08em] text-ink hover:border-ink"
            >
              <MessageSquarePlus className="size-3.5 text-orange" /> Direct Message
            </button>
            {(isAdmin || actingMember.role === 'manager') && (
              <>
                <button
                  type="button"
                  onClick={() => void ensureSmartFunnelChannels()}
                  className="min-h-[36px] border border-rule-2 bg-white px-3 font-mono text-[10px] uppercase tracking-[0.08em] text-ink hover:border-ink"
                >
                  Sync rooms
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewChannel((v) => !v)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 bg-ink px-3 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange"
                >
                  <Plus className="size-3.5" /> Channel
                </button>
              </>
            )}
          </div>
        }
      />

      {showNewDm && (
        <form onSubmit={(e) => void handleCreateDm(e)} className="border border-rule bg-white p-4 space-y-3">
          <div className="mono-label">Start Direct or Group Message</div>
          <div className="flex flex-wrap gap-2">
            {members
              .filter((m) => m.id !== actingMember.id)
              .map((m) => {
                const selected = dmMemberIds.includes(m.id)
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setDmMemberIds((prev) =>
                        prev.includes(m.id) ? prev.filter((id) => id !== m.id) : [...prev, m.id],
                      )
                    }
                    className={cn(
                      'border px-2.5 py-1 text-[12px]',
                      selected ? 'border-ink bg-ink text-paper' : 'border-rule bg-paper text-ink',
                    )}
                  >
                    {m.displayName}
                  </button>
                )
              })}
          </div>
          <button
            type="submit"
            disabled={dmMemberIds.length === 0}
            className="min-h-[38px] bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange disabled:opacity-50"
          >
            Open DM ({dmMemberIds.length})
          </button>
        </form>
      )}

      {showNewChannel && (
        <form onSubmit={(e) => void handleCreateChannel(e)} className="border border-rule bg-white p-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="channel-name"
              className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
            />
            <select
              value={newKind}
              onChange={(e) => setNewKind(e.target.value as 'workspace' | 'department' | 'announcement')}
              className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
            >
              <option value="workspace">Workspace Room</option>
              <option value="department">Department Room</option>
              <option value="announcement">Announcement</option>
            </select>
            {newKind === 'department' && (
              <select
                value={newScopeId || departments[0]?.id || ''}
                onChange={(e) => setNewScopeId(e.target.value)}
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
            {newKind === 'workspace' && (
              <select
                value={newWorkspaceId || workspaces[0]?.id || ''}
                onChange={(e) => setNewWorkspaceId(e.target.value)}
                className="min-h-[40px] border border-rule bg-paper px-3 text-[13px] text-ink"
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="submit"
              className="min-h-[40px] bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange"
            >
              Create room
            </button>
          </div>
        </form>
      )}

      {/* Mobile channel selector */}
      <div className="lg:hidden">
        <select
          aria-label="Select channel"
          value={activeChannel?.id ?? ''}
          onChange={(e) => setActiveId(e.target.value)}
          className="w-full min-h-[44px] border border-rule bg-white px-3 text-[14px] text-ink"
        >
          {visibleChannels.map((c) => (
            <option key={c.id} value={c.id}>
              #{c.name} ({c.kind})
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-5 lg:grid-cols-[270px_1fr]">
        <aside className="hidden border border-rule bg-white lg:block">
          <div className="border-b border-rule p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="mono-label">Chats ({filteredVisibleChannels.length})</span>
              <span className="font-mono text-[9px] uppercase text-green">Auto-synced</span>
            </div>
            <input
              type="search"
              value={chatSearch}
              onChange={(e) => setChatSearch(e.target.value)}
              placeholder="Search chats..."
              aria-label="Search chats"
              className="min-h-[34px] w-full border border-rule bg-paper px-2.5 text-[12px] text-ink"
            />
          </div>
          {filteredVisibleChannels.length === 0 ? (
            <p className="p-4 text-[12px] text-muted">No eligible chats yet.</p>
          ) : (
            <ul className="divide-y divide-rule">
              {filteredVisibleChannels.map((c) => {
                const selected = c.id === activeChannel?.id
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setActiveId(c.id)}
                      className={cn(
                        'flex w-full items-center justify-between px-3.5 py-3 text-left transition-colors',
                        selected ? 'bg-ink text-paper' : 'hover:bg-paper-2',
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={cn(
                            'flex size-8 shrink-0 items-center justify-center border font-mono text-[10px] uppercase',
                            selected ? 'border-orange bg-orange text-paper' : 'border-rule bg-paper-2 text-ink',
                          )}
                        >
                          {c.kind === 'direct' ? 'DM' : c.name.slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 text-[13px] font-medium">
                            <span className="truncate">{c.name}</span>
                          </div>
                          <div
                            className={cn(
                              'mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em]',
                              selected ? 'text-paper/70' : 'text-muted',
                            )}
                          >
                            {c.kind === 'branch' ? 'Branch' : c.kind}
                          </div>
                        </div>
                      </div>
                      {!c.postRoles.includes('employee') && (
                        <Lock className={cn('size-3 shrink-0', selected ? 'text-orange' : 'text-muted')} />
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </aside>

        <div className="docket flex min-h-[500px] flex-col">
          {activeChannel ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule bg-paper-2 px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-base font-bold text-ink">#{activeChannel.name}</span>
                    <Tag tone={activeChannel.kind === 'department' ? 'orange' : 'muted'}>
                      {activeChannel.kind}
                    </Tag>
                  </div>
                  {activeChannel.description && (
                    <p className="text-[12px] text-muted">{activeChannel.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Tag tone="green">
                    <StatusDot tone="green" pulse /> Live
                  </Tag>
                  <button
                    type="button"
                    disabled={aiAssistBusy || messages.length === 0}
                    onClick={() => void handleCommsAssist('summarize')}
                    className="inline-flex min-h-[34px] items-center gap-1 border border-rule-2 bg-white px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink hover:border-ink disabled:opacity-50"
                  >
                    <Sparkles className="size-3 text-orange" /> Summarize
                  </button>
                  {canModActive && (
                    <button
                      type="button"
                      onClick={() => setShowSettings((v) => !v)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 border border-rule-2 bg-white px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink hover:border-ink"
                    >
                      <Settings2 className="size-3.5" /> Permissions
                    </button>
                  )}
                </div>
              </div>

              {showSettings && canModActive && (
                <div className="border-b border-rule bg-paper px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                      Who can post in #{activeChannel.name}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['everyone', 'Everyone'],
                          ['mods_only', 'Admins & Mods'],
                          ['admins_only', 'Admins Only'],
                        ] as const
                      ).map(([preset, label]) => {
                        const activePreset = getPostPreset(activeChannel.postRoles) === preset
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              void updateChannelSettings(activeChannel.id, { postRoles: PRESET_ROLES[preset] })
                            }
                            className={cn(
                              'px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] border',
                              activePreset
                                ? 'border-ink bg-ink text-paper'
                                : 'border-rule bg-white text-muted hover:text-ink',
                            )}
                          >
                            {label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}

              {pinnedMessages.length > 0 && (
                <div className="border-b border-orange/25 bg-orange/5 px-4 py-2 text-[12px] text-ink-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-orange">
                    <Pin className="size-3" /> Pinned:
                  </span>{' '}
                  {pinnedMessages[pinnedMessages.length - 1].body}
                </div>
              )}

              <div className="flex-1 space-y-3 overflow-y-auto p-4 max-h-[420px]">
                {messages.length === 0 ? (
                  <p className="py-12 text-center text-[13px] text-muted">
                    No messages in #{activeChannel.name} yet. Start the thread below.
                  </p>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className="group flex items-start gap-3">
                      <div className="flex size-8 shrink-0 items-center justify-center bg-ink font-mono text-[10px] text-paper">
                        {getInitials(m.authorName)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-[13px] font-semibold text-ink">{m.authorName}</span>
                          {m.authorRole && (
                            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                              {m.authorRole}
                            </span>
                          )}
                          <span className="font-mono text-[10px] text-muted">{formatMessageTime(m.createdAt)}</span>
                          {m.pinned && <Tag tone="orange">Pinned</Tag>}
                          {canModActive && m.reportedBy && m.reportedBy.length > 0 && (
                            <Tag tone="red">Reported ({m.reportedBy.length})</Tag>
                          )}
                        </div>
                        {m.replyPreview && (
                          <div className="mt-1 border-l-2 border-orange/50 bg-paper-2 px-2 py-1 text-[11px] text-muted">
                            {m.replyPreview}
                          </div>
                        )}
                        <p className="mt-0.5 text-[13px] leading-relaxed text-ink-2">{m.body}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {(['👍', '✅', '👀'] as const).map((emoji) => {
                            const count = m.reactions?.[emoji]?.length ?? 0
                            const reacted = m.reactions?.[emoji]?.includes(actingMember.id) ?? false
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => void handleToggleReaction(m, emoji)}
                                className={cn(
                                  'inline-flex items-center gap-1 border px-1.5 py-0.5 text-[11px] transition-colors',
                                  reacted
                                    ? 'border-orange bg-orange/10 text-ink'
                                    : count > 0
                                      ? 'border-rule bg-paper-2 text-ink-2'
                                      : 'border-transparent text-muted opacity-0 group-hover:opacity-100 hover:border-rule',
                                )}
                              >
                                <span>{emoji}</span>
                                {count > 0 && <span className="font-mono text-[10px]">{count}</span>}
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        {canPostActive && (
                          <button
                            type="button"
                            title="Reply"
                            onClick={() => setReplyTarget(m)}
                            className="p-1 text-muted hover:text-ink"
                          >
                            <Reply className="size-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Report message"
                          onClick={() => void handleReportMessage(m)}
                          className="p-1 text-muted hover:text-amber"
                        >
                          <Flag className="size-3.5" />
                        </button>
                        {canDraftTask && (
                          <button
                            type="button"
                            title="Draft task from message"
                            disabled={draftingTask}
                            onClick={() => void handleDraftTaskFromMessage(m.body)}
                            className="p-1 text-muted hover:text-ink"
                          >
                            <ListPlus className="size-3.5" />
                          </button>
                        )}
                        {canModActive && (
                          <>
                            <button
                              type="button"
                              title={m.pinned ? 'Unpin' : 'Pin message'}
                              onClick={() => void togglePinMessage(activeChannel.id, m.id, !m.pinned)}
                              className="p-1 text-muted hover:text-orange"
                            >
                              <Pin className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Remove message"
                              onClick={() => void moderateDeleteMessage(activeChannel.id, m.id)}
                              className="p-1 text-muted hover:text-red"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                )}
                <div ref={bottomRef} />
              </div>

              {taskDraft && (
                <form
                  onSubmit={(e) => void handleConfirmTaskDraft(e)}
                  className="border-t border-orange/30 bg-orange/5 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-orange">
                      AI Task Draft (requires confirmation)
                    </span>
                    <button
                      type="button"
                      onClick={() => setTaskDraft(null)}
                      className="font-mono text-[10px] uppercase text-muted hover:text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      value={taskDraft.title}
                      onChange={(e) => setTaskDraft({ ...taskDraft, title: e.target.value })}
                      className="min-h-[36px] border border-rule bg-white px-2.5 text-[12px] text-ink"
                    />
                    <select
                      value={taskDraft.assigneeMemberId}
                      onChange={(e) => setTaskDraft({ ...taskDraft, assigneeMemberId: e.target.value })}
                      className="min-h-[36px] border border-rule bg-white px-2.5 text-[12px] text-ink"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.displayName}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="min-h-[36px] bg-ink px-3 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange"
                    >
                      Confirm &amp; Assign
                    </button>
                  </div>
                </form>
              )}

              {aiAssistOutput && (
                <div className="border-t border-orange/30 bg-orange/5 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-orange">
                      {aiAssistOutput.label}
                    </span>
                    <div className="flex items-center gap-2">
                      {canPostActive && (
                        <button
                          type="button"
                          onClick={() => {
                            setDraft(aiAssistOutput.text)
                            setAiAssistOutput(null)
                          }}
                          className="font-mono text-[10px] uppercase text-ink hover:underline"
                        >
                          Use as draft
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setAiAssistOutput(null)}
                        className="font-mono text-[10px] uppercase text-muted hover:text-ink"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                  <p className="text-[12px] leading-relaxed text-ink-2">{aiAssistOutput.text}</p>
                </div>
              )}

              {replyTarget && (
                <div className="flex items-center justify-between border-t border-rule bg-paper-2 px-3 py-1.5 text-[11px] text-ink-2">
                  <span className="truncate">
                    Replying to <strong>{replyTarget.authorName}</strong>: {replyTarget.body}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    className="ml-2 font-mono text-[10px] uppercase text-muted hover:text-ink"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {canPostActive ? (
                <form onSubmit={(e) => void handleSend(e)} className="flex flex-wrap gap-2 border-t border-rule bg-paper-2 p-3">
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Message #${activeChannel.name}…`}
                    className="min-h-[42px] min-w-[180px] flex-1 border border-rule bg-white px-3 text-[13px] text-ink"
                  />
                  <button
                    type="button"
                    disabled={aiAssistBusy || !draft.trim()}
                    onClick={() => void handleCommsAssist('rewrite')}
                    className="min-h-[42px] border border-rule-2 bg-white px-2.5 font-mono text-[10px] uppercase text-ink hover:border-ink disabled:opacity-50"
                  >
                    Rewrite
                  </button>
                  <button
                    type="button"
                    disabled={aiAssistBusy || !draft.trim()}
                    onClick={() => void handleCommsAssist('translate')}
                    className="min-h-[42px] border border-rule-2 bg-white px-2.5 font-mono text-[10px] uppercase text-ink hover:border-ink disabled:opacity-50"
                  >
                    ES
                  </button>
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="inline-flex min-h-[42px] items-center gap-1.5 bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.1em] text-paper hover:bg-orange disabled:opacity-50"
                  >
                    <Send className="size-3.5" /> Send
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2 border-t border-rule bg-paper-2 px-4 py-3 text-[12px] text-muted">
                  <Lock className="size-3.5 text-orange" /> Only admins or channel moderators can post in #
                  {activeChannel.name}.
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-[13px] text-muted">
              Select a channel to view messages.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
