import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface TimePicker24Props {
  id?: string
  label: string
  hint?: string
  value?: string
  onChange: (next: string) => void
  className?: string
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55']

export function TimePicker24({ id, label, hint, value = '', onChange, className }: TimePicker24Props) {
  const [rawH, rawM] = value ? value.split(':') : ['', '']
  const hour = HOURS.includes(rawH) ? rawH : ''
  const minute = MINUTES.includes(rawM) ? rawM : rawM || ''

  const handleHour = (h: string) => {
    if (!h) {
      onChange('')
      return
    }
    onChange(`${h}:${minute || '00'}`)
  }

  const handleMinute = (m: string) => {
    if (!m) {
      onChange('')
      return
    }
    onChange(`${hour || '09'}:${m}`)
  }

  return (
    <div className={cn('space-y-1', className)}>
      <div className="flex items-center justify-between gap-1">
        <label className="mono-label block" htmlFor={id}>
          {label}
        </label>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            title="Clear time"
            className="inline-flex items-center gap-0.5 font-mono text-[9px] uppercase text-muted hover:text-red"
          >
            <X className="size-2.5" /> Clear
          </button>
        )}
      </div>
      <div className="flex items-center gap-1">
        <select
          id={id}
          aria-label={`${label} hour`}
          value={hour}
          onChange={(e) => handleHour(e.target.value)}
          className="min-h-[38px] flex-1 border border-rule bg-paper px-2 font-mono text-[12px] text-ink"
        >
          <option value="">HH</option>
          {HOURS.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <span className="font-mono text-[12px] text-muted">:</span>
        <select
          aria-label={`${label} minute`}
          value={minute}
          onChange={(e) => handleMinute(e.target.value)}
          className="min-h-[38px] flex-1 border border-rule bg-paper px-2 font-mono text-[12px] text-ink"
        >
          <option value="">MM</option>
          {MINUTES.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
      {hint && <div className="text-[10px] text-muted">{hint}</div>}
    </div>
  )
}
