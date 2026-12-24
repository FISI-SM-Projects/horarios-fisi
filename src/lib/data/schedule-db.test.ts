// Database characterization tests for src/lib/data/schedule-db.ts
//
// IMPORT ORDER NOTE: setupTestDb() sets process.env.DATABASE_URL from
// TEST_DATABASE_URL before any schedule-db function runs. Because getSql()
// reads process.env.DATABASE_URL on every call (no module-level caching),
// setting the env var in a beforeAll that runs before any actual query is
// sufficient. The static import of schedule-db below is safe because the
// module does not call getSql() at load time.

import { afterAll, beforeAll, beforeEach, expect, it } from "bun:test";
import {
  addCourse,
  approveSchedule,
  deleteInstitutionalUser,
  ensureScheduleSchema,
  getSchedulePayload,
  getSql,
  type SqlClient,
  setAcademicTerm,
  setAvailability,
  setContract,
  setCourseActive,
  setSchoolCoursesActive,
  submitSchedule,
  syncInstitutionalUser,
  verifyScheduleSchema,
} from "@/lib/data/schedule-db";
import {
  describeDb,
  makeIdentity,
  resetDb,
  setupTestDb,
} from "@/lib/data/test-helpers";
import { seedSlots } from "@/lib/domain/schedule-data";
import type { AppRole } from "@/lib/domain/types";

// ---------------------------------------------------------------------------
// Shared test SQL client — initialized in beforeAll after setupTestDb() sets
// DATABASE_URL so pg.Pool connects to the test database.
// ---------------------------------------------------------------------------

let sql: SqlClient;

// ---------------------------------------------------------------------------
// Helper: insert a minimal teacher_profiles row directly (no institutional
// identity required). Returns the inserted teacher id.
// ---------------------------------------------------------------------------
async function insertTeacher(
  id: string,
  overrides: {
    contract?: "full" | "partial20";
    status?: "borrador" | "enviado" | "aprobado" | "observado";
    department?: string;
    email?: string;
  } = {},
) {
  const contract = overrides.contract ?? "partial20";
  const status = overrides.status ?? "borrador";
  const department = overrides.department ?? "SW";
  const email = overrides.email ?? `${id}@unmsm.edu.pe`;
  await sql.query(
    `insert into teacher_profiles (id, name, email, contract, status, review_note, department)
     values ($1, $2, $3, $4, $5, '', $6)
     on conflict (id) do nothing`,
    [id, id, email, contract, status, department],
  );
  return id;
}

// ---------------------------------------------------------------------------
// Helper: insert a minimal course row directly (bypasses ensureSeeded course
// catalog seeding). Returns the inserted course id.
// ---------------------------------------------------------------------------
async function insertCourse(
  id: string,
  name: string,
  school = "Ing. de Sistemas",
  isThesis = false,
) {
  await sql.query(
    `insert into courses (id, name, school, active, is_thesis)
     values ($1, $2, $3, true, $4)
     on conflict (id) do nothing`,
    [id, name, school, isThesis],
  );
  return id;
}

// ---------------------------------------------------------------------------
// Helper: insert a minimal app_users row. Needed when functions call
// ensureUser() internally (e.g. setContract, setAvailability, submitSchedule).
// ---------------------------------------------------------------------------
async function insertUser(
  ldapUid: string,
  email: string,
  role: AppRole = "docente",
) {
  await sql.query(
    `insert into app_users (ldap_uid, email, name, image_url, role, department, code, last_seen_at)
     values ($1, $2, $3, '', $4, 'SW', '', now())
     on conflict (ldap_uid) do nothing`,
    [ldapUid, email, ldapUid, role],
  );
}

// ---------------------------------------------------------------------------
// Helper: build a complete set of availability slots that satisfies partial20
// rules (5 days × 4 consecutive hours = 20 hours, 5 block-days).
// ---------------------------------------------------------------------------
function partial20Slots() {
  return seedSlots({
    lunes: [8, 9, 10, 11],
    martes: [8, 9, 10, 11],
    miercoles: [8, 9, 10, 11],
    jueves: [14, 15, 16, 17],
    viernes: [14, 15, 16, 17],
  });
}

// ---------------------------------------------------------------------------
// Helper: build availability for a full-time teacher (5 days × 8 hours in two
// 4-hour blocks = 40 hours, satisfies full contract rules). Unused in the
// current characterization suite but kept for future full-contract tests.
// ---------------------------------------------------------------------------
function _fullTimeSlots() {
  return seedSlots({
    lunes: [8, 9, 10, 11, 14, 15, 16, 17],
    martes: [8, 9, 10, 11, 14, 15, 16, 17],
    miercoles: [8, 9, 10, 11, 14, 15, 16, 17],
    jueves: [8, 9, 10, 11, 14, 15, 16, 17],
    viernes: [8, 9, 10, 11, 14, 15, 16, 17],
  });
}

// ===========================================================================
// Suite
// ===========================================================================

describeDb("schedule-db (DB-backed characterization)", () => {
  beforeAll(async () => {
    setupTestDb();
    const dbUrl = process.env.DATABASE_URL;
    if (!dbUrl) throw new Error("DATABASE_URL not set after setupTestDb");
    sql = getSql(dbUrl);
    // Idempotency check: run ensureScheduleSchema twice — must not throw on
    // second call (CHARACTERIZATION: create-if-not-exists is idempotent).
    await ensureScheduleSchema();
    await ensureScheduleSchema();
  });

  afterAll(async () => {
    // Leave the schema in place; just ensure no test data bleeds out.
    await resetDb(sql);
  });

  beforeEach(async () => {
    await resetDb(sql);
    // Re-seed app_settings that ensureScheduleSchema seeds (truncate wipes them).
    await sql.query(
      `insert into app_settings (key, value) values ('academic_term', '2026.2'), ('period_closed', 'false')
       on conflict (key) do nothing`,
    );
  });

  // -------------------------------------------------------------------------
  // Step 2: verifyScheduleSchema + syncInstitutionalUser + deleteInstitutionalUser
  // -------------------------------------------------------------------------

  it("verifyScheduleSchema returns all flags true after ensureScheduleSchema", async () => {
    const result = await verifyScheduleSchema();
    const flags = Object.entries(result);
    for (const [flag, value] of flags) {
      expect({ flag, value }).toMatchObject({ flag, value: true });
    }
  });

  it("teacher_profiles rejects removed partial10 contract via CHECK constraint", async () => {
    await expect(
      sql.query(
        `insert into teacher_profiles (id, name, email, contract, status, review_note, department)
         values ('t-invalid-contract', 'Invalid', 'invalid@unmsm.edu.pe', 'partial10', 'borrador', '', 'SW')`,
      ),
    ).rejects.toThrow();
  });

  it("syncInstitutionalUser creates an app_users row", async () => {
    await syncInstitutionalUser({
      ldapUid: "test-ldap-abc",
      email: "docente1@unmsm.edu.pe",
      name: "Docente Uno",
    });
    const rows = (await sql.query(
      "select ldap_uid, email from app_users where ldap_uid = $1",
      ["test-ldap-abc"],
    )) as { ldap_uid: string; email: string }[];
    expect(rows.length).toBe(1);
    expect(rows[0].email).toBe("docente1@unmsm.edu.pe");
  });

  it("syncInstitutionalUser called twice does not duplicate the row", async () => {
    await syncInstitutionalUser({
      ldapUid: "test-ldap-abc",
      email: "docente1@unmsm.edu.pe",
      name: "Docente Uno",
    });
    await syncInstitutionalUser({
      ldapUid: "test-ldap-abc",
      email: "docente1@unmsm.edu.pe",
      name: "Docente Uno Updated",
    });
    const rows = (await sql.query(
      "select count(*)::int as count from app_users where ldap_uid = $1",
      ["test-ldap-abc"],
    )) as { count: number }[];
    expect(Number(rows[0].count)).toBe(1);
  });

  it("deleteInstitutionalUser called twice does not throw", async () => {
    await syncInstitutionalUser({
      ldapUid: "test-ldap-abc",
      email: "docente1@unmsm.edu.pe",
      name: "Docente Uno",
    });
    await deleteInstitutionalUser("test-ldap-abc");
    await deleteInstitutionalUser("test-ldap-abc"); // should be silent no-op
    const rows = (await sql.query(
      "select count(*)::int as count from app_users where ldap_uid = $1",
      ["test-ldap-abc"],
    )) as { count: number }[];
    expect(Number(rows[0].count)).toBe(0);
  });

  // -------------------------------------------------------------------------
  // Step 3: Teacher lifecycle
  // -------------------------------------------------------------------------

  it("setContract resets status to borrador", async () => {
    const teacherId = "t-contract-test";
    await insertUser("u-contract-test", `${teacherId}@unmsm.edu.pe`, "docente");
    await insertTeacher(teacherId, {
      email: `${teacherId}@unmsm.edu.pe`,
      status: "enviado",
    });
    // Link teacher to user via email so getWritableTeacherWorkspace finds the
    // official profile.
    await sql.query("update teacher_profiles set ldap_uid = $1 where id = $2", [
      "u-contract-test",
      teacherId,
    ]);
    const identity = makeIdentity({
      ldapUid: "u-contract-test",
      email: `${teacherId}@unmsm.edu.pe`,
    });
    await setContract(identity, "partial20");
    const rows = (await sql.query(
      "select status from teacher_profiles where id = $1",
      [teacherId],
    )) as { status: string }[];
    expect(rows[0].status).toBe("borrador");
  });

  it("setAvailability resets status to borrador", async () => {
    const teacherId = "t-avail-test";
    await insertUser("u-avail-test", `${teacherId}@unmsm.edu.pe`, "docente");
    await insertTeacher(teacherId, {
      email: `${teacherId}@unmsm.edu.pe`,
      status: "enviado",
    });
    await sql.query("update teacher_profiles set ldap_uid = $1 where id = $2", [
      "u-avail-test",
      teacherId,
    ]);
    const identity = makeIdentity({
      ldapUid: "u-avail-test",
      email: `${teacherId}@unmsm.edu.pe`,
    });
    await setAvailability(identity, partial20Slots());
    const rows = (await sql.query(
      "select status from teacher_profiles where id = $1",
      [teacherId],
    )) as { status: string }[];
    expect(rows[0].status).toBe("borrador");
  });

  it("setAvailability rejects slots in 12-14, shifted blocks, and incomplete blocks", async () => {
    const teacherId = "t-avail-strict";
    await insertUser("u-avail-strict", `${teacherId}@unmsm.edu.pe`, "docente");
    await insertTeacher(teacherId, {
      email: `${teacherId}@unmsm.edu.pe`,
      status: "borrador",
    });
    await sql.query("update teacher_profiles set ldap_uid = $1 where id = $2", [
      "u-avail-strict",
      teacherId,
    ]);
    const identity = makeIdentity({
      ldapUid: "u-avail-strict",
      email: `${teacherId}@unmsm.edu.pe`,
    });

    await expect(
      setAvailability(identity, seedSlots({ lunes: [12, 13] })),
    ).rejects.toThrow("Solo se permiten bloques completos de 4 horas");

    await expect(
      setAvailability(identity, seedSlots({ lunes: [9, 10, 11, 12] })),
    ).rejects.toThrow("Solo se permiten bloques completos de 4 horas");

    await expect(
      setAvailability(identity, seedSlots({ lunes: [14, 15, 16] })),
    ).rejects.toThrow("Solo se permiten bloques completos de 4 horas");
  });

  it("submitSchedule throws when rules are not met", async () => {
    const teacherId = "t-submit-fail";
    await insertUser("u-submit-fail", `${teacherId}@unmsm.edu.pe`, "docente");
    await insertTeacher(teacherId, { email: `${teacherId}@unmsm.edu.pe` });
    await sql.query("update teacher_profiles set ldap_uid = $1 where id = $2", [
      "u-submit-fail",
      teacherId,
    ]);
    const identity = makeIdentity({
      ldapUid: "u-submit-fail",
      email: `${teacherId}@unmsm.edu.pe`,
    });
    await expect(submitSchedule(identity)).rejects.toThrow(
      "Aún faltan reglas por completar.",
    );
  });

  it("happy path: contract + availability + course -> submitSchedule sets enviado and creates teacher.submitted_schedule event", async () => {
    // CONTRACT(002): this assertion pins the event-row presence after submit,
    // which holds both pre- and post-002 (the event is written in submitSchedule
    // for the non-sandbox path regardless of atomicity changes in 002).
    const teacherId = "t-happy-path";
    const userEmail = `${teacherId}@unmsm.edu.pe`;
    await insertUser("u-happy-path", userEmail, "docente");
    await insertCourse("c-happy-alg", "Algoritmos", "Ing. de Sistemas");
    await insertTeacher(teacherId, {
      email: userEmail,
      contract: "partial20",
      status: "borrador",
    });
    await sql.query("update teacher_profiles set ldap_uid = $1 where id = $2", [
      "u-happy-path",
      teacherId,
    ]);
    const identity = makeIdentity({
      ldapUid: "u-happy-path",
      email: userEmail,
    });
    await setAvailability(identity, partial20Slots());
    await addCourse(identity, "c-happy-alg");
    await submitSchedule(identity);
    const statusRows = (await sql.query(
      "select status from teacher_profiles where id = $1",
      [teacherId],
    )) as { status: string }[];
    expect(statusRows[0].status).toBe("enviado");
    const eventRows = (await sql.query(
      "select event_type from schedule_events where teacher_id = $1 and event_type = $2",
      [teacherId, "teacher.submitted_schedule"],
    )) as { event_type: string }[];
    expect(eventRows.length).toBeGreaterThanOrEqual(1);
  });

  it("approveSchedule on enviado sets aprobado and creates director.approved_schedule event", async () => {
    // CONTRACT(002): event row presence after approve holds pre- and post-002.
    const teacherId = "t-approve";
    const userEmail = `${teacherId}@unmsm.edu.pe`;
    const directorId = "u-director-approve";
    await insertUser("u-approve-docente", userEmail, "docente");
    await insertUser(directorId, "director-approve@unmsm.edu.pe", "admin");
    await insertCourse("c-approve-alg", "Algoritmos", "Ing. de Sistemas");
    await insertTeacher(teacherId, {
      email: userEmail,
      contract: "partial20",
      status: "borrador",
    });
    await sql.query(
      "update teacher_profiles set ldap_uid = $1, department = $3 where id = $2",
      ["u-approve-docente", teacherId, "SW"],
    );
    const teacherIdentity = makeIdentity({
      ldapUid: "u-approve-docente",
      email: userEmail,
    });
    await setAvailability(teacherIdentity, partial20Slots());
    await addCourse(teacherIdentity, "c-approve-alg");
    await submitSchedule(teacherIdentity);
    const directorIdentity = makeIdentity({
      ldapUid: directorId,
      email: "director-approve@unmsm.edu.pe",
      role: "admin",
    });
    await approveSchedule(directorIdentity, teacherId);
    const statusRows = (await sql.query(
      "select status from teacher_profiles where id = $1",
      [teacherId],
    )) as { status: string }[];
    expect(statusRows[0].status).toBe("aprobado");
    const eventRows = (await sql.query(
      "select event_type from schedule_events where teacher_id = $1 and event_type = $2",
      [teacherId, "director.approved_schedule"],
    )) as { event_type: string }[];
    expect(eventRows.length).toBe(1);
  });

  it("approveSchedule on borrador throws 'Solo puedes aprobar horarios enviados.'", async () => {
    const teacherId = "t-approve-borrador";
    const userEmail = `${teacherId}@unmsm.edu.pe`;
    const directorId = "u-director-borrador";
    await insertUser("u-borrador-docente", userEmail, "docente");
    await insertUser(directorId, "director-borrador@unmsm.edu.pe", "admin");
    await insertTeacher(teacherId, {
      email: userEmail,
      contract: "partial20",
      status: "borrador",
      department: "SW",
    });
    await sql.query("update teacher_profiles set ldap_uid = $1 where id = $2", [
      "u-borrador-docente",
      teacherId,
    ]);
    const directorIdentity = makeIdentity({
      ldapUid: directorId,
      email: "director-borrador@unmsm.edu.pe",
      role: "admin",
    });
    await expect(approveSchedule(directorIdentity, teacherId)).rejects.toThrow(
      "Solo puedes aprobar horarios enviados.",
    );
  });

  it("approveSchedule repeated on aprobado does not create a duplicate event", async () => {
    const teacherId = "t-approve-repeat";
    const userEmail = `${teacherId}@unmsm.edu.pe`;
    const directorId = "u-director-repeat";
    await insertUser("u-repeat-docente", userEmail, "docente");
    await insertUser(directorId, "director-repeat@unmsm.edu.pe", "admin");
    await insertCourse("c-repeat-alg", "Algoritmos", "Ing. de Sistemas");
    await insertTeacher(teacherId, {
      email: userEmail,
      contract: "partial20",
      status: "borrador",
      department: "SW",
    });
    await sql.query(
      "update teacher_profiles set ldap_uid = $1, department = $3 where id = $2",
      ["u-repeat-docente", teacherId, "SW"],
    );
    const teacherIdentity = makeIdentity({
      ldapUid: "u-repeat-docente",
      email: userEmail,
    });
    await setAvailability(teacherIdentity, partial20Slots());
    await addCourse(teacherIdentity, "c-repeat-alg");
    await submitSchedule(teacherIdentity);
    const directorIdentity = makeIdentity({
      ldapUid: directorId,
      email: "director-repeat@unmsm.edu.pe",
      role: "admin",
    });
    await approveSchedule(directorIdentity, teacherId);
    await approveSchedule(directorIdentity, teacherId); // second call — should return without new event
    const eventRows = (await sql.query(
      "select event_type from schedule_events where teacher_id = $1 and event_type = $2",
      [teacherId, "director.approved_schedule"],
    )) as { event_type: string }[];
    // CHARACTERIZATION: approveSchedule returns early (no new event) when status
    // is already 'aprobado'. The event count must stay at 1.
    expect(eventRows.length).toBe(1);
  });

  it("addCourse allows assigning multiple courses beyond previous contract limit", async () => {
    const teacherId = "t-limit";
    const userEmail = `${teacherId}@unmsm.edu.pe`;
    await insertUser("u-limit", userEmail, "docente");
    await insertCourse("c-limit-a", "Curso A", "Ing. de Sistemas");
    await insertCourse("c-limit-b", "Curso B", "Ing. de Sistemas");
    await insertTeacher(teacherId, {
      email: userEmail,
      contract: "partial20",
      status: "borrador",
    });
    await sql.query("update teacher_profiles set ldap_uid = $1 where id = $2", [
      "u-limit",
      teacherId,
    ]);
    const identity = makeIdentity({ ldapUid: "u-limit", email: userEmail });
    await addCourse(identity, "c-limit-a");
    await addCourse(identity, "c-limit-b");
    const rows = (await sql.query(
      "select count(*)::int as count from teacher_courses where teacher_id = $1",
      [teacherId],
    )) as { count: number }[];
    expect(Number(rows[0].count)).toBe(2);
  });

  it("addCourse duplicate same-course assignment does not increment count", async () => {
    const teacherId = "t-dup-course";
    const userEmail = `${teacherId}@unmsm.edu.pe`;
    await insertUser("u-dup-course", userEmail, "docente");
    await insertCourse("c-dup", "Algoritmos", "Ing. de Sistemas");
    await insertTeacher(teacherId, {
      email: userEmail,
      contract: "full",
      status: "borrador",
    });
    await sql.query("update teacher_profiles set ldap_uid = $1 where id = $2", [
      "u-dup-course",
      teacherId,
    ]);
    const identity = makeIdentity({
      ldapUid: "u-dup-course",
      email: userEmail,
    });
    await addCourse(identity, "c-dup");
    await addCourse(identity, "c-dup"); // duplicate — should be silently ignored
    const rows = (await sql.query(
      "select count(*)::int as count from teacher_courses where teacher_id = $1 and course_id = $2",
      [teacherId, "c-dup"],
    )) as { count: number }[];
    expect(Number(rows[0].count)).toBe(1);
  });

  it("setPeriodClosed blocks setAvailability and submitSchedule; reopening restores writes", async () => {
    // NOTE: setPeriodClosed(true) requires all existing teachers to be approved
    // and at least one teacher to exist. We use a direct SQL upsert to force
    // period_closed = 'true' without going through the business logic guard.
    const teacherId = "t-period-gate";
    const userEmail = `${teacherId}@unmsm.edu.pe`;
    await insertUser("u-period-gate", userEmail, "docente");
    await insertTeacher(teacherId, {
      email: userEmail,
      contract: "partial20",
      status: "borrador",
    });
    await sql.query("update teacher_profiles set ldap_uid = $1 where id = $2", [
      "u-period-gate",
      teacherId,
    ]);
    // Force period closed directly (bypass the business-rule check in
    // setPeriodClosed that requires all teachers to be approved first).
    await sql.query(
      "update app_settings set value = 'true' where key = 'period_closed'",
    );
    const identity = makeIdentity({
      ldapUid: "u-period-gate",
      email: userEmail,
    });
    await expect(setAvailability(identity, partial20Slots())).rejects.toThrow(
      "El periodo académico está cerrado.",
    );
    await expect(submitSchedule(identity)).rejects.toThrow(
      "El periodo académico está cerrado.",
    );
    // Reopen period
    await sql.query(
      "update app_settings set value = 'false' where key = 'period_closed'",
    );
    // setAvailability should now succeed without throwing
    await expect(
      setAvailability(identity, partial20Slots()),
    ).resolves.toBeDefined();
  });

  // -------------------------------------------------------------------------
  // Step 4: Payload shape by role
  // -------------------------------------------------------------------------

  it("getSchedulePayload for docente identity: users list is empty, own profile present", async () => {
    const teacherId = "t-payload-docente";
    const userEmail = `${teacherId}@unmsm.edu.pe`;
    await insertUser("u-payload-docente", userEmail, "docente");
    await insertTeacher(teacherId, { email: userEmail, contract: "partial20" });
    await sql.query("update teacher_profiles set ldap_uid = $1 where id = $2", [
      "u-payload-docente",
      teacherId,
    ]);
    const identity = makeIdentity({
      ldapUid: "u-payload-docente",
      email: userEmail,
      role: "docente",
    });
    const payload = await getSchedulePayload(identity);
    // docente: users array should be empty (only admin sees users)
    expect(Array.isArray(payload.users)).toBe(true);
    expect(payload.users.length).toBe(0);
    // docente: own profile present
    expect(payload.profile).toBeDefined();
    expect("id" in payload.profile).toBe(true);
    expect("courses" in payload.profile).toBe(true);
    expect("availability" in payload.profile).toBe(true);
    expect(payload.canUseAdmin).toBe(false);
  });

  it("getSchedulePayload for admin identity: users and events fields present", async () => {
    const adminId = "u-payload-admin";
    await insertUser(adminId, "admin-payload@unmsm.edu.pe", "admin");
    const identity = makeIdentity({
      ldapUid: adminId,
      email: "admin-payload@unmsm.edu.pe",
      role: "admin",
    });
    const payload = await getSchedulePayload(identity);
    // admin: users array present (may be empty if no teachers, but the key exists)
    expect(Array.isArray(payload.users)).toBe(true);
    // admin: events array present
    expect(Array.isArray(payload.events)).toBe(true);
    expect(payload.canUseAdmin).toBe(true);
    expect(payload.canUseDirection).toBe(true);
  });

  it("allows direccion to update settings and bulk-suspend/reactivate courses by school with single audit event while preserving teacher selections", async () => {
    const dirId = "u-dir-settings";
    const teacherUid = "u-docente-keep";
    await insertUser(dirId, "dir-settings@unmsm.edu.pe", "direccion");
    await insertUser(teacherUid, "docente-keep@unmsm.edu.pe", "docente");
    const teacherProfileId = await insertTeacher("t-docente-keep", {
      email: "docente-keep@unmsm.edu.pe",
    });

    const dirIdentity = makeIdentity({
      ldapUid: dirId,
      email: "dir-settings@unmsm.edu.pe",
      role: "direccion",
    });
    const docenteIdentity = makeIdentity({
      ldapUid: teacherUid,
      email: "docente-keep@unmsm.edu.pe",
      role: "docente",
    });

    await sql.query(
      `
        insert into courses (id, code, name, school, active, is_thesis)
        values
          ('eeg-ino101', 'INO101', 'REDACCION I', 'EEG', true, false),
          ('eeg-ino104', 'INO104', 'CALCULO I', 'EEG', true, false),
          ('epis-alg101', 'ALG101', 'ALGORITMOS', 'EPIS', true, false)
        on conflict (id) do update set school = excluded.school, active = true
      `,
    );

    // Docente selects an EEG course before suspension
    await addCourse(docenteIdentity, "eeg-ino101");

    // Direccion updates academic term
    const termPayload = await setAcademicTerm(dirIdentity, "2027-1");
    expect(termPayload.settings.academicTerm).toBe("2027-1");

    // Docente cannot suspend school courses
    await expect(
      setSchoolCoursesActive(docenteIdentity, "EEG", false),
    ).rejects.toThrow("No tienes acceso Dirección.");

    // Direccion suspends all EEG courses
    const suspendedPayload = await setSchoolCoursesActive(
      dirIdentity,
      "EEG",
      false,
    );
    const eegAfterSuspend = suspendedPayload.catalog.filter(
      (c) => c.school === "EEG",
    );
    expect(eegAfterSuspend.length).toBeGreaterThanOrEqual(2);
    expect(eegAfterSuspend.every((c) => c.active === false)).toBe(true);
    const episAfterSuspend = suspendedPayload.catalog.find(
      (c) => c.id === "epis-alg101",
    );
    expect(episAfterSuspend?.active).toBe(true);

    // Teacher still retains previously selected EEG course
    const teacherAfterSuspend = suspendedPayload.teachers.find(
      (t) => t.id === teacherProfileId,
    );
    expect(
      teacherAfterSuspend?.courses.some((c) => c.id === "eeg-ino101"),
    ).toBe(true);

    // Only one consolidated audit event was recorded for the bulk suspension
    const bulkEvents = (await sql.query(
      `
        select event_type, metadata
        from schedule_events
        where event_type = 'catalog.school_courses_status_changed'
      `,
    )) as { event_type: string; metadata: Record<string, unknown> }[];
    expect(bulkEvents.length).toBe(1);
    expect(bulkEvents[0]?.metadata.school).toBe("EEG");
    expect(bulkEvents[0]?.metadata.active).toBe(false);

    // No individual catalog.course_status_changed events were emitted
    const individualEvents = (await sql.query(
      `
        select id from schedule_events
        where event_type = 'catalog.course_status_changed'
      `,
    )) as { id: string }[];
    expect(individualEvents.length).toBe(0);

    // Direccion can reactivate individual course and school
    await setCourseActive(dirIdentity, "eeg-ino101", true);
    const reactivatedPayload = await setSchoolCoursesActive(
      dirIdentity,
      "EEG",
      true,
    );
    expect(
      reactivatedPayload.catalog
        .filter((c) => c.school === "EEG")
        .every((c) => c.active === true),
    ).toBe(true);
  });
});
