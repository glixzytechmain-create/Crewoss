import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Building2,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Hash,
  Layers,
  ArrowLeft,
  LogOut,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { useCrewOS } from '@/context/CrewOSContext';
import { WorkspaceLocationPicker, type WorkspaceLocationValue } from '@/components/WorkspaceLocationPicker';
import { Logo } from '@/components/ui/Logo';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function OrgOnboardingStudio({ canCancel = false }: { canCancel?: boolean }) {
  const {
    user,
    clearPendingInviteFromUrl,
    createOrganization,
    setShowOrgOnboarding,
    logout,
  } = useCrewOS();

  const [orgName, setOrgName] = useState('');
  const [ownerTitle, setOwnerTitle] = useState('Founder & Operations Owner');
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York'
  );
  const [firstWorkspaceName, setFirstWorkspaceName] = useState('');
  const [firstWorkspaceAddress, setFirstWorkspaceAddress] = useState('');
  const [locationValue, setLocationValue] = useState<WorkspaceLocationValue>({
    lat: null,
    lng: null,
    radiusMeters: 100,
  });
  const [locationLabel, setLocationLabel] = useState('');
  const [stagedLocations, setStagedLocations] = useState<
    Array<{ id: string; name: string; centerLat: number; centerLng: number; radiusMeters: number }>
  >([]);
  const [workingWeek, setWorkingWeek] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const toggleDay = (day: string) => {
    setWorkingWeek((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const handleAddStagedLocation = () => {
    setCreateError(null);
    if (stagedLocations.length >= 9) {
      setCreateError('You can add up to 10 locations to a single workspace.');
      return;
    }
    if (locationValue.lat === null || locationValue.lng === null) {
      setCreateError('Pin a location on the map first before adding another location.');
      return;
    }
    if (!locationValue.radiusMeters || locationValue.radiusMeters < 20 || locationValue.radiusMeters > 2000) {
      setCreateError('Enter a valid geofence radius between 20m and 2000m.');
      return;
    }
    const label =
      locationLabel.trim() ||
      locationValue.address?.split(',')[0]?.trim() ||
      `Location ${stagedLocations.length + 1}`;
    setStagedLocations((prev) => [
      ...prev,
      {
        id: `init_loc_${Date.now().toString(36)}_${prev.length}`,
        name: label.slice(0, 60),
        centerLat: locationValue.lat!,
        centerLng: locationValue.lng!,
        radiusMeters: locationValue.radiusMeters,
      },
    ]);
    setLocationLabel('');
    setLocationValue({ lat: null, lng: null, radiusMeters: 100 });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (orgName.trim().length < 2) {
      setCreateError('Enter an organization name (at least 2 characters).');
      return;
    }

    const currentPinned =
      locationValue.lat !== null && locationValue.lng !== null
        ? {
            name:
              locationLabel.trim() ||
              `${(firstWorkspaceName.trim() || orgName.trim()).slice(0, 20)} Location ${stagedLocations.length + 1}`,
            centerLat: locationValue.lat,
            centerLng: locationValue.lng,
            radiusMeters: locationValue.radiusMeters,
          }
        : null;

    if (
      currentPinned &&
      (!currentPinned.radiusMeters || currentPinned.radiusMeters < 20 || currentPinned.radiusMeters > 2000)
    ) {
      setCreateError('Enter a valid geofence radius between 20m and 2000m.');
      return;
    }

    const allLocations = [
      ...stagedLocations.map(({ name, centerLat, centerLng, radiusMeters }) => ({
        name,
        centerLat,
        centerLng,
        radiusMeters,
      })),
      ...(currentPinned ? [currentPinned] : []),
    ];

    if (allLocations.length === 0) {
      setCreateError('Pin at least one workspace location on the map (search, click the map, or use Current Location).');
      return;
    }

    const [primaryLoc, ...extraLocs] = allLocations;
    setCreating(true);
    try {
      const res = await createOrganization({
        orgName,
        timezone,
        ownerTitle,
        workingWeek,
        firstWorkspaceName: firstWorkspaceName.trim() || `${orgName.trim()} HQ`,
        firstWorkspaceAddress:
          firstWorkspaceAddress.trim() || locationValue.address || 'Primary Physical Site',
        firstWorkspaceLat: primaryLoc.centerLat,
        firstWorkspaceLng: primaryLoc.centerLng,
        firstWorkspaceRadiusMeters: primaryLoc.radiusMeters,
        extraLocations: extraLocs,
      });
      if (!res.ok) setCreateError(res.error || 'Could not create organization.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      <header className="w-full max-w-[1160px] mx-auto px-6 py-5 flex items-center justify-between gap-4 border-b border-rule">
        <div className="flex items-center gap-3">
          {canCancel && (
            <button
              type="button"
              onClick={() => {
                clearPendingInviteFromUrl();
                setShowOrgOnboarding(false);
              }}
              className="p-2 border border-rule bg-paper-2 hover:bg-paper-3 rounded-[var(--radius-sharp)]"
              aria-label="Back to workspace"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <Logo />
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline font-mono text-xs text-muted">{user?.email}</span>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] border border-rule bg-paper-2 hover:bg-paper-3 rounded-[var(--radius-sharp)] text-xs font-semibold"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1160px] mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-5 space-y-6"
        >
          <span className="mono-label text-orange">Admin Organization &amp; Workspace Launch</span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.06] text-ink">
            Launch your organization with an auto-generated 8-Digit Workspace ID.
          </h1>
          <p className="text-[14px] text-muted leading-relaxed">
            Pin one or more real sites on Google Maps and set each geofence radius in meters. Employees outside that perimeter cannot generate an Attendance Register PIN.
          </p>

          <div className="docket p-5 space-y-4 text-xs">
            <div className="flex items-start gap-3">
              <Hash className="w-4 h-4 text-orange shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-ink">Automatic 8-Digit Workspace IDs</p>
                <p className="text-muted mt-0.5">
                  Staff sign in strictly with their 8-digit Workspace ID, email, and password.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MessageCircle className="w-4 h-4 text-green shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-ink">Admin-Provisioned Accounts + WhatsApp Share</p>
                <p className="text-muted mt-0.5">
                  Provision staff credentials and send their login pass directly on WhatsApp in one tap.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Layers className="w-4 h-4 text-blue shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-ink">Dynamic Departments &amp; Smart Funnel</p>
                <p className="text-muted mt-0.5">
                  Zero preset departments. Auto-creates workspace all-hands and department-only chat rooms.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-amber shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-ink">Strict Meter-Radius Attendance PIN Gate</p>
                <p className="text-muted mt-0.5">
                  Server-side Haversine validation blocks PIN generation outside your configured geofence meters.
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-7 docket p-6 sm:p-8"
        >
          <div className="flex items-center gap-2.5 pb-4 mb-5 border-b border-rule">
            <Building2 className="w-5 h-5 text-orange" />
            <div>
              <h2 className="font-display text-base font-bold text-ink">
                Create Organization &amp; First Workspace
              </h2>
              <p className="text-xs text-muted">
                Pin your site(s) on Google Maps and set each geofence radius in meters.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block mono-label mb-1.5">Organization / Company Name</label>
              <input
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="e.g. Studio K2, Apex Coffee Roasters"
                required
                className="w-full px-3.5 py-2.5 min-h-[44px] border border-rule bg-paper/40 rounded-[var(--radius-sharp)] text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block mono-label mb-1.5">Your Title (Owner)</label>
                <input
                  value={ownerTitle}
                  onChange={(e) => setOwnerTitle(e.target.value)}
                  placeholder="Founder & Operations Owner"
                  className="w-full px-3.5 py-2.5 min-h-[44px] border border-rule bg-paper/40 rounded-[var(--radius-sharp)] text-sm"
                />
              </div>
              <div>
                <label className="block mono-label mb-1.5">Primary Timezone</label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] border border-rule bg-paper/40 rounded-[var(--radius-sharp)] text-sm"
                >
                  <option value="America/New_York">America/New_York (ET)</option>
                  <option value="America/Chicago">America/Chicago (CT)</option>
                  <option value="America/Los_Angeles">America/Los_Angeles (PT)</option>
                  <option value="Europe/London">Europe/London (GMT/BST)</option>
                  <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                  <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
                  <option value="Asia/Tokyo">Asia/Tokyo (JST)</option>
                </select>
              </div>
            </div>

            <div className="p-4 border border-rule bg-paper-2/60 rounded-[var(--radius-sharp)] space-y-3.5">
              <p className="mono-label text-ink inline-flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-orange" />
                First Workspace (Receives Auto 8-Digit ID)
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={firstWorkspaceName}
                  onChange={(e) => setFirstWorkspaceName(e.target.value)}
                  placeholder="Workspace name (e.g. Flagship HQ)"
                  className="px-3 py-2.5 min-h-[42px] border border-rule bg-white rounded-[var(--radius-sharp)] text-xs"
                />
                <input
                  value={firstWorkspaceAddress}
                  onChange={(e) => setFirstWorkspaceAddress(e.target.value)}
                  placeholder="Street address (auto-filled by map search)"
                  className="px-3 py-2.5 min-h-[42px] border border-rule bg-white rounded-[var(--radius-sharp)] text-xs"
                />
              </div>

              <WorkspaceLocationPicker
                value={locationValue}
                existingZones={stagedLocations}
                title={`Pin Location ${stagedLocations.length + 1} & Geofence Perimeter`}
                onChange={(next) => {
                  setLocationValue(next);
                  if (next.address && !firstWorkspaceAddress) {
                    setFirstWorkspaceAddress(next.address);
                  } else if (next.address && next.address !== locationValue.address && stagedLocations.length === 0) {
                    setFirstWorkspaceAddress(next.address);
                  }
                }}
                heightClass="h-64"
              />

              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap sm:flex-nowrap gap-2">
                  <input
                    value={locationLabel}
                    onChange={(e) => setLocationLabel(e.target.value)}
                    placeholder="Location label (optional, e.g. Main Studio, Annex B)"
                    className="flex-1 px-3 py-2 min-h-[40px] border border-rule bg-white rounded-[var(--radius-sharp)] text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddStagedLocation}
                    disabled={locationValue.lat === null || stagedLocations.length >= 9}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] border border-ink bg-white hover:bg-paper-2 text-ink text-xs font-semibold rounded-[var(--radius-sharp)] disabled:opacity-40 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Location ({stagedLocations.length}/9)
                  </button>
                </div>

                {stagedLocations.length > 0 && (
                  <div className="border border-rule bg-white rounded-[var(--radius-sharp)] divide-y divide-rule">
                    {stagedLocations.map((loc, idx) => (
                      <div key={loc.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-ink truncate">
                            Location {idx + 1}: {loc.name}
                          </p>
                          <p className="font-mono text-[11px] text-muted tabular-nums">
                            {loc.centerLat.toFixed(5)}, {loc.centerLng.toFixed(5)} · Radius {loc.radiusMeters}m
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setStagedLocations((prev) => prev.filter((item) => item.id !== loc.id))
                          }
                          className="text-muted hover:text-red p-1"
                          aria-label={`Remove location ${loc.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block mono-label mb-2">Standard Operating Days</label>
              <div className="flex flex-wrap gap-2">
                {DAYS.map((day) => {
                  const selected = workingWeek.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`px-3 py-1.5 rounded-[var(--radius-sharp)] text-xs font-mono uppercase border transition-colors ${
                        selected
                          ? 'bg-ink text-paper border-ink'
                          : 'bg-white text-muted border-rule hover:text-ink'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            {createError && (
              <div className="p-3 border border-red/40 bg-red/5 text-red text-xs flex items-center gap-2 rounded-[var(--radius-sharp)]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={creating}
              className="w-full py-3 min-h-[48px] bg-orange hover:bg-orange-2 text-white font-display font-bold text-sm rounded-[var(--radius-sharp)] flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {creating ? 'Provisioning Tenant & 8-Digit Workspace ID...' : 'Launch Production Organization'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </motion.div>
      </main>
    </div>
  );
}
