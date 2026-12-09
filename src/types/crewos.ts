export type OrgRole = 'owner' | 'admin' | 'manager' | 'employee' | 'safety_officer';
export type MemberStatus = 'active' | 'invited' | 'offboarded';

export type MemberPermission =
  | 'enroll_employees'
  | 'remove_employees'
  | 'manage_departments'
  | 'manage_roles_and_perks'
  | 'issue_managerkey_pins'
  | 'approve_leave'
  | 'manage_shifts'
  | 'manage_events'
  | 'manage_tasks'
  | 'manage_geofences'
  | 'manage_channels'
  | 'manage_hub'
  | 'view_analytics_audit'
  | 'use_copilot';

export interface PermissionDefinition {
  key: MemberPermission;
  label: string;
  category: 'People & Governance' | 'Operations & Approvals' | 'Workspace & Intelligence';
  description: string;
}

export const MEMBER_PERMISSION_CATALOG: PermissionDefinition[] = [
  {
    key: 'enroll_employees',
    label: 'Enroll Employees',
    category: 'People & Governance',
    description: 'Create employee accounts with credentials & WhatsApp handoff inside assigned workspaces.',
  },
  {
    key: 'remove_employees',
    label: 'Remove / Offboard Staff',
    category: 'People & Governance',
    description: 'Offboard or reactivate non-admin employees (never Admins/Owners).',
  },
  {
    key: 'manage_departments',
    label: 'Manage Departments',
    category: 'People & Governance',
    description: 'Dynamically add, edit, assign, and remove departments.',
  },
  {
    key: 'manage_roles_and_perks',
    label: 'Transfer Roles & Perks',
    category: 'People & Governance',
    description: 'Grant or revoke perks on non-admin employees (Admin Immunity always enforced).',
  },
  {
    key: 'issue_managerkey_pins',
    label: 'ManagerKey PIN Desk',
    category: 'Operations & Approvals',
    description: 'Generate 60-second supervised check-in PINs and audited overrides.',
  },
  {
    key: 'approve_leave',
    label: 'Approve Leave Requests',
    category: 'Operations & Approvals',
    description: 'Review, approve, or reject crew leave requests with atomic balance updates.',
  },
  {
    key: 'manage_events',
    label: 'Manage Event Calendar',
    category: 'Operations & Approvals',
    description: 'Create, edit, publish, and cancel org-wide or workspace workforce events.',
  },
  {
    key: 'manage_shifts',
    label: 'Schedule Shifts',
    category: 'Operations & Approvals',
    description: 'Create, assign, publish, and update operational shifts.',
  },
  {
    key: 'manage_tasks',
    label: 'Assign & Verify Tasks',
    category: 'Operations & Approvals',
    description: 'Create shift checklists and verify submitted employee tasks.',
  },
  {
    key: 'manage_geofences',
    label: 'Edit Geofences',
    category: 'Workspace & Intelligence',
    description: 'Configure workspace GPS perimeters and attendance zones.',
  },
  {
    key: 'manage_channels',
    label: 'Moderate Crew Chat',
    category: 'Workspace & Intelligence',
    description: 'Create scoped channels, post announcements, and pin messages.',
  },
  {
    key: 'manage_hub',
    label: 'Manage Workstation Hub',
    category: 'Workspace & Intelligence',
    description: 'Publish, edit, and organize SOPs, links, and internal tools.',
  },
  {
    key: 'view_analytics_audit',
    label: 'Analytics & Audit Trail',
    category: 'Workspace & Intelligence',
    description: 'Inspect workforce metrics, export scoped CSVs, and read audit logs.',
  },
  {
    key: 'use_copilot',
    label: 'Crew Copilot AI',
    category: 'Workspace & Intelligence',
    description: 'Generate grounded AI shift briefs and operational Q&A.',
  },
];

export const ALL_MEMBER_PERMISSIONS: MemberPermission[] = MEMBER_PERMISSION_CATALOG.map((p) => p.key);

export interface GeofenceZone {
  id: string;
  name: string;
  shape: 'circle';
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  active: boolean;
}

export interface OrgHoliday {
  date: string; // YYYY-MM-DD
  name: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  locale: string;
  workingWeek: string[];
  status: 'active' | 'suspended';
  ownerUid: string;
  requirePinOnClockOut: boolean;
  gracePeriodMinutes?: number;
  roundingPolicy?: 'none' | '5m' | '15m';
  holidays?: OrgHoliday[];
  blackoutDates?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Department {
  id: string;
  orgId: string;
  workspaceId: string;
  name: string;
  description?: string;
  accentColor: string;
  leadMemberId?: string;
  parentDepartmentId?: string;
  status?: 'active' | 'archived';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkspaceCodeIndex {
  code8: string;
  orgId: string;
  workspaceId: string;
  workspaceName: string;
  orgName: string;
  status: 'active' | 'inactive';
  updatedAt?: unknown;
}

export type ChatModerationScope = 'entire_workspace' | 'department_hierarchy' | 'custom_departments';

export interface OrgMember {
  id: string;
  orgId: string;
  userId?: string;
  email?: string;
  whatsappPhone?: string;
  displayName: string;
  title: string;
  role: OrgRole;
  status: MemberStatus;
  teamIds: string[];
  departmentIds: string[];
  workspaceIds: string[];
  managerIds: string[];
  primaryManagerId?: string;
  permissions: MemberPermission[];
  perkScope?: 'org' | 'branches';
  samePerksForAllBranches?: boolean;
  branchPermissions?: Record<string, MemberPermission[]>;
  chatModerationScope?: ChatModerationScope;
  chatModerationDepartmentIds?: string[];
  annualLeaveBalance: number;
  sickLeaveBalance: number;
  personalLeaveBalance: number;
  onboardingCompleted?: boolean;
  workMode?: 'onsite' | 'hybrid' | 'remote';
  hybridModeType?: 'fixed_days' | 'flexible_count';
  hybridRemoteDays?: string[];
  hybridRemoteDaysPerWeek?: number;
  attendanceWindowStart?: string;
  compulsoryPeriodStart?: string;
  compulsoryPeriodEnd?: string;
  halfDayCutoff?: string;
  attendanceWindowEnd?: string;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProvisionedEmployeeReceipt {
  memberId: string;
  displayName: string;
  email: string;
  tempPassword: string;
  whatsappPhone: string;
  workspaceName: string;
  workspaceCode8: string;
  departmentNames: string[];
  orgName: string;
  permissions: MemberPermission[];
}

export interface Team {
  id: string;
  orgId: string;
  name: string;
  department: string;
  leadMemberId?: string;
  status: 'active' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Workspace {
  id: string;
  orgId: string;
  name: string;
  code: string;
  workspaceCode8: string;
  address: string;
  timezone: string;
  operatingHours?: string;
  emergencyInfo?: string;
  siteInstructions?: string;
  operationalStatus?: 'normal' | 'restricted' | 'maintenance' | 'closed';
  imageUrl?: string;
  parentWorkspaceId?: string;
  status: 'active' | 'inactive';
  geofences: GeofenceZone[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrgInvite {
  id: string;
  orgId: string;
  tokenHash: string;
  targetRole: Exclude<OrgRole, 'owner'>;
  targetEmail?: string;
  teamIds: string[];
  workspaceIds: string[];
  primaryManagerId?: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expiresAt: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ManagerKeyRequest {
  id: string;
  orgId: string;
  employeeId: string;
  employeeName: string;
  workspaceId: string;
  workspaceName: string;
  shiftId?: string;
  intent: 'clock_in' | 'clock_out';
  primaryManagerId: string;
  backupManagerIds: string[];
  status: 'pending' | 'pin_issued' | 'verified' | 'expired' | 'locked' | 'escalated';
  distanceMeters: number;
  accuracyMeters: number;
  matchedZoneName?: string;
  offsite?: boolean;
  attempts: number;
  expiresAtIso?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductivityPing {
  id: string;
  sentAt: string;
  expiresAt: string;
  sentBy: string;
  status: 'pending' | 'answered' | 'missed';
  answeredAt?: string;
  note?: string;
}

export interface AttendanceSession {
  id: string;
  orgId: string;
  employeeId: string;
  workspaceId: string;
  shiftId?: string;
  matchedZoneId?: string;
  status: 'checked_in' | 'on_break' | 'checked_out' | 'rejected';
  clockInAt: string;
  clockOutAt?: string;
  breakStartedAt?: string;
  breakMinutes: number;
  verificationMethod: 'managerkey_pin' | 'manager_override' | 'remote_checkin';
  verifiedByManagerId?: string;
  overrideReason?: string;
  workMode?: 'onsite' | 'hybrid' | 'remote';
  shiftIntent?: string;
  wrapUpNote?: string;
  dayClassification?: 'full_day' | 'half_day' | 'unpresent' | 'rejected';
  productivityPings?: ProductivityPing[];
  reviewedBy?: string;
  reviewNote?: string;
  distanceMeters?: number;
  accuracyMeters?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceEvent {
  id: string;
  orgId: string;
  sessionId?: string;
  employeeId: string;
  workspaceId: string;
  eventType:
    | 'clock_in'
    | 'break_start'
    | 'break_end'
    | 'clock_out'
    | 'geofence_denied'
    | 'pin_failed'
    | 'correction_requested'
    | 'correction_approved'
    | 'correction_rejected'
    | 'manager_override'
    | 'productivity_ping'
    | 'productivity_ping_answered'
    | 'attendance_rejected';
  actorMemberId: string;
  reason?: string;
  distanceMeters?: number;
  accuracyMeters?: number;
  serverTimestampIso: string;
  createdAt?: unknown;
}

export type LeaveCategory = 'annual' | 'sick' | 'personal';

export interface LeaveRequest {
  id: string;
  orgId: string;
  employeeId: string;
  employeeName: string;
  category: LeaveCategory;
  startDate: string;
  endDate: string;
  isPartialDay: boolean;
  hours?: number;
  daysCount: number;
  status: 'pending' | 'approved' | 'rejected' | 'changes_requested' | 'cancelled';
  approverMemberId: string;
  reviewerComment?: string;
  hasCoverageConflict: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaveLedgerEntry {
  id: string;
  orgId: string;
  employeeId: string;
  leaveRequestId?: string;
  category: LeaveCategory;
  deltaDays: number;
  balanceAfter: number;
  entryType: 'accrual' | 'debit_approved' | 'credit_cancelled' | 'adjustment';
  actorMemberId: string;
  createdAt?: unknown;
}

export interface Shift {
  id: string;
  orgId: string;
  title: string;
  workspaceId: string;
  teamId: string;
  assignedMemberId?: string;
  date: string;
  startTime: string;
  endTime: string;
  timezone: string;
  breakMinutes: number;
  status: 'draft' | 'published' | 'completed' | 'cancelled';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface Task {
  id: string;
  orgId: string;
  title: string;
  description?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'submitted' | 'verified' | 'rework';
  workspaceId: string;
  teamId?: string;
  assigneeMemberId: string;
  creatorMemberId: string;
  dueDate: string;
  checklistItems: ChecklistItem[];
  verificationComment?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Channel {
  id: string;
  orgId: string;
  name: string;
  kind: 'announcement' | 'team' | 'workspace' | 'branch' | 'department' | 'direct';
  scopeId?: string;
  workspaceId?: string;
  postRoles: string[];
  memberIds: string[];
  description?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChannelMessage {
  id: string;
  orgId: string;
  channelId: string;
  authorMemberId: string;
  authorName: string;
  authorRole?: string;
  body: string;
  pinned: boolean;
  deleted?: boolean;
  moderatedBy?: string;
  reactions?: Record<string, string[]>;
  reportedBy?: string[];
  replyToId?: string;
  replyPreview?: string;
  createdAt?: unknown;
}

export interface WorkstationResource {
  id: string;
  orgId: string;
  title: string;
  description?: string;
  resourceType: 'link' | 'sop' | 'form' | 'contact' | 'page';
  destination: string;
  collectionName: string;
  visibilityScope: 'org' | 'workspace' | 'team' | 'role';
  visibilityTargets: string[];
  pinned: boolean;
  active: boolean;
  brokenReported: boolean;
  ownerMemberId: string;
  expiresAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  orgId: string;
  actorUid: string;
  actorMemberId: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  severity: 'info' | 'warning' | 'security';
  createdAt?: unknown;
}

export interface ShiftBriefResponse {
  mode: 'gemini' | 'deterministic_fallback';
  generatedAt: string;
  scopeLabel: string;
  fallbackReason?: string;
  summary: string;
  workforceStatus: {
    scheduled: number;
    checkedIn: number;
    onLeave: number;
    missingOrLate: number;
    openTasks: number;
  };
  priorities: string[];
  risks: string[];
  suggestedActions: Array<{
    title: string;
    detail: string;
    requiresHumanConfirmation: true;
  }>;
  evidenceRefs: string[];
}

export interface ShiftSwapOffer {
  id: string;
  orgId: string;
  shiftId: string;
  workspaceId: string;
  shiftTitle: string;
  shiftDate: string;
  startTime: string;
  endTime: string;
  offeredByMemberId: string;
  offeredByName: string;
  mode: 'pickup' | 'swap';
  note?: string;
  status: 'open' | 'requested' | 'approved' | 'rejected' | 'cancelled';
  claimedByMemberId?: string;
  claimedByName?: string;
  reviewedByMemberId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShiftHandover {
  id: string;
  orgId: string;
  workspaceId: string;
  shiftDate: string;
  authorMemberId: string;
  authorName: string;
  completedSummary: string;
  pendingItems: string[];
  blockedSummary?: string;
  equipmentStatus?: string;
  nextShiftPriorities?: string;
  acknowledgedByMemberId?: string;
  acknowledgedByName?: string;
  acknowledgedAtIso?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IncidentReport {
  id: string;
  orgId: string;
  workspaceId: string;
  reporterMemberId: string;
  reporterName: string;
  category: 'hazard' | 'equipment' | 'security' | 'sos_urgent' | 'other';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  status: 'submitted' | 'acknowledged' | 'investigating' | 'resolved' | 'closed';
  responderMemberId?: string;
  responderName?: string;
  resolutionNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PulseEntry {
  id: string;
  orgId: string;
  mood: number;
  anonymous: true;
  note?: string;
  workspaceId?: string;
  createdAt?: unknown;
}

export interface SkillRecord {
  id: string;
  orgId: string;
  employeeId: string;
  name: string;
  category: string;
  status: 'self_reported' | 'verified' | 'expired';
  notes?: string;
  verifiedByMemberId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface KudoEntry {
  id: string;
  orgId: string;
  fromMemberId: string;
  fromName?: string;
  toMemberId: string;
  toName?: string;
  category: 'teamwork' | 'safety' | 'reliability' | 'craft';
  message: string;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  orgId: string;
  recipientMemberId: string;
  type: 'managerkey' | 'attendance' | 'leave' | 'shift' | 'task' | 'incident' | 'ai' | 'event';
  title: string;
  summary: string;
  linkTo?: string;
  read: boolean;
  createdAt?: unknown;
}

export type WorkforceEventCategory =
  | 'all_hands'
  | 'training'
  | 'maintenance'
  | 'holiday'
  | 'compliance'
  | 'social'
  | 'safety_drill';

export type EventRsvpStatus = 'going' | 'maybe' | 'declined';

export interface WorkforceEvent {
  id: string;
  orgId: string;
  title: string;
  description: string;
  category: WorkforceEventCategory;
  scope: 'org' | 'workspaces';
  workspaceIds: string[];
  departmentTag?: string;
  date: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  allDay: boolean;
  location: string;
  meetingUrl?: string;
  mandatory: boolean;
  capacity?: number;
  recurrence: 'none' | 'weekly' | 'monthly';
  status: 'scheduled' | 'cancelled';
  organizerMemberId: string;
  organizerName: string;
  rsvps: Record<string, EventRsvpStatus>;
  checkedInMemberIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BroadcastAlert {
  id: string;
  orgId: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  scope: 'org' | 'workspaces';
  workspaceIds: string[];
  active: boolean;
  createdByMemberId: string;
  createdByName: string;
  acknowledgedByMemberIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const DEFAULT_MANAGER_PERKS: MemberPermission[] = [
  'issue_managerkey_pins',
  'approve_leave',
  'manage_shifts',
  'manage_events',
  'manage_tasks',
  'manage_channels',
  'manage_hub',
  'use_copilot',
];

export interface RoleTemplate {
  id: string;
  orgId: string;
  name: string;
  baseRole: Exclude<OrgRole, 'owner'>;
  permissions: MemberPermission[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShiftTemplate {
  id: string;
  orgId: string;
  name: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  roleLabel?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
