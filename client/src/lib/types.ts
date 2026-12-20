export type Role = 'SUPER_ADMIN' | 'CHIEF' | 'PALACE_STAFF' | 'COMMUNITY_MEMBER';
export type Permission =
  | 'CASE_REGISTER' | 'CASE_MANAGE' | 'CASE_ASSIGN' | 'SUMMONS_PREPARE' | 'SUMMONS_ISSUE'
  | 'HEARING_MANAGE' | 'RECOMMENDATION_RESPOND' | 'STAFF_MANAGE' | 'REPORTS_VIEW';

export interface Palace {
  id: string; name: string; code: string; traditionalArea: string; region: string;
  address?: string | null; phone?: string | null; email?: string | null; description?: string | null; isActive?: boolean;
  _count?: { users: number; cases: number; summons: number };
}

export interface User {
  id: string; email: string; phone: string | null; firstName: string; lastName: string; fullName: string;
  role: Role; permissions: Permission[]; staffTitle: string | null; palaceId: string | null; palace?: Palace | null;
  address: string | null; nationalIdMasked: string | null; isActive: boolean; lastLoginAt: string | null; createdAt: string;
  notifyEmail: boolean; notifySms: boolean; notifyWhatsapp: boolean;
}

export interface UserSummary { id: string; firstName: string; lastName: string; email: string; role: Role; staffTitle: string | null }

export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number; totalPages: number }

export interface ActivityEvent { id: string; action: string; description: string; createdAt: string; isInternal: boolean; actor: UserSummary | null }

export interface DocumentRec { id: string; originalName: string; mimeType: string; size: number; category: string; description: string | null; createdAt: string; uploadedBy: UserSummary; uploadedById: string }
