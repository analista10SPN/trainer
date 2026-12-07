/**
 * What to train today.
 *
 * The concept the app has been missing. `daysPerWeek` has sat on the program
 * object since the start, read in three places, none of which schedule anything
 * — so the Train tab renders a flat list of every day in every program and you
 * choose. For somebody who knows their split that is correct, and for anybody
 * else it is nine undifferentiated choices on the first screen.
 *
 * Everything here is a pure function of (days, sessions, now). It computes a
 * suggestion; it does not make a decision. The Train tab still lists every day
 * and any of them can still be started — the point is to answer the question for
 * somebody who does not yet have an answer, not to take the choice away from
 * somebody who does.
 *
 * **It must never block and never fail.** An unanswered prompt must not mean "no
 * program" in a gym with no signal, so every path here returns a usable shape.
 */

import { dayKey } from './calendar.js';

/**
 * The Monday of the week a moment falls in, as a local calendar date.
 *
 * Local, not UTC, for the same reason `todayISO` is: a Sunday-night answer in
 * UTC-4 belongs to the week the person is living in, not the one the server is.
 */
export function weekStart(now = new Date()) {
  const d = new Date(now);
  // getDay(): 0 is Sunday. Shift so Monday is 0 and Sunday is 6.
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Sessions that happened in the week containing `now`.
 *
 * `dayKey`, not `startedAt.slice(0, 10)`, and the difference is a whole week.
 *
 * `weekStart` above computes a **local** calendar date, deliberately — its
 * comment is explicit that a Sunday-night answer in UTC-4 belongs to the week
 * the person is living in. This function then compared that boundary against
 * the first ten characters of an ISO timestamp, which is the **UTC** day. The
 * two agree for most of the day and diverge every evening west of Greenwich:
 * at 20:00 in UTC-4, `new Date().toISOString()` has already rolled over.
 *
 * Six days a week that only mislabels which day a workout was. On a Sunday it
 * pushes the session into next week, so the Train screen said "0 of 4 done this
 * week" to somebody who had just finished one, and went on suggesting the day
 * they had already trained.
 *
 * `dayKey` was already in `calendar.js`, already correct, and already carrying
 * a comment about this exact hazard — it is imported rather than re-derived
 * because the bug *was* two answers to one question.
 */
export function sessionsThisWeek(sessions = [], now = new Date()) {
  const start = weekStart(now);
  const end = weekStart(new Date(new Date(now).getTime() + 7 * 86400000));

  return (Array.isArray(sessions) ? sessions : []).filter((s) => {
    const date = dayKey(s?.startedAt);
    return date >= start && date < end;
  });
}

/** Which days have been trained in the week containing `now`. */
export function trainedThisWeek(sessions = [], now = new Date()) {
  return new Set(sessionsThisWeek(sessions, now).map((s) => s?.dayId).filter(Boolean));
}

/** The split in the order the program gave it. */
const inOrder = (days = []) =>
  [...(Array.isArray(days) ? days : [])].sort((a, b) => (a?.position ?? 0) - (b?.position ?? 0));

/**
 * The day to suggest next, and why.
 *
 * The first day of the split **not yet trained this week** — not the one after
 * whatever was trained last. Training out of order is normal and allowed (skip
 * the row machine because somebody is on it, come back to it), so "what is left"
 * is the honest question and "what comes after the last one" is not.
 *
 * `plannedDays` caps it. "I can only train twice this week" means two days and
 * then nothing, rather than two days and a silent third suggestion on Thursday.
 */
export function nextUp({ days = [], sessions = [], now = new Date(), plannedDays = null } = {}) {
  const split = inOrder(days);
  if (!split.length) return { dayId: null, day: null, reason: 'no-program' };

  const done = trainedThisWeek(sessions, now);
  const cap = Number.isFinite(plannedDays) && plannedDays > 0
    ? Math.min(plannedDays, split.length)
    : split.length;

  if (done.size >= cap) return { dayId: null, day: null, reason: 'week-complete' };

  const next = split.slice(0, cap).find((d) => !done.has(d.id));
  if (!next) return { dayId: null, day: null, reason: 'week-complete' };

  return {
    dayId: next.id,
    day: next,
    reason: done.size === 0 ? 'first-of-week' : 'next-in-split',
  };
}

/**
 * The week as a list: what is done, what is next, what is left.
 *
 * `later` rather than `skipped` for days beyond a shortened week. They are still
 * real days of the split and nobody intended to do them — calling that skipped
 * would be the app telling somebody off for keeping to their own plan.
 */
export function weekPlan({ days = [], sessions = [], now = new Date(), plannedDays = null } = {}) {
  const split = inOrder(days);
  const done = trainedThisWeek(sessions, now);
  const next = nextUp({ days, sessions, now, plannedDays });

  const cap = Number.isFinite(plannedDays) && plannedDays > 0
    ? Math.min(plannedDays, split.length)
    : split.length;

  return {
    weekStart: weekStart(now),
    planned: cap,
    done: split.slice(0, cap).filter((d) => done.has(d.id)).length,
    complete: next.dayId === null && split.length > 0,
    nextDayId: next.dayId,
    reason: next.reason,
    days: split.map((d, i) => ({
      dayId: d.id,
      name: d.name,
      state: done.has(d.id) ? 'done'
        : d.id === next.dayId ? 'next'
          : i >= cap ? 'later'
            : 'todo',
    })),
  };
}

const pad = (n) => String(n).padStart(2, '0');
const localKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * The seven days of this week, Monday first, each saying whether it was
 * trained and whether it is today.
 *
 * The Train header has always said "2 of 5 done this week" in words. A row of
 * seven days says the same thing and also *which* days, which is the part a
 * sentence cannot carry: whether yesterday was the rest day or the missed one.
 *
 * Built on `weekStart` and `dayKey` so its Monday and its idea of "which day a
 * workout happened on" are the ones every other weekly figure already uses. A
 * strip that disagreed with the count printed under it would be worse than no
 * strip.
 */
export function weekStrip(sessions = [], now = new Date()) {
  const [y, m, d] = weekStart(now).split('-').map(Number);
  const trained = new Set(sessionsThisWeek(sessions, now).map((s) => dayKey(s?.startedAt)));
  const today = localKey(new Date(now));

  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(y, m - 1, d + i);
    const date = localKey(day);
    return {
      date,
      dayOfMonth: day.getDate(),
      weekday: i,
      trained: trained.has(date),
      today: date === today,
      future: date > today,
    };
  });
}
