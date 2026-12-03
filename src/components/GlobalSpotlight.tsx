import { useEffect } from 'react'
import { Command } from 'cmdk'
import { useNavigate } from 'react-router'
import { CalendarRange, MapPin, Search, Users, X } from 'lucide-react'
import { NAV, type Surface } from '@/components/layout/nav'
import { useCrewOS } from '@/context/CrewOSContext'

export function GlobalSpotlight({
  open,
  onClose,
  allowedSurfaces,
}: {
  open: boolean
  onClose: () => void
  allowedSurfaces: Surface[]
}) {
  const navigate = useNavigate()
  const { workspaces, members, events, tasks } = useCrewOS()

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (open) onClose()
      } else if (e.key === 'Escape' && open) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const go = (to: string) => {
    navigate(to)
    onClose()
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink/50 px-4 pt-[12vh] backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Global command spotlight"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden border border-ink bg-paper shadow-2xl"
      >
        <Command label="CrewOS Spotlight" className="w-full">
          <div className="flex items-center gap-2 border-b border-rule bg-paper-2 px-3">
            <Search className="size-4 text-orange" />
            <Command.Input
              autoFocus
              placeholder="Jump to page, workspace, crew member, task, or event…"
              className="h-11 w-full bg-transparent text-[13px] text-ink placeholder:text-muted focus:outline-none"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close spotlight"
              className="p-1 text-muted hover:text-ink"
            >
              <X className="size-4" />
            </button>
          </div>
          <Command.List className="max-h-[55vh] overflow-y-auto p-2 space-y-2">
            <Command.Empty className="py-8 text-center font-mono text-[11px] uppercase text-muted">
              No matching command or record.
            </Command.Empty>

            {allowedSurfaces.map((surf) => (
              <Command.Group
                key={surf}
                heading={`${surf.toUpperCase()} SURFACE`}
                className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1"
              >
                {NAV[surf].map(({ label, to, icon: Icon }) => (
                  <Command.Item
                    key={to}
                    value={`${surf} ${label} ${to}`}
                    onSelect={() => go(to)}
                    className="flex cursor-pointer items-center gap-2.5 px-2.5 py-2 font-sans text-[13px] text-ink aria-selected:bg-ink aria-selected:text-paper"
                  >
                    <Icon className="size-3.5 shrink-0" />
                    <span>{label}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            ))}

            {workspaces.length > 0 && (
              <Command.Group
                heading="WORKSPACES"
                className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1"
              >
                {workspaces.slice(0, 8).map((ws) => (
                  <Command.Item
                    key={ws.id}
                    value={`workspace ${ws.name} ${ws.code}`}
                    onSelect={() => go('/app/hub')}
                    className="flex cursor-pointer items-center justify-between px-2.5 py-2 font-sans text-[13px] text-ink aria-selected:bg-ink aria-selected:text-paper"
                  >
                    <span className="flex items-center gap-2">
                      <MapPin className="size-3.5" /> {ws.name}
                    </span>
                    <span className="font-mono text-[10px] opacity-70">{ws.code}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {events.length > 0 && (
              <Command.Group
                heading="UPCOMING EVENTS"
                className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1"
              >
                {events.slice(0, 6).map((ev) => (
                  <Command.Item
                    key={ev.id}
                    value={`event ${ev.title} ${ev.date} ${ev.location}`}
                    onSelect={() => go('/app/calendar')}
                    className="flex cursor-pointer items-center justify-between px-2.5 py-2 font-sans text-[13px] text-ink aria-selected:bg-ink aria-selected:text-paper"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <CalendarRange className="size-3.5 shrink-0" /> {ev.title}
                    </span>
                    <span className="font-mono text-[10px] opacity-70">{ev.date}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {members.length > 0 && (
              <Command.Group
                heading="CREW"
                className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1"
              >
                {members.slice(0, 8).map((m) => (
                  <Command.Item
                    key={m.id}
                    value={`crew ${m.displayName} ${m.role} ${m.title}`}
                    onSelect={() => go(allowedSurfaces.includes('manager') ? '/manager/team' : '/app/home')}
                    className="flex cursor-pointer items-center justify-between px-2.5 py-2 font-sans text-[13px] text-ink aria-selected:bg-ink aria-selected:text-paper"
                  >
                    <span className="flex items-center gap-2">
                      <Users className="size-3.5" /> {m.displayName}
                    </span>
                    <span className="font-mono text-[10px] uppercase opacity-70">{m.role}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {tasks.length > 0 && (
              <Command.Group
                heading="TASKS"
                className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1"
              >
                {tasks.slice(0, 6).map((t) => (
                  <Command.Item
                    key={t.id}
                    value={`task ${t.title} ${t.status}`}
                    onSelect={() => go('/app/tasks')}
                    className="flex cursor-pointer items-center justify-between px-2.5 py-2 font-sans text-[13px] text-ink aria-selected:bg-ink aria-selected:text-paper"
                  >
                    <span className="truncate">{t.title}</span>
                    <span className="font-mono text-[10px] uppercase opacity-70">{t.status}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </div>
    </div>
  )
}
