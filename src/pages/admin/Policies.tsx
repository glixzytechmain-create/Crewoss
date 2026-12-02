import { useState } from 'react'
import { Calendar, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, SectionCard } from '@/components/ui/PageHeader'
import { useCrewOS } from '@/context/CrewOSContext'

export default function AdminPolicies() {
  const { org, updateOrgSettings } = useCrewOS()

  const [holidayDate, setHolidayDate] = useState('')
  const [holidayName, setHolidayName] = useState('')
  const [blackoutDate, setBlackoutDate] = useState('')

  if (!org) return null

  const holidays = org.holidays ?? []
  const blackouts = org.blackoutDates ?? []

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!holidayDate || !holidayName.trim()) return
    await updateOrgSettings({
      holidays: [...holidays, { date: holidayDate, name: holidayName.trim() }],
    })
    setHolidayDate('')
    setHolidayName('')
    toast.success('Holiday added')
  }

  const handleAddBlackout = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!blackoutDate || blackouts.includes(blackoutDate)) return
    await updateOrgSettings({
      blackoutDates: [...blackouts, blackoutDate],
    })
    setBlackoutDate('')
    toast.success('Blackout date added')
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Admin" title="Security & Check-In Policies" meta="Org-wide rules & calendar" />

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard title="Verification & timekeeping" eyebrow="Configurable">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <div>
                <div className="text-[14px] font-medium text-ink">Require ManagerKey on clock-out</div>
                <div className="text-[12px] text-muted">Enforce 60s PIN verification when ending shift</div>
              </div>
              <input
                type="checkbox"
                checked={org.requirePinOnClockOut}
                onChange={(e) => void updateOrgSettings({ requirePinOnClockOut: e.target.checked })}
                className="size-5 accent-orange"
              />
            </div>

            <div className="flex items-center justify-between border-b border-rule pb-3">
              <div>
                <div className="text-[14px] font-medium text-ink">Grace period (minutes)</div>
                <div className="text-[12px] text-muted">Minutes after shift start before flagging late</div>
              </div>
              <input
                type="number"
                min={0}
                max={60}
                value={org.gracePeriodMinutes ?? 10}
                onChange={(e) => void updateOrgSettings({ gracePeriodMinutes: Number(e.target.value) || 0 })}
                className="min-h-[40px] w-24 border border-rule bg-paper px-2 text-right font-mono text-[14px]"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <div className="text-[14px] font-medium text-ink">Timesheet rounding</div>
                <div className="text-[12px] text-muted">Applied to payroll export summaries</div>
              </div>
              <select
                value={org.roundingPolicy ?? 'none'}
                onChange={(e) =>
                  void updateOrgSettings({ roundingPolicy: e.target.value as 'none' | '5m' | '15m' })
                }
                className="min-h-[40px] border border-rule bg-paper px-3 font-mono text-[13px] text-ink"
              >
                <option value="none">Exact minute</option>
                <option value="5m">Nearest 5 min</option>
                <option value="15m">Nearest 15 min</option>
              </select>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Holidays & blackout dates" eyebrow="Leave validation">
          <div className="space-y-4">
            <form onSubmit={(e) => void handleAddHoliday(e)} className="flex flex-wrap gap-2">
              <input
                type="date"
                value={holidayDate}
                onChange={(e) => setHolidayDate(e.target.value)}
                className="min-h-[38px] border border-rule bg-paper px-2.5 text-[13px] text-ink"
              />
              <input
                type="text"
                value={holidayName}
                onChange={(e) => setHolidayName(e.target.value)}
                placeholder="Holiday name"
                className="min-h-[38px] flex-1 border border-rule bg-paper px-3 text-[13px] text-ink"
              />
              <button
                type="submit"
                className="inline-flex min-h-[38px] items-center gap-1 bg-ink px-3 font-mono text-[10px] uppercase tracking-[0.08em] text-paper hover:bg-orange"
              >
                <Plus className="size-3.5" /> Holiday
              </button>
            </form>

            {holidays.length > 0 && (
              <ul className="divide-y divide-rule border-t border-rule">
                {holidays.map((h) => (
                  <li key={h.date + h.name} className="flex items-center justify-between py-2 text-[13px]">
                    <span>
                      <Calendar className="mr-1.5 inline size-3.5 text-orange" />
                      {h.name} <span className="font-mono text-[11px] text-muted">({h.date})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void updateOrgSettings({
                          holidays: holidays.filter((item) => !(item.date === h.date && item.name === h.name)),
                        })
                      }
                      className="text-muted hover:text-red"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={(e) => void handleAddBlackout(e)} className="flex gap-2 border-t border-rule pt-3">
              <input
                type="date"
                value={blackoutDate}
                onChange={(e) => setBlackoutDate(e.target.value)}
                className="min-h-[38px] flex-1 border border-rule bg-paper px-2.5 text-[13px] text-ink"
              />
              <button
                type="submit"
                className="inline-flex min-h-[38px] items-center gap-1 border border-rule-2 bg-white px-3 font-mono text-[10px] uppercase tracking-[0.08em] text-ink hover:border-ink"
              >
                <Plus className="size-3.5" /> Blackout date
              </button>
            </form>

            {blackouts.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {blackouts.map((b) => (
                  <span
                    key={b}
                    className="inline-flex items-center gap-1.5 border border-rule bg-paper-2 px-2.5 py-1 font-mono text-[11px] text-ink"
                  >
                    {b}
                    <button
                      type="button"
                      onClick={() =>
                        void updateOrgSettings({ blackoutDates: blackouts.filter((item) => item !== b) })
                      }
                      className="text-muted hover:text-red"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  )
}
