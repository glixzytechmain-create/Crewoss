import { useMemo, useState } from 'react'
import { Award, Download, HeartHandshake, Plus, Share2, Smile } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { Tag } from '@/components/ui/StatusDot'
import { useCrewOS } from '@/context/CrewOSContext'
import type { KudoEntry } from '@/types/crewos'
import { cn } from '@/lib/utils'

export default function EmployeeCulture() {
  const {
    org,
    actingMember,
    members,
    workspaces,
    attendanceSessions,
    skills,
    kudos,
    submitPulse,
    addSelfReportedSkill,
    sendKudo,
  } = useCrewOS()

  const [storyTheme, setStoryTheme] = useState<'ink' | 'paper'>('ink')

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
        <SectionCard title="Skill Passport" eyebrow="Credentials">
          <p className="mb-3 text-[12px] text-muted">
            Log certifications or equipment skills you hold; managers verify them for shift &amp; safety eligibility.
          </p>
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
            className="mb-4 space-y-2"
          >
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                aria-label="Skill or certification name"
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
                placeholder="Skill / cert (e.g. First Aid)"
                className="min-h-[38px] rounded-none border border-rule bg-paper px-2.5 text-[13px] text-ink"
              />
              <input
                type="text"
                aria-label="Expiry or issuer note"
                value={skillNotes}
                onChange={(e) => setSkillNotes(e.target.value)}
                placeholder="Expiry or issuer note (optional)"
                className="min-h-[38px] rounded-none border border-rule bg-paper px-2.5 text-[13px] text-ink"
              />
            </div>
            <div className="flex gap-2">
              <select
                aria-label="Skill category"
                value={skillCategory}
                onChange={(e) => setSkillCategory(e.target.value)}
                className="min-h-[38px] flex-1 rounded-none border border-rule bg-paper px-2.5 text-[12px] text-ink"
              >
                <option value="Safety">Category: Safety</option>
                <option value="Operations">Category: Operations</option>
                <option value="Equipment">Category: Equipment</option>
              </select>
              <button
                type="submit"
                disabled={addingSkill || !skillName.trim()}
                className="inline-flex min-h-[38px] items-center gap-1 bg-ink px-4 font-mono text-[10px] uppercase text-paper hover:bg-orange disabled:opacity-50"
              >
                <Plus className="size-3" /> Add Skill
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

      {/* Beyond PRD: Shareable Instagram/LinkedIn CrewOS Story Card */}
      {actingMember && (() => {
        const mySessions = attendanceSessions.filter((s) => s.employeeId === actingMember.id)
        const verifiedCheckIns = mySessions.filter((s) => s.verificationMethod === 'managerkey_pin').length
        const loggedHours = Math.round(
          mySessions.reduce((acc, s) => {
            if (!s.clockOutAt) return acc
            const ms = new Date(s.clockOutAt).getTime() - new Date(s.clockInAt).getTime()
            return acc + (ms > 0 ? ms / 3_600_000 : 0)
          }, 0),
        )
        const verifiedSkills = mySkills.filter((sk) => sk.status === 'verified')
        const latestKudo = myKudos[0]

        const renderStoryCanvas = (): HTMLCanvasElement => {
          const canvas = document.createElement('canvas')
          canvas.width = 1080
          canvas.height = 1920
          const ctx = canvas.getContext('2d')!
          const dark = storyTheme === 'ink'
          const bg = dark ? '#141311' : '#f2eee3'
          const fg = dark ? '#f2eee3' : '#141311'
          const muted = dark ? '#a8a293' : '#575349'
          const rule = dark ? '#2d2a24' : '#d6cfbe'
          const accent = '#e24e1b'

          ctx.fillStyle = bg
          ctx.fillRect(0, 0, 1080, 1920)
          ctx.strokeStyle = rule
          ctx.lineWidth = 4
          ctx.strokeRect(56, 56, 968, 1808)

          ctx.fillStyle = accent
          ctx.fillRect(108, 130, 28, 28)
          ctx.fillStyle = fg
          ctx.font = 'bold 42px monospace'
          ctx.fillText('CREWOS // VERIFIED PASSPORT', 156, 158)

          ctx.fillStyle = muted
          ctx.font = '28px monospace'
          ctx.fillText((org?.name || 'CREWOS WORKSPACE').toUpperCase(), 108, 230)

          ctx.fillStyle = fg
          ctx.font = 'bold 92px sans-serif'
          ctx.fillText(actingMember.displayName.slice(0, 20), 108, 390)

          ctx.fillStyle = accent
          ctx.font = '32px monospace'
          ctx.fillText(`${(actingMember.title || actingMember.role).toUpperCase()}`, 108, 452)

          const stats = [
            { label: 'MANAGERKEY CHECK-INS', val: String(verifiedCheckIns) },
            { label: 'HOURS LOGGED', val: `${loggedHours}H` },
            { label: 'VERIFIED SKILLS', val: String(verifiedSkills.length) },
            { label: 'CREW KUDOS', val: String(myKudos.length) },
          ]
          stats.forEach((st, i) => {
            const col = i % 2
            const row = Math.floor(i / 2)
            const x = 108 + col * 440
            const y = 580 + row * 280
            ctx.strokeStyle = rule
            ctx.strokeRect(x, y, 410, 240)
            ctx.fillStyle = muted
            ctx.font = '24px monospace'
            ctx.fillText(st.label, x + 32, y + 64)
            ctx.fillStyle = i === 0 ? accent : fg
            ctx.font = 'bold 96px sans-serif'
            ctx.fillText(st.val, x + 32, y + 184)
          })

          ctx.fillStyle = muted
          ctx.font = '26px monospace'
          ctx.fillText('VERIFIED CREDENTIALS', 108, 1220)
          ctx.fillStyle = fg
          ctx.font = '36px sans-serif'
          const skillLine =
            verifiedSkills.length > 0
              ? verifiedSkills.slice(0, 4).map((s) => `✓ ${s.name}`).join('   ')
              : 'Building verified skill passport on CrewOS'
          ctx.fillText(skillLine.slice(0, 44), 108, 1286)

          if (latestKudo) {
            ctx.strokeStyle = rule
            ctx.strokeRect(108, 1380, 864, 240)
            ctx.fillStyle = accent
            ctx.font = '24px monospace'
            ctx.fillText(`LATEST KUDO · FROM ${(latestKudo.fromName || 'TEAMMATE').toUpperCase()}`, 140, 1440)
            ctx.fillStyle = fg
            ctx.font = '34px sans-serif'
            ctx.fillText(`"${latestKudo.message.slice(0, 46)}"`, 140, 1520)
          }

          ctx.fillStyle = muted
          ctx.font = '26px monospace'
          ctx.fillText('VERIFIED ON CREWOS · GEN-LANG-CLIENT-0110886228.WEB.APP', 108, 1785)
          return canvas
        }

        const handleDownloadCard = () => {
          const canvas = renderStoryCanvas()
          const a = document.createElement('a')
          a.href = canvas.toDataURL('image/png')
          a.download = `crewos-story-${actingMember.displayName.toLowerCase().replace(/\s+/g, '-')}.png`
          a.click()
          toast.success('9:16 Story Card downloaded!')
        }

        const handleShareCard = async () => {
          const canvas = renderStoryCanvas()
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
          if (blob && navigator.share && navigator.canShare) {
            const file = new File([blob], 'crewos-story.png', { type: 'image/png' })
            if (navigator.canShare({ files: [file] })) {
              await navigator.share({
                title: `${actingMember.displayName} · CrewOS Verified`,
                text: `My verified shift & skill passport on CrewOS`,
                files: [file],
              })
              return
            }
          }
          handleDownloadCard()
        }

        return (
          <SectionCard
            title="Shareable CrewOS Story Card"
            eyebrow="Instagram / LinkedIn 9:16 Flex Card"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex border border-rule bg-paper">
                  {(['ink', 'paper'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setStoryTheme(t)}
                      className={cn(
                        'px-2.5 py-1 font-mono text-[10px] uppercase',
                        storyTheme === t ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleDownloadCard}
                  className="inline-flex min-h-[34px] items-center gap-1 border border-rule bg-white px-3 font-mono text-[10px] uppercase text-ink hover:border-ink"
                >
                  <Download className="size-3.5" /> PNG
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareCard()}
                  className="inline-flex min-h-[34px] items-center gap-1 bg-ink px-3 font-mono text-[10px] uppercase text-paper hover:bg-orange"
                >
                  <Share2 className="size-3.5" /> Share Story
                </button>
              </div>
            }
          >
            <div className="grid gap-5 md:grid-cols-[260px_1fr] items-center">
              <div
                className={cn(
                  'aspect-[9/16] w-full max-w-[260px] border p-4 flex flex-col justify-between',
                  storyTheme === 'ink'
                    ? 'border-ink bg-ink text-paper'
                    : 'border-rule bg-paper text-ink',
                )}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em]">
                    <span className="inline-block size-2 bg-orange" /> CrewOS Passport
                  </div>
                  <div className="font-mono text-[9px] uppercase opacity-70">{org?.name ?? 'CrewOS'}</div>
                  <div className="pt-2 font-display text-[22px] leading-tight">{actingMember.displayName}</div>
                  <div className="font-mono text-[10px] uppercase text-orange">
                    {actingMember.title || actingMember.role}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="border border-current/20 p-2">
                    <div className="font-mono text-[8px] uppercase opacity-70">Check-Ins</div>
                    <div className="font-display text-[22px] text-orange">{verifiedCheckIns}</div>
                  </div>
                  <div className="border border-current/20 p-2">
                    <div className="font-mono text-[8px] uppercase opacity-70">Hours</div>
                    <div className="font-display text-[22px]">{loggedHours}h</div>
                  </div>
                  <div className="border border-current/20 p-2">
                    <div className="font-mono text-[8px] uppercase opacity-70">Skills</div>
                    <div className="font-display text-[22px]">{verifiedSkills.length}</div>
                  </div>
                  <div className="border border-current/20 p-2">
                    <div className="font-mono text-[8px] uppercase opacity-70">Kudos</div>
                    <div className="font-display text-[22px]">{myKudos.length}</div>
                  </div>
                </div>

                <div className="space-y-2">
                  {latestKudo && (
                    <div className="border border-current/20 p-2 text-[10px]">
                      <div className="font-mono text-[8px] uppercase text-orange">
                        Kudo · {latestKudo.fromName || 'Teammate'}
                      </div>
                      <div className="truncate opacity-90">“{latestKudo.message}”</div>
                    </div>
                  )}
                  <div className="font-mono text-[8px] uppercase tracking-[0.08em] opacity-60">
                    Verified on CrewOS
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-[13px] text-ink-2">
                <p className="font-medium text-ink">Post your verified shift &amp; skill flex card anywhere.</p>
                <p>
                  Every stat on this card comes live from your verified ManagerKey check-ins, logged hours, Skill
                  Passport, and peer kudos. Download as a crisp <strong>1080×1920</strong> Instagram Story PNG or tap{' '}
                  <strong>Share Story</strong> on mobile.
                </p>
              </div>
            </div>
          </SectionCard>
        )
      })()}
    </div>
  )
}
