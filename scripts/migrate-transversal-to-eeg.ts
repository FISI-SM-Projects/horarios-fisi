import { ensureScheduleSchema, getSql } from "../src/lib/data/schedule-db";

type TransversalCourseRow = {
  id: string;
  code: string | null;
  name: string;
  school: string;
  active: boolean;
  cycle: number | null;
  credits: number | null;
  course_type: string | null;
  curriculum: string | null;
  is_thesis: boolean;
};

export async function migrateTransversalToEeg(connectionString?: string) {
  await ensureScheduleSchema();
  const sql = getSql(connectionString);

  const candidates = (await sql.query(
    `
      select id, code, name, school, active, cycle, credits, course_type, curriculum, is_thesis
      from courses
      where lower(school) = 'transversal' or id like 'transversal-%'
    `,
  )) as TransversalCourseRow[];

  let migratedIdsCount = 0;
  let updatedSchoolOnlyCount = 0;

  await sql.transaction((tx) => {
    const queries = [];

    for (const course of candidates) {
      if (course.id.startsWith("transversal-")) {
        const newId = `eeg-${course.id.slice("transversal-".length)}`;
        migratedIdsCount += 1;
        queries.push(
          tx`
            insert into courses (id, code, name, school, active, cycle, credits, course_type, curriculum, is_thesis)
            values (${newId}, ${course.code}, ${course.name}, ${"EEG"}, ${course.active}, ${course.cycle}, ${course.credits}, ${course.course_type}, ${course.curriculum}, ${course.is_thesis})
            on conflict (id) do update set
              school = 'EEG',
              code = coalesce(courses.code, excluded.code),
              cycle = coalesce(courses.cycle, excluded.cycle),
              credits = coalesce(courses.credits, excluded.credits),
              course_type = coalesce(courses.course_type, excluded.course_type),
              curriculum = coalesce(courses.curriculum, excluded.curriculum)
          `,
          tx`
            insert into teacher_courses (teacher_id, course_id, position)
            select teacher_id, ${newId}, position
            from teacher_courses
            where course_id = ${course.id}
            on conflict (teacher_id, course_id) do nothing
          `,
          tx`delete from teacher_courses where course_id = ${course.id}`,
          tx`
            insert into teacher_sandbox_courses (sandbox_id, course_id, position)
            select sandbox_id, ${newId}, position
            from teacher_sandbox_courses
            where course_id = ${course.id}
            on conflict (sandbox_id, course_id) do nothing
          `,
          tx`delete from teacher_sandbox_courses where course_id = ${course.id}`,
          tx`delete from courses where id = ${course.id}`,
        );
      } else {
        updatedSchoolOnlyCount += 1;
        queries.push(
          tx`update courses set school = 'EEG' where id = ${course.id}`,
        );
      }
    }

    return queries;
  });

  return {
    totalCandidates: candidates.length,
    migratedIdsCount,
    updatedSchoolOnlyCount,
  };
}

if (import.meta.main) {
  const result = await migrateTransversalToEeg();
  console.log(JSON.stringify(result, null, 2));
}
