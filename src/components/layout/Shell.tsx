import { useEffect, useState } from 'react'
import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router'
import { motion, AnimatePresence } from 'motion/react'
import { Bell, CheckCircle2, LogOut, Megaphone, MoreHorizontal, Search, WifiOff, X } from 'lucide-react'
import { NAV, type Surface } from './nav'
import { cn } from '@/lib/utils'
import { Logo } from '@/components/ui/Logo'
import { GlobalSpotlight } from '@/components/GlobalSpotlight'
import { useCrewOS } from '@/context/CrewOSContext'

const LABEL: Record<Surface, string> = { app: 'Crew', manager: 'Manager', admin: 'Admin' }

export default function Shell({ surface }: { surface: Surface }) {
  const items = NAV[surface]
  const loc = useLocation()
  const navigate = useNavigate()
  const mobileItems = items.slice(0, 4)
  const overflowItems = items.slice(4)
  const [moreOpen, setMoreOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [spotlightOpen, setSpotlightOpen] = useState(false)
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true))

  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSpotlightOpen((v) => !v)
      }
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem('crewos_last_route', `${loc.pathname}${loc.search}`)
    } catch {
      // ignore storage errors
    }
  }, [loc.pathname, loc.search])

  const {
    org,
    actingMember,
    isAdmin,
    hasAnyDelegatedPerks,
    hasPerk,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    broadcasts,
    acknowledgeBroadcast,
    resolveBroadcast,
    logout,
  } = useCrewOS()

  const activeBroadcasts = broadcasts.filter(
    (b) =>
      b.active &&
      (b.scope === 'org' ||
        !actingMember ||
        b.workspaceIds.length === 0 ||
        b.workspaceIds.some((wid) => actingMember.workspaceIds.includes(wid))),
  )
  const canResolveBroadcast = isAdmin || hasPerk('manage_channels') || hasPerk('manage_shifts')

  const unreadCount = notifications.filter((n) => !n.read).length

  const allowedSurfaces: Surface[] = isAdmin
    ? ['app', 'manager', 'admin']
    : hasAnyDelegatedPerks
      ? ['app', 'manager']
      : ['app']

  const displayName = actingMember?.displayName || 'Crew Member'
  const roleTitle = actingMember?.title || actingMember?.role || 'Member'
  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .map((p) => p[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'CO'

  return (
    <div className="flex min-h-dvh w-full bg-paper md:h-dvh md:overflow-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-ink focus:px-3 focus:py-2 focus:font-mono focus:text-[11px] focus:uppercase focus:text-paper"
      >
        Skip to main content
      </a>
      <aside className="hidden w-60 shrink-0 flex-col border-r border-rule bg-paper-2 md:flex">
        <div className="flex h-16 items-center justify-between border-b border-rule px-4">
          <Link to="/?landing=1" aria-label="CrewOS home">
            <Logo />
          </Link>
          <button
            type="button"
            onClick={() => setSpotlightOpen(true)}
            aria-label="Open command spotlight (Cmd+K)"
            className="inline-flex items-center gap-1 border border-rule bg-paper px-2 py-1 font-mono text-[10px] text-muted hover:border-ink hover:text-ink"
          >
            <Search className="size-3" /> ⌘K
          </button>
        </div>
        {org && (
          <div className="border-b border-rule px-4 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-muted truncate">
            {org.name}
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label={`${LABEL[surface]} navigation`}>
          {items.map(({ label, to, icon: Icon }) => (
            <NavLink key={to} to={to} className="block">
              {({ isActive }) => (
                <div
                  className={cn(
                    'flex min-h-[42px] items-center gap-2.5 border-l-2 px-3 py-2 text-[13px] transition-colors',
                    isActive
                      ? 'border-orange bg-white text-ink font-medium'
                      : 'border-transparent text-muted hover:bg-white/70 hover:text-ink',
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  <span>{label}</span>
                </div>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-rule p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex size-8 shrink-0 items-center justify-center bg-ink font-mono text-[11px] text-paper">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-ink">{displayName}</div>
                <div className="truncate font-mono text-[11px] uppercase tracking-[0.06em] text-muted">
                  {roleTitle}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                title="Notifications"
                aria-label="Notifications"
                className="relative p-1.5 text-muted hover:text-ink"
              >
                <Bell className="size-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-0.5 top-0.5 flex size-3.5 items-center justify-center rounded-full bg-orange font-mono text-[8px] text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 text-muted hover:text-ink"
              >
                <LogOut className="size-4" />
              </button>
            </div>
          </div>

          {notifOpen && (
            <div className="border border-rule bg-white p-2.5 space-y-2 max-h-60 overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="mono-label !text-[9px]">Inbox ({unreadCount})</span>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void markAllNotificationsRead()}
                      className="font-mono text-[9px] uppercase text-orange hover:underline"
                    >
                      Mark all
                    </button>
                  )}
                  {typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default' && (
                    <button
                      type="button"
                      onClick={() => void Notification.requestPermission()}
                      className="font-mono text-[9px] uppercase text-ink hover:underline"
                    >
                      Enable push
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="font-mono text-[9px] uppercase text-muted hover:text-ink"
                  >
                    Close
                  </button>
                </div>
              </div>
              {notifications.length === 0 ? (
                <p className="text-[11px] text-muted">No notifications yet.</p>
              ) : (
                <ul className="divide-y divide-rule">
                  {notifications.slice(0, 6).map((n) => (
                    <li key={n.id} className="py-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!n.read) await markNotificationRead(n.id)
                          if (n.linkTo) navigate(n.linkTo)
                          setNotifOpen(false)
                        }}
                        className="w-full text-left"
                      >
                        <div className={cn('text-[11px]', n.read ? 'text-muted' : 'font-semibold text-ink')}>
                          {n.title}
                        </div>
                        <div className="truncate text-[10px] text-muted">{n.summary}</div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {allowedSurfaces.length > 1 && (
            <div
              className={cn(
                'grid gap-px border border-rule bg-rule',
                allowedSurfaces.length === 3 ? 'grid-cols-3' : 'grid-cols-2',
              )}
            >
              {allowedSurfaces.map((s) => (
                <Link
                  key={s}
                  to={`/${s}`}
                  className={cn(
                    'bg-paper px-1 py-1.5 text-center font-mono text-[10px] uppercase tracking-[0.06em] transition-colors',
                    s === surface ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
                  )}
                >
                  {LABEL[s]}
                </Link>
              ))}
            </div>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <div className="flex h-14 items-center justify-between border-b border-rule bg-paper px-4 md:hidden">
          <Link to="/?landing=1" aria-label="CrewOS home">
            <Logo compact />
          </Link>
          <div className="flex items-center gap-2">
            {allowedSurfaces.length > 1 && (
              <div className="flex border border-rule">
                {allowedSurfaces.map((s) => (
                  <Link
                    key={s}
                    to={`/${s}`}
                    className={cn(
                      'min-h-[36px] flex items-center px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.06em]',
                      s === surface ? 'bg-ink text-paper' : 'bg-paper text-muted',
                    )}
                  >
                    {LABEL[s]}
                  </Link>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifications"
              className="relative p-2 text-muted hover:text-ink"
            >
              <Bell className="size-4" />
              {unreadCount > 0 && (
                <span className="absolute right-1 top-1 flex size-3.5 items-center justify-center rounded-full bg-orange font-mono text-[8px] text-white">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              className="p-2 text-muted hover:text-ink"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>

        <main id="main-content" className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 pb-24 sm:px-6 md:px-8 md:py-7 md:pb-8">
          <div className="mx-auto flex min-h-full w-full max-w-[1280px] flex-col justify-between 2xl:max-w-[1520px]">
            {!isOnline && (
              <div
                role="status"
                className="mb-4 flex items-center gap-2 border border-amber bg-amber/10 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-amber"
              >
                <WifiOff className="size-3.5 shrink-0" />
                Offline mode — check-in and live sync require connectivity.
              </div>
            )}
            {activeBroadcasts.length > 0 && (
              <div className="mb-4 space-y-2">
                {activeBroadcasts.map((b) => {
                  const acked = actingMember ? b.acknowledgedByMemberIds.includes(actingMember.id) : false
                  return (
                    <div
                      key={b.id}
                      role="alert"
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-3 border px-3.5 py-2.5',
                        b.severity === 'critical'
                          ? 'border-red bg-red/10 text-ink'
                          : b.severity === 'warning'
                            ? 'border-amber bg-amber/10 text-ink'
                            : 'border-orange bg-orange/10 text-ink',
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <Megaphone className="mt-0.5 size-4 shrink-0 text-orange" />
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em]">
                            {b.title} · <span className="text-muted">by {b.createdByName}</span>
                          </div>
                          <p className="text-[12px] text-ink-2">{b.message}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] text-muted">
                          {b.acknowledgedByMemberIds.length} ack
                        </span>
                        {!acked && (
                          <button
                            type="button"
                            onClick={() => void acknowledgeBroadcast(b.id)}
                            className="inline-flex items-center gap-1 border border-ink bg-ink px-2.5 py-1 font-mono text-[10px] uppercase text-paper hover:bg-orange hover:border-orange"
                          >
                            <CheckCircle2 className="size-3" /> Ack
                          </button>
                        )}
                        {canResolveBroadcast && (
                          <button
                            type="button"
                            onClick={() => void resolveBroadcast(b.id)}
                            className="border border-rule bg-paper px-2.5 py-1 font-mono text-[10px] uppercase text-muted hover:border-ink hover:text-ink"
                          >
                            Resolve
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            <AnimatePresence mode="wait">
              <motion.div
                key={loc.pathname}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>

            <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-3 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
              <span>CrewOS · {org?.name ?? 'Workspace'}</span>
              <span>
                {LABEL[surface]} surface · Tenant-isolated
              </span>
            </footer>
          </div>
        </main>

        {/* Mobile Bottom Nav (44px+ targets) */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex border-t border-rule bg-paper/95 backdrop-blur md:hidden"
        >
          {mobileItems.map(({ label, to, icon: Icon }) => (
            <NavLink key={to} to={to} className="min-w-0 flex-1" onClick={() => setMoreOpen(false)}>
              {({ isActive }) => (
                <div
                  className={cn(
                    'flex min-h-[52px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px]',
                    isActive ? 'text-orange font-medium' : 'text-muted',
                  )}
                >
                  <Icon className="size-4" />
                  <span className="truncate max-w-full">{label}</span>
                </div>
              )}
            </NavLink>
          ))}
          {overflowItems.length > 0 && (
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className={cn(
                'flex flex-1 min-h-[52px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px]',
                moreOpen ? 'text-orange font-medium' : 'text-muted',
              )}
              aria-expanded={moreOpen}
              aria-label="More pages"
            >
              <MoreHorizontal className="size-4" />
              <span>More</span>
            </button>
          )}
        </nav>

        {/* Mobile More Sheet */}
        {moreOpen && (
          <div className="fixed inset-0 z-40 bg-ink/40 md:hidden" onClick={() => setMoreOpen(false)}>
            <div
              className="fixed inset-x-0 bottom-[53px] max-h-[70vh] overflow-y-auto border-t border-rule bg-paper p-4 shadow-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="mono-label">All {LABEL[surface]} pages</span>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  className="p-1 text-muted hover:text-ink"
                  aria-label="Close menu"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {overflowItems.map(({ label, to, icon: Icon }) => (
                  <Link
                    key={to}
                    to={to}
                    onClick={() => setMoreOpen(false)}
                    className="flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-sharp)] border border-rule bg-white px-3 py-2 text-[13px] font-medium text-ink"
                  >
                    <Icon className="size-4 text-muted" />
                    <span>{label}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}
        <GlobalSpotlight open={spotlightOpen} onClose={() => setSpotlightOpen(false)} allowedSurfaces={allowedSurfaces} />
      </div>
    </div>
  )
}
