import { useMemo, useState } from 'react'
import { Award, HeartHandshake, Plus, Smile } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import type { KudoEntry } from '@/types/crewos'
import { cn } from '@/lib/utils'

export default function EmployeeCulture() {
  const {
    actingMember,
    members,
    workspaces,
    skills,
    kudos,
    submitPulse,
    addSelfReportedSkill,
    sendKudo,
  } = useCrewOS()

  const primaryWorkspace = useMemo(() => {
    if (!actingMember) return workspaces[0]
    return workspaces.find((w) => actingMember.workspaceIds.includes(w.id)) ?? workspaces[0]
  }, [actingMember, workspaces])

  const [pulseMood, setPulseMood] = useState(4)
  const [pulseNote, setPulseNote] = useState('')
  const [pulseSent, setPulseSent] = useState(false)

  const [kudoToId, setKudoToId] = useState('')
  const [kudoCat, setKudoCat] = useState<KudoEntry['category']>('teamwork')
  const [kudoMsg, setKudoMsg] = useState('')

  const [skillName, setSkillName] = useState('')
  const [skillCategory, setSkillCategory] = useState('Safety')
  const [skillNotes, setSkillNotes] = useState('')
  const [addingSkill, setAddingSkill] = useState(false)

  const mySkills = useMemo(
    () => (actingMember ? skills.filter((s) => s.employeeId === actingMember.id) : []),
    [actingMember, skills],
  )
  const myKudos = useMemo(
    () => (actingMember ? kudos.filter((k) => k.toMemberId === actingMember.id) : []),
    [actingMember, kudos],
  )

  if (!actingMember) return null

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Employee"
        title="Pulse, Skills & Kudos"
        meta={`${mySkills.length} skill(s) · ${myKudos.length} kudo(s) received`}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard title="CrewPulse" eyebrow="Optional & anonymous">
          {pulseSent ? (
            <p className="py-4 text-[13px] text-green">
              Thank you — your anonymous pulse check-in was recorded (only shown in aggregates of 5+ responses).
            </p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                await submitPulse({
                  mood: pulseMood,
                  note: pulseNote.trim() || undefined,
                  workspaceId: primaryWorkspace?.id,
                })
                setPulseNote('')
                setPulseSent(true)
              }}
              className="space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-2">
                  <Smile className="size-4 text-orange" /> How is today&apos;s workload &amp; shift flow?
                </span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPulseMood(n)}
                      className={cn(
                        'size-8 border font-mono text-[12px]',
                        pulseMood === n ? 'border-ink bg-ink text-paper' : 'border-rule bg-paper text-ink',
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={pulseNote}
                onChange={(e) => setPulseNote(e.target.value)}
                placeholder="Optional anonymous suggestion…"
                className="min-h-[38px] w-full border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <button
                type="submit"
                className="min-h-[36px] bg-ink px-4 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange"
              >
                Submit anonymous pulse
              </button>
            </form>
          )}
        </SectionCard>

        <SectionCard title="Send Crew Kudos" eyebrow="Peer recognition">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const targetId = kudoToId || members.find((m) => m.id !== actingMember.id)?.id
              if (!targetId || kudoMsg.trim().length < 2) return
              const res = await sendKudo({
                toMemberId: targetId,
                category: kudoCat,
                message: kudoMsg.trim(),
              })
              if (res.ok) {
                toast.success('Kudo sent!')
                setKudoMsg('')
              } else {
                toast.error(res.error || 'Could not send kudo')
              }
            }}
            className="space-y-2.5"
          >
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Teammate"
                value={kudoToId || members.find((m) => m.id !== actingMember.id)?.id || ''}
                onChange={(e) => setKudoToId(e.target.value)}
                className="min-h-[38px] border border-rule bg-paper px-2.5 text-[13px] text-ink"
              >
                {members
                  .filter((m) => m.id !== actingMember.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.displayName}
                    </option>
                  ))}
              </select>
              <select
                aria-label="Kudo category"
                value={kudoCat}
                onChange={(e) => setKudoCat(e.target.value as KudoEntry['category'])}
                className="min-h-[38px] border border-rule bg-paper px-2.5 text-[13px] text-ink"
              >
                <option value="teamwork">Teamwork</option>
                <option value="safety">Safety</option>
                <option value="reliability">Reliability</option>
                <option value="craft">Craft</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={kudoMsg}
                onChange={(e) => setKudoMsg(e.target.value)}
                placeholder="Appreciate a teammate's help today…"
                className="min-h-[38px] flex-1 border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <button
                type="submit"
                disabled={kudoMsg.trim().length < 2 || members.length < 2}
                className="inline-flex min-h-[38px] items-center gap-1.5 bg-ink px-3.5 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange disabled:opacity-50"
              >
                <HeartHandshake className="size-3.5" /> Send
              </button>
            </div>
          </form>
        </SectionCard>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard title="Skill Passport" eyebrow="Verified vs self-reported">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!skillName.trim()) return
              setAddingSkill(true)
              try {
                await addSelfReportedSkill({
                  name: skillName.trim(),
                  category: skillCategory,
                  notes: skillNotes.trim() || undefined,
                })
                setSkillName('')
                setSkillNotes('')
              } finally {
                setAddingSkill(false)
              }
            }}
            className="mb-4 grid gap-2 sm:grid-cols-3"
          >
            <input
              type="text"
              value={skillName}
              onChange={(e) => setSkillName(e.target.value)}
              placeholder="Skill / cert (e.g. First Aid)"
              className="min-h-[38px] border border-rule bg-paper px-2.5 text-[13px] text-ink"
            />
            <input
              type="text"
              value={skillNotes}
              onChange={(e) => setSkillNotes(e.target.value)}
              placeholder="Expiry or issuer note"
              className="min-h-[38px] border border-rule bg-paper px-2.5 text-[13px] text-ink"
            />
            <div className="flex gap-1.5">
              <select
                value={skillCategory}
                onChange={(e) => setSkillCategory(e.target.value)}
                className="min-h-[38px] flex-1 border border-rule bg-paper px-2 text-[12px] text-ink"
              >
                <option value="Safety">Safety</option>
                <option value="Operations">Operations</option>
                <option value="Equipment">Equipment</option>
              </select>
              <button
                type="submit"
                disabled={addingSkill || !skillName.trim()}
                className="inline-flex min-h-[38px] items-center gap-1 bg-ink px-3 font-mono text-[10px] uppercase text-paper hover:bg-orange disabled:opacity-50"
              >
                <Plus className="size-3" /> Add
              </button>
            </div>
          </form>

          {mySkills.length === 0 ? (
            <p className="py-4 text-[13px] text-muted">No skills or certifications recorded yet.</p>
          ) : (
            <ul className="divide-y divide-rule">
              {mySkills.map((sk) => (
                <li key={sk.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                      <Award className="size-3.5 text-orange" /> {sk.name}
                    </div>
                    <div className="font-mono text-[10px] text-muted">
                      {sk.category}
                      {sk.notes ? ` · ${sk.notes}` : ''}
                    </div>
                  </div>
                  <Tag tone={sk.status === 'verified' ? 'green' : sk.status === 'expired' ? 'red' : 'amber'}>
                    {sk.status.replace('_', ' ')}
                  </Tag>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Kudos Received" eyebrow="Recognition feed">
          {myKudos.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted">No kudos received yet.</p>
          ) : (
            <ul className="divide-y divide-rule">
              {myKudos.map((k) => (
                <li key={k.id} className="space-y-1 py-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink">
                      <HeartHandshake className="size-3.5 text-orange" /> From {k.fromName || 'Teammate'}
                    </span>
                    <Tag tone="orange">{k.category}</Tag>
                  </div>
                  <p className="text-[13px] text-ink-2">{k.message}</p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  )
}
