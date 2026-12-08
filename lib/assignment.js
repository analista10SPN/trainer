/**
 * A coach's week, from both ends.
 *
 * The server holds one row per (coach, client): a **proposal**. Nothing on her
 * phone changes until she takes it up, and she can train something else the
 * day after — his words were that a prescribed program "should be
 * overwritable". So there are exactly three jobs here and none of them is
 * enforcement:
 *
 * - `buildPlan` — the coach's end. Lift programs out of his own bootstrap into
 *   something that can travel: the programs, their days, and the definition of
 *   every lift those days use, so a lift he invented exists on her phone too.
 * - `pendingPlans` — which proposals she has not answered yet.
 * - `adoptPlan` — her end. Put the plan into her bootstrap and point her
 *   settings at it, using the same three fields she would set by hand
 *   (`activeProgramId`, `schedule`, and a `weight` on a day's slot).
 *
 * Pure: bootstrap and settings in, new ones out. The view does the saving.
 */

import { upsertDayIn, upsertExerciseIn, upsertProgramIn } from './bootstrap.js';

/** Ids from a coach are namespaced, so his "p1" can never overwrite her "p1". */
export const planId = (coachId, id) => `coach:${coachId}:${id}`;

/**
 * Build what a coach sends.
 *
 * `programIds` in the order he picked them. One id is "train this"; several are
 * a week-by-week rotation in that order; the block starts the week she takes
 * it up, not the week he sent it. Unknown ids are
 * dropped rather than sent as empty programs, and a selection with nothing
 * real in it is `null` — the caller has nothing to send.
 */
export function buildPlan(boot, programIds = [], { note = '' } = {}) {
  const wanted = programIds
    .map((id) => (boot?.programs ?? []).find((p) => p.id === id))
    .filter(Boolean);
  if (!wanted.length) return null;

  const lifts = new Map((boot.exercises ?? []).map((e) => [e.id, e]));

  const programs = wanted.map((program) => {
    const days = (boot.days ?? [])
      .filter((d) => d.programId === program.id)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((d) => ({
        id: d.id,
        name: d.name,
        position: d.position ?? 0,
        // The slot as he wrote it: scheme, sets, and a weight if he set one.
        exercises: (d.exercises ?? []).map(({ dayId, position, equipment, muscleGroup, ...slot }) => slot),
      }));

    const used = new Set(days.flatMap((d) => d.exercises.map((s) => s.exerciseId)));
    const exercises = [...used].map((id) => lifts.get(id)).filter(Boolean);

    return {
      id: program.id,
      name: program.name,
      daysPerWeek: program.daysPerWeek ?? days.length,
      days,
      exercises,
    };
  });

  return {
    programs,
    activeProgramId: programs[0].id,
    schedule: programs.length > 1 ? { schedule: programs.map((p) => p.id) } : null,
    note: String(note ?? '').trim(),
  };
}

/**
 * The proposals she has not answered.
 *
 * "Answered" is per coach and per save: `settings.plansSeen[coachId]` holds the
 * `updatedAt` she last took or declined, so a coach who sends a new week is
 * asked about again and one who has not is never asked twice.
 */
export function pendingPlans(coaches = [], settings = {}) {
  const seen = settings?.plansSeen ?? {};
  return coaches
    .filter((c) => c?.assignment?.plan?.programs?.length)
    .filter((c) => seen[c.coachId] !== c.assignment.updatedAt)
    .map((c) => ({
      coachId: c.coachId,
      coachName: c.name ?? 'Your coach',
      updatedAt: c.assignment.updatedAt,
      plan: c.assignment.plan,
      programNames: c.assignment.plan.programs.map((p) => p.name),
      note: c.assignment.plan.note ?? '',
    }));
}

/** Record that a proposal was answered, whichever way. */
export function markPlanSeen(settings = {}, coachId, updatedAt) {
  return { ...settings, plansSeen: { ...(settings.plansSeen ?? {}), [coachId]: updatedAt } };
}

/**
 * Take a coach's plan up.
 *
 * Everything he sent is added under namespaced ids; nothing of hers is removed
 * or renamed, so switching back is one tap in Edit and her old program is still
 * there with its history. Sending the same plan twice replaces his copy rather
 * than duplicating it, because the ids are stable.
 *
 * A lift she already has keeps **her** definition: the id is shared with the
 * built-in library, and her equipment notes and edits are hers. Only lifts she
 * does not have are added.
 */
export function adoptPlan(boot, settings, plan, coachId, { coachName = '', now = new Date() } = {}) {
  if (!plan?.programs?.length) return { boot, settings };

  let next = boot;
  const have = new Set((boot.exercises ?? []).map((e) => e.id));

  for (const program of plan.programs) {
    for (const lift of program.exercises ?? []) {
      if (lift?.id && !have.has(lift.id)) {
        next = upsertExerciseIn(next, lift);
        have.add(lift.id);
      }
    }

    const programId = planId(coachId, program.id);
    next = upsertProgramIn(next, {
      id: programId,
      name: program.name,
      daysPerWeek: program.daysPerWeek ?? (program.days ?? []).length,
      fromCoach: coachId,
      ...(coachName ? { coachName } : {}),
    });

    for (const day of program.days ?? []) {
      next = upsertDayIn(next, {
        id: planId(coachId, day.id),
        programId,
        name: day.name,
        position: day.position ?? 0,
        exercises: (day.exercises ?? []).map(({ id, ...slot }) => slot),
      });
    }
  }

  const active = plan.activeProgramId ?? plan.programs[0].id;
  const rotation = plan.schedule?.schedule?.length > 1
    ? { schedule: plan.schedule.schedule.map((id) => planId(coachId, id)), startedAt: now.toISOString() }
    : null;

  return {
    boot: next,
    settings: {
      ...settings,
      activeProgramId: planId(coachId, active),
      // A single program clears any rotation she had: "train this" has to mean it.
      schedule: rotation,
    },
  };
}
