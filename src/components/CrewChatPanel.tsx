import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { Hash, Megaphone, Send, Pin, Sparkles, X, Plus } from 'lucide-react';
import { useCrewOS } from '../context/CrewOSContext';
import { auth, db, getAuthHeader, handleFirestoreError, OperationType } from '../lib/firebase';
import type { Channel, ChannelMessage, Task } from '../types/crewos';

interface TaskDraftModalState {
  title: string;
  description: string;
  priority: Task['priority'];
  dueDate: string;
  workspaceId: string;
  assigneeMemberId: string;
  mode: string;
}

export function CrewChatPanel() {
  const {
    activeOrgId,
    actingMember,
    isAdmin,
    hasPerk,
    members,
    workspaces,
    channels,
    createChannel,
    createTask,
    pushToast,
  } = useCrewOS();

  const visibleChannels = useMemo(() => {
    if (!actingMember) return [];
    if (isAdmin) return channels;
    return channels.filter(
      (c) =>
        c.kind === 'announcement' ||
        c.memberIds.includes(actingMember.id) ||
        (c.kind === 'workspace' && c.scopeId && actingMember.workspaceIds.includes(c.scopeId)) ||
        (c.kind === 'team' && c.scopeId && actingMember.teamIds.includes(c.scopeId))
    );
  }, [channels, actingMember]);

  const [selectedChannelId, setSelectedChannelId] = useState<string>('');
  const activeChannel = visibleChannels.find((c) => c.id === selectedChannelId) ?? visibleChannels[0] ?? null;

  const [messages, setMessages] = useState<ChannelMessage[]>([]);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [showNewChannel, setShowNewChannel] = useState(false);
  const [newChName, setNewChName] = useState('');
  const [newChKind, setNewChKind] = useState<Channel['kind']>('workspace');
  const [newChDesc, setNewChDesc] = useState('');

  // Chat-to-Task draft-only Copilot modal
  const [draftingId, setDraftingId] = useState<string | null>(null);
  const [taskDraft, setTaskDraft] = useState<TaskDraftModalState | null>(null);

  // Real-time Firestore listener for selected channel messages
  useEffect(() => {
    if (!activeOrgId || !activeChannel || !actingMember) {
      setMessages([]);
      return;
    }
    const msgPath = `orgs/${activeOrgId}/channels/${activeChannel.id}/messages`;
    const q = query(
      collection(db, msgPath),
      where('orgId', '==', activeOrgId),
      where('channelId', '==', activeChannel.id)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ChannelMessage);
        list.sort((a, b) => {
          const at = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          const bt = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          return at - bt;
        });
        setMessages(list);
      },
      (err) => {
        if (!auth.currentUser) return;
        handleFirestoreError(err, OperationType.LIST, msgPath);
      }
    );
    return () => unsub();
  }, [activeOrgId, activeChannel, actingMember]);

  if (!actingMember) return null;

  const canManageChannels = isAdmin || hasPerk('manage_channels');
  const canDraftTask = isAdmin || hasPerk('manage_tasks') || hasPerk('use_copilot');
  const canPost = activeChannel
    ? activeChannel.postRoles.includes(actingMember.role) || isAdmin || canManageChannels
    : false;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChannel || !body.trim() || !canPost) return;
    setSending(true);
    const msgId = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const path = `orgs/${activeOrgId}/channels/${activeChannel.id}/messages/${msgId}`;
    try {
      await setDoc(doc(db, path), {
        id: msgId,
        orgId: activeOrgId,
        channelId: activeChannel.id,
        authorMemberId: actingMember.id,
        authorName: actingMember.displayName,
        authorRole: actingMember.role,
        body: body.trim().slice(0, 2000),
        pinned: false,
        createdAt: serverTimestamp(),
      });
      setBody('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setSending(false);
    }
  };

  const handleDraftTaskFromMessage = async (msg: ChannelMessage) => {
    setDraftingId(msg.id);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/chat-to-task', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messageBody: msg.body,
          workspaces: workspaces.map((w) => ({ id: w.id, name: w.name })),
          members: members
            .filter((m) => m.status === 'active')
            .map((m) => ({ id: m.id, displayName: m.displayName, workspaceIds: m.workspaceIds })),
        }),
      });
      const data = await resp.json();
      if (resp.ok && data.draft) {
        setTaskDraft({ ...data.draft, mode: data.mode });
      } else {
        pushToast('error', data.error || 'Could not draft task.');
      }
    } catch {
      pushToast('error', 'Failed to reach Crew Copilot draft endpoint.');
    } finally {
      setDraftingId(null);
    }
  };

  const handleConfirmDraftTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskDraft) return;
    await createTask({
      title: taskDraft.title,
      description: taskDraft.description,
      priority: taskDraft.priority,
      workspaceId: taskDraft.workspaceId,
      assigneeMemberId: taskDraft.assigneeMemberId,
      dueDate: taskDraft.dueDate,
      checklistLabels: ['Complete drafted operational action'],
    });
    setTaskDraft(null);
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
          Membership-Scoped Channels · Real-Time Sync
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
          Crew Communication
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch min-h-[520px]">
        {/* Channel List */}
        <div className="lg:col-span-4 crewos-surface rounded-2xl p-3.5 space-y-2">
          <div className="px-2 py-1.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Authorized Channels ({visibleChannels.length})
            </span>
            {canManageChannels && (
              <button
                type="button"
                onClick={() => setShowNewChannel((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> New
              </button>
            )}
          </div>
          {showNewChannel && canManageChannels && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newChName.trim()) return;
                await createChannel({ name: newChName, kind: newChKind, description: newChDesc });
                setNewChName('');
                setNewChDesc('');
                setShowNewChannel(false);
              }}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 space-y-2"
            >
              <input
                value={newChName}
                onChange={(e) => setNewChName(e.target.value)}
                placeholder="channel-name"
                required
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <select
                value={newChKind}
                onChange={(e) => setNewChKind(e.target.value as Channel['kind'])}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="workspace">Workspace Channel</option>
                <option value="team">Team Channel</option>
                <option value="announcement">Announcement (Mgr/Admin Post)</option>
              </select>
              <input
                value={newChDesc}
                onChange={(e) => setNewChDesc(e.target.value)}
                placeholder="Purpose (optional)"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <button
                type="submit"
                className="w-full py-1.5 rounded-lg bg-teal-500 text-slate-950 text-xs font-bold"
              >
                Create Channel
              </button>
            </form>
          )}
          {visibleChannels.map((ch) => {
            const active = activeChannel?.id === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedChannelId(ch.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-start gap-2.5 ${
                  active
                    ? 'bg-[#0B132B] dark:bg-teal-600/20 text-white dark:text-teal-200'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {ch.kind === 'announcement' ? (
                  <Megaphone className="w-4 h-4 shrink-0 mt-0.5 text-teal-500" />
                ) : (
                  <Hash className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{ch.name}</div>
                  <div className={`text-[11px] truncate ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                    {ch.kind === 'announcement' ? 'Role-limited announcements' : `${ch.memberIds.length} members`}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Message Timeline */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
          {activeChannel ? (
            <>
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <div className="text-sm font-bold text-slate-900 dark:text-white">{activeChannel.name}</div>
                <p className="text-xs text-slate-500 mt-0.5">{activeChannel.description}</p>
              </div>

              <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[380px]">
                {messages.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-8">No messages in this channel yet.</p>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">{m.authorName}</span>
                          {m.authorRole && (
                            <span className="text-slate-500 capitalize">· {m.authorRole}</span>
                          )}
                          {m.pinned && (
                            <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 font-medium">
                              <Pin className="w-3 h-3" /> Pinned
                            </span>
                          )}
                        </div>
                        {canDraftTask && (
                          <button
                            type="button"
                            disabled={draftingId === m.id}
                            onClick={() => handleDraftTaskFromMessage(m)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                          >
                            <Sparkles className="w-3 h-3" />
                            {draftingId === m.id ? 'Drafting...' : 'Draft Task'}
                          </button>
                        )}
                      </div>
                      <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                        {m.body}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800">
                {canPost ? (
                  <form onSubmit={handleSend} className="flex items-center gap-2.5">
                    <input
                      type="text"
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      placeholder={`Message #${activeChannel.name}...`}
                      maxLength={2000}
                      className="flex-1 min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={sending || !body.trim()}
                      className="min-h-[44px] px-4 rounded-lg bg-[#0B132B] dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send
                    </button>
                  </form>
                ) : (
                  <div className="text-xs text-slate-500 py-2">
                    Read-only channel: Only organization leadership can post in {activeChannel.name}.
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-xs text-slate-500">Select a channel to view messages.</div>
          )}
        </div>
      </div>

      {/* Chat-to-Task Draft Confirmation Modal (Never auto-creates without human confirmation!) */}
      {taskDraft && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmDraftTask}
            className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Review Copilot Task Draft
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Draft-only extraction ({taskDraft.mode}). Confirm or edit before creating task.
                </p>
              </div>
              <button type="button" onClick={() => setTaskDraft(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Title</label>
                <input
                  type="text"
                  required
                  value={taskDraft.title}
                  onChange={(e) => setTaskDraft({ ...taskDraft, title: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Description</label>
                <textarea
                  rows={2}
                  value={taskDraft.description}
                  onChange={(e) => setTaskDraft({ ...taskDraft, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <select
                  value={taskDraft.workspaceId}
                  onChange={(e) => setTaskDraft({ ...taskDraft, workspaceId: e.target.value })}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                >
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
                <select
                  value={taskDraft.assigneeMemberId}
                  onChange={(e) => setTaskDraft({ ...taskDraft, assigneeMemberId: e.target.value })}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                >
                  {members
                    .filter((m) => m.status === 'active')
                    .map((m) => (
                      <option key={m.id} value={m.id}>{m.displayName}</option>
                    ))}
                </select>
                <input
                  type="date"
                  value={taskDraft.dueDate}
                  onChange={(e) => setTaskDraft({ ...taskDraft, dueDate: e.target.value })}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTaskDraft(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Discard Draft
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
              >
                Confirm &amp; Create Task
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
