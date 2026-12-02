import { motion } from 'motion/react';
import { Building2, Layers, ArrowRight, LogOut, ShieldCheck } from 'lucide-react';
import { useCrewOS } from '@/context/CrewOSContext';
import { MEMBER_PERMISSION_CATALOG } from '@/types/crewos';
import { Logo } from '@/components/ui/Logo';

export function DepartmentSessionGate() {
  const {
    org,
    actingMember,
    workspaces,
    departments,
    sessionWorkspaceId,
    selectDepartmentSession,
    logout,
  } = useCrewOS();

  if (!actingMember || !org) return null;

  const activeWs =
    workspaces.find((w) => w.id === sessionWorkspaceId) ||
    workspaces.find((w) => actingMember.workspaceIds.includes(w.id)) ||
    null;

  const assignedDepartments = departments.filter(
    (d) => actingMember.departmentIds.includes(d.id) && (!activeWs || d.workspaceId === activeWs.id)
  );

  const grantedPerkLabels = actingMember.permissions
    .map((key) => MEMBER_PERMISSION_CATALOG.find((p) => p.key === key)?.label || key)
    .slice(0, 6);

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      <header className="w-full max-w-[1160px] mx-auto px-6 py-5 flex items-center justify-between gap-4 border-b border-rule">
        <div className="flex items-center gap-3">
          <Logo />
          <div>
            <p className="font-display font-bold text-sm leading-tight">{org.name}</p>
            {activeWs && (
              <p className="text-[11px] font-mono text-muted">
                {activeWs.name} · ID {activeWs.workspaceCode8 || activeWs.code}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-1.5 px-3 py-2 border border-rule bg-paper-2 hover:bg-paper-3 rounded-[var(--radius-sharp)] text-xs font-semibold"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-6 py-10 space-y-6">
        <div className="space-y-2">
          <span className="mono-label text-orange">Delegated Department Session</span>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            Select your department session
          </h1>
          <p className="text-sm text-muted">
            Signed in as <strong>{actingMember.displayName}</strong>. Choose which assigned department you are managing right now.
          </p>
        </div>

        <div className="docket p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-ink">
            <ShieldCheck className="w-4 h-4 text-orange" />
            <span>Active Delegated Perks ({actingMember.permissions.length})</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {grantedPerkLabels.map((lbl) => (
              <span key={lbl} className="px-2 py-0.5 border border-rule bg-paper-2 font-mono text-[11px]">
                {lbl}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {assignedDepartments.map((dept) => {
            const ws = workspaces.find((w) => w.id === dept.workspaceId);
            return (
              <motion.button
                key={dept.id}
                type="button"
                whileHover={{ y: -2 }}
                onClick={() => selectDepartmentSession(dept.id)}
                className="text-left docket p-5 hover:border-orange transition-colors flex flex-col justify-between gap-4 min-h-[132px]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-orange" />
                      <span className="font-display text-base font-bold text-ink">{dept.name}</span>
                    </div>
                    {dept.description && <p className="text-xs text-muted">{dept.description}</p>}
                  </div>
                  <ArrowRight className="w-4 h-4 text-muted shrink-0" />
                </div>
                {ws && (
                  <div className="flex items-center gap-1.5 text-[11px] font-mono text-muted">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>
                      {ws.name} · {ws.workspaceCode8 || ws.code}
                    </span>
                  </div>
                )}
              </motion.button>
            );
          })}
        </div>
      </main>
    </div>
  );
}
