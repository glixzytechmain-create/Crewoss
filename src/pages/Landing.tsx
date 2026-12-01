import { Link } from 'react-router'
import { motion } from 'motion/react'
import { ArrowRight, KeyRound, MapPin, Sparkles, MessageCircle } from 'lucide-react'

const features = [
  { icon: KeyRound, title: 'ManagerKey', desc: 'Supervisor-authorized one-time PIN attendance. No buddy punching.' },
  { icon: MapPin, title: 'Geofenced', desc: 'Check in only inside your assigned workspace. Zero background tracking.' },
  { icon: MessageCircle, title: 'Crew Chat', desc: 'Team and workspace channels, announcements and a resource hub.' },
  { icon: Sparkles, title: 'Crew Copilot', desc: 'AI shift briefs grounded in your real, authorized data.' },
]

export default function Landing() {
  return (
    <div className="min-h-full overflow-hidden">
      <header className="mx-auto flex max-w-6xl items-center justify-between p-6">
        <span className="font-display text-2xl font-bold">Crew<span className="text-gradient">OS</span></span>
        <Link to="/app" className="rounded-full px-4 py-2 text-sm glass hover:bg-white/10">Sign in</Link>
      </header>

      <section className="mx-auto max-w-4xl px-6 pt-20 text-center">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
          className="mx-auto mb-6 inline-flex rounded-full px-4 py-1.5 text-xs text-muted glass">
          ✦ The workforce OS for the next generation
        </motion.div>
        <motion.h1 initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.1 }}
          className="font-display text-5xl font-bold leading-tight tracking-tight md:text-7xl">
          Less admin.<br /><span className="text-gradient">Better crews.</span>
        </motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }}
          className="mx-auto mt-6 max-w-xl text-lg text-muted">
          Attendance, leave, shifts, chat and workplace resources in one connected app your team will actually like.
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}
          className="mt-10 flex flex-wrap justify-center gap-3">
          {[['/app', 'Employee app'], ['/manager', 'Manager'], ['/admin', 'Admin']].map(([to, l], i) => (
            <Link key={to} to={to} className={i === 0
              ? 'group inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 font-medium text-white shadow-lg shadow-brand/30 hover:bg-brand/90'
              : 'rounded-full px-6 py-3 glass hover:bg-white/10'}>
              {l}{i === 0 && <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />}
            </Link>
          ))}
        </motion.div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-6 py-24 sm:grid-cols-2 lg:grid-cols-4">
        {features.map(({ icon: Icon, title, desc }, i) => (
          <motion.div key={title} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
            transition={{ delay: i * 0.08 }} whileHover={{ y: -6 }} className="rounded-2xl p-6 glass">
            <div className="mb-4 inline-flex rounded-xl bg-brand/15 p-2.5"><Icon className="size-5 text-brand" /></div>
            <h3 className="font-display text-lg font-semibold">{title}</h3>
            <p className="mt-1 text-sm text-muted">{desc}</p>
          </motion.div>
        ))}
      </section>
    </div>
  )
}
