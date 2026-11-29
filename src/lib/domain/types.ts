import type { CourseImportResult } from "@/lib/domain/course-import";
import type { Course, TeacherProfile } from "@/lib/domain/schedule-data";

export type AppRole = "docente" | "direccion" | "admin";

export type Onboarding = {
  role: AppRole;
  school: string;
  code: string;
  complete: boolean;
};

export type ScheduleIdentity = {
  ldapUid: string;
  email: string;
  imageUrl?: string;
  name: string;
  role?: AppRole;
  institutionalRoles?: string[];
};

export type ScheduleSettings = {
  academicTerm: string;
  periodClosed: boolean;
  periodClosedAt?: string;
};

export type ScheduleEvent = {
  id: number;
  teacherId: string;
  actorUserId: string;
  actorName: string;
  eventType: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type ScheduleUser = {
  ldapUid: string;
  email: string;
  imageUrl?: string;
  name: string;
  role: AppRole;
  accountStatus?: string;
  department: string;
  school: string;
  onboardingComplete: boolean;
  lastSeenAt?: string;
  teacherCode?: string;
  teacherCategory?: string;
  academicDegree?: string;
  teacherStatus: TeacherProfile["status"] | null;
  updatedAt: string;
  createdAt: string;
};

export type SchedulePayload = {
  currentUserId: string;
  profile: TeacherProfile;
  teacherMode: "official" | "sandbox" | "administrative";
  teachers: TeacherProfile[];
  users: ScheduleUser[];
  catalog: Course[];
  schools: string[];
  departments: string[];
  settings: ScheduleSettings;
  events: ScheduleEvent[];
  onboarding: Onboarding;
  canUseAdmin: boolean;
  canUseDirection: boolean;
  userName: string;
};

export type InstitutionalUserSyncInput = {
  ldapUid?: string;
  email: string;
  name: string;
  imageUrl?: string;
  role?: AppRole;
  code?: string;
  department?: string;
  accountStatus?: string;
};

export type CourseImportResponse = Omit<
  CourseImportResult,
  "coursesToUpsert"
> & {
  applied: boolean;
  payload: SchedulePayload;
};

export class ScheduleError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
