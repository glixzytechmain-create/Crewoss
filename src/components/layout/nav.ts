import {
  Home, Fingerprint, CalendarDays, CalendarRange, Plane, MessageCircle, ListChecks, LayoutGrid, User, Award,
  Gauge, Users, ShieldCheck, Clock, KeyRound, Sparkles, BarChart3,
  Building2, MapPin, ScrollText, FileClock,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export type NavItem = { label: string; to: string; icon: LucideIcon }

// Navigation mirrors PRD §4.1 surface architecture.
export const NAV = {
  app: [
    { label: 'Home', to: '/app/home', icon: Home },
    { label: 'Attendance', to: '/app/attendance', icon: Fingerprint },
    { label: 'Schedule', to: '/app/schedule', icon: CalendarDays },
    { label: 'Chat', to: '/app/chat', icon: MessageCircle },
    { label: 'Leave', to: '/app/leave', icon: Plane },
    { label: 'Tasks', to: '/app/tasks', icon: ListChecks },
    { label: 'Workstation', to: '/app/hub', icon: LayoutGrid },
    { label: 'Pulse & Skills', to: '/app/culture', icon: Award },
    { label: 'Events', to: '/app/calendar', icon: CalendarRange },
    { label: 'Profile', to: '/app/profile', icon: User },
  ],
  manager: [
    { label: 'Overview', to: '/manager/overview', icon: Gauge },
    { label: 'ManagerKey', to: '/manager/key', icon: KeyRound },
    { label: 'Team', to: '/manager/team', icon: Users },
    { label: 'Attendance', to: '/manager/attendance', icon: Clock },
    { label: 'Approvals', to: '/manager/approvals', icon: ShieldCheck },
    { label: 'Shifts', to: '/manager/shifts', icon: CalendarDays },
    { label: 'Events', to: '/manager/calendar', icon: CalendarRange },
    { label: 'Tasks', to: '/manager/tasks', icon: ListChecks },
    { label: 'Channels', to: '/manager/channels', icon: MessageCircle },
    { label: 'Crew Copilot', to: '/manager/copilot', icon: Sparkles },
    { label: 'Reports', to: '/manager/reports', icon: BarChart3 },
  ],
  admin: [
    { label: 'Organization', to: '/admin/org', icon: Building2 },
    { label: 'People', to: '/admin/people', icon: Users },
    { label: 'Workspaces', to: '/admin/workspaces', icon: MapPin },
    { label: 'Events', to: '/admin/calendar', icon: CalendarRange },
    { label: 'Policies', to: '/admin/policies', icon: ScrollText },
    { label: 'Audit', to: '/admin/audit', icon: FileClock },
    { label: 'Analytics', to: '/admin/analytics', icon: BarChart3 },
  ],
} satisfies Record<string, NavItem[]>

export type Surface = keyof typeof NAV
