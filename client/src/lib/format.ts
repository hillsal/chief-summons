export const humanize = (s?: string | null) => (s ? s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : '');

export const CASE_TYPES: Record<string, string> = {
  COMPLAINT: 'Complaint against an individual',
  COMMUNITY_DISPUTE: 'Community dispute',
  LAND_DISPUTE: 'Land-related complaint',
  FAMILY_DISPUTE: 'Family dispute',
  PROPERTY_DISPUTE: 'Property dispute',
  MEDIATION_REQUEST: 'Request for traditional mediation',
  PETITION: 'Petition to the chief',
  CHIEF_INTERVENTION: 'Request for the chief’s intervention',
  SUMMONS_REQUEST: 'Request a summons',
};
export const CASE_TYPE_SHORT: Record<string, string> = {
  COMPLAINT: 'Complaint', COMMUNITY_DISPUTE: 'Community', LAND_DISPUTE: 'Land', FAMILY_DISPUTE: 'Family', PROPERTY_DISPUTE: 'Property',
  MEDIATION_REQUEST: 'Mediation', PETITION: 'Petition', CHIEF_INTERVENTION: 'Intervention', SUMMONS_REQUEST: 'Summons request',
};
export const CASE_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'HEARING_SCHEDULED', 'IN_MEDIATION', 'RESOLVED', 'CLOSED'];
export const SUMMONS_STATUSES = ['PENDING', 'ISSUED', 'DELIVERED', 'ACKNOWLEDGED', 'RESCHEDULED', 'CLOSED'];
export const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];
export const REC_CATEGORIES: Record<string, string> = {
  NEW_SERVICE: 'New service',
  SYSTEM_FEATURE: 'Additional system feature',
  ADMINISTRATION: 'Palace administration',
  COMMUNITY_DEVELOPMENT: 'Community development initiative',
  SUMMONS_REQUIREMENT: 'Summons management requirement',
  STAFF_OPERATIONS: 'Palace staff & operations',
};
export const REC_STATUSES = ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'IMPLEMENTED'];
export const PERMISSIONS: Record<string, { label: string; help: string }> = {
  CASE_REGISTER: { label: 'Register cases', help: 'Record walk-in complaints at the palace' },
  CASE_MANAGE: { label: 'Process cases', help: 'Update cases, record statements, upload evidence' },
  CASE_ASSIGN: { label: 'Assign cases', help: 'Assign cases to palace officers' },
  SUMMONS_PREPARE: { label: 'Prepare summons', help: 'Draft summons for approval, record delivery' },
  SUMMONS_ISSUE: { label: 'Issue summons (delegated authority)', help: 'Approve and issue official summons on behalf of the chief' },
  HEARING_MANAGE: { label: 'Manage hearings', help: 'Schedule, reschedule and record hearing outcomes' },
  RECOMMENDATION_RESPOND: { label: 'Respond to recommendations', help: 'Review and respond to community recommendations' },
  STAFF_MANAGE: { label: 'Manage staff', help: 'Register staff and edit their permissions' },
  REPORTS_VIEW: { label: 'View reports', help: 'Generate and download reports' },
};
export const ROLE_LABEL: Record<string, string> = { SUPER_ADMIN: 'Super administrator', CHIEF: 'Chief', PALACE_STAFF: 'Palace staff', COMMUNITY_MEMBER: 'Community member' };

export const fmtDate = (d?: string | Date | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
export const fmtLongDateTime = (d?: string | Date | null) => (d ? new Date(d).toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' }) : '—');
export function timeAgo(d: string | Date) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return fmtDate(d);
}
export const fmtSize = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1)} MB`);

/** Value for <input type="datetime-local"> */
export const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
