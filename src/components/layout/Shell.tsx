import { NavLink, Outlet, Link } from 'react-router'
import { motion, AnimatePresence } from 'motion/react'
import { useLocation } from 'react-router'
import { NAV, type Surface } from './nav'
import { cn } from '@/lib/utils'

const LABEL: Record<Surface, string> = { app: 'Employee', manager: 'Manager', admin: 'Admin' }

export default function Shell({ surface }: { surface: Surface }) {
  const items = NAV[surface]
  const loc = useLocation()
  const mobileItems = items.slice(0, 5) // PRD: max five primary mobile items

  return (
    <div className="flex h-full">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col gap-1 border-r border-border p-4 glass">
        <Link to="/" className="mb-6 px-2 font-display text-2xl font-bold">
          Crew<span className="text-gradient">OS</span>
        </Link>
        <div className="mb-2 px-2 text-xs uppercase tracking-widest text-muted">{LABEL[surface]}</div>
        {items.map(({ label, to, icon: Icon }) => (
          <NavLink key={to} to={to} className="relative">
            {({ isActive }) => (
              <div className={cn('relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors',
                isActive ? 'text-fg' : 'text-muted hover:text-fg')}>
                {isActive && (
                  <motion.div layoutId="nav-pill" className="absolute inset-0 rounded-xl bg-brand/15 ring-1 ring-brand/40"
                    transition={{ type: 'spring', stiffness: 500, damping: 35 }} />
                )}
                <Icon className="relative size-4" />
                <span className="relative">{label}</span>
              </div>
            )}
          </NavLink>
        ))}
        <div className="mt-auto flex gap-1 rounded-xl bg-surface-2 p-1 text-xs">
          {(Object.keys(NAV) as Surface[]).map((s) => (
            <Link key={s} to={`/${s}`} className={cn('flex-1 rounded-lg py-1.5 text-center',
              s === surface ? 'bg-brand text-white' : 'text-muted hover:text-fg')}>{LABEL[s]}</Link>
          ))}
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto pb-24 md:pb-0">
        <AnimatePresence mode="wait">
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }} className="mx-auto max-w-6xl p-4 md:p-8">
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-3 bottom-3 z-50 flex justify-around rounded-2xl p-2 glass md:hidden">
        {mobileItems.map(({ label, to, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) =>
            cn('flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[10px]', isActive ? 'text-brand' : 'text-muted')}>
            <Icon className="size-5" />{label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
