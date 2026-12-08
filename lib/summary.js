/**
 * The written summary: the one part of the coach that is not deterministic.
 *
 * Everything else in `analysis.js` and `progress.js` is arithmetic and a lookup
 * table, and stays that way — it has to work in a basement with no signal, and
 * its verdicts have to be testable. What arithmetic cannot do is connect the
 * findings to each other: that the three lifts going backwards are all pulls,
 * all at the gym that changed, in the week sleep fell off.
 *
 * So this module builds a prompt *from the already-computed findings* and reads
 * the reply. It never sees the raw log, and it never decides anything: if it is
 * slow, broken, unconfigured or unpaid, the rest of the tab is unchanged.
 */

import { reportInstructions } from './report.js';

/** Compact one lift's verdict into a line the model can reason across. */
function liftLine(f) {
  const rate = `${f.percentPerSession > 0 ? '+' : ''}${f.percentPerSession}%/session`;
  const bits = [`${f.name}: ${f.status}, ${rate}`];
  if (f.flags?.length) bits.push(`flags: ${f.flags.join(', ')}`);
  if (f.machine) bits.push(`machine: ${f.machine}`);
  if (f.muscleGroup) bits.push(f.muscleGroup);

  if (f.tempo) bits.push(`tempo ${f.tempo}`);
  if (f.tempoDrift) bits.push(`negative shortened ${f.tempoDrift.from}s -> ${f.tempoDrift.to}s`);
  if (f.ego) {
    bits.push(`WEIGHT OUTRUNNING STRENGTH: load +${f.ego.weightTrend}%/session, strength ${f.ego.strengthTrend}%/session`);
  }

  // Only when he actually scored it. An unscored lift says nothing here rather
  // than saying "0", which would read as the worst possible session.
  if (f.feel?.scored) {
    bits.push(
      `felt ${f.feel.latest}/5 last time (avg ${f.feel.average} over ${f.feel.scored})${f.feel.falling ? ', and getting worse' : ''}`,
    );
  }
  return `- ${bits.join(' · ')}`;
}

/**
 * One session's check-in as a line.
 *
 * The written note comes last and unedited. It is the only place in the whole
 * app where he says *why* — "ran short of time", "started to feel hungry at the
 * last exercise" — and it explains a session in a way that five numbers
 * averaged over a fortnight never can. Averaging these away was throwing out
 * the most useful thing in the payload.
 */
function checkinLine(c) {
  if (!c || typeof c !== 'object') return null;

  const scores = ['energy', 'sleep', 'hunger', 'stress', 'soreness']
    .filter((k) => Number.isFinite(Number(c[k])))
    .map((k) => `${k} ${c[k]}`)
    .join(', ');

  const note = typeof c.note === 'string' ? c.note.trim() : '';
  if (!scores && !note) return null;

  const when = c.date ? `${c.date}${c.day ? ` (${c.day})` : ''}: ` : '';
  return `- ${when}${scores || 'not scored'}${note ? ` — "${note}"` : ''}`;
}

/**
 * The instruction that makes the answer come back in the reader's language.
 *
 * Looked up, never interpolated: `locale` arrives from the phone, and a value
 * pasted into a prompt is a way to write the prompt. English is the absence of
 * an instruction, so an English account sends exactly what it always did.
 *
 * The keys and the three enumerations stay English because `parseReport` reads
 * them by name - a translated "regressing" would parse as `mixed`.
 */
const LANGUAGE_RULES = {
  es: [
    'Write every sentence you produce in Spanish, as spoken in Latin America, addressing',
    'the reader as "tú". Exercise names stay exactly as they are given above.',
    'The JSON keys stay in English, and so do the values of "status", "severity" and',
    '"category": those are read by a program. Only the prose is in Spanish.',
  ],
};

export function buildSummaryPrompt(findings, { locale } = {}) {
  const language = Object.hasOwn(LANGUAGE_RULES, locale) ? LANGUAGE_RULES[locale] : null;
  const f = findings ?? {};
  const lifts = (f.lifts ?? []).map(liftLine).join('\n') || '- (no lift has enough sessions yet)';

  const context = [];
  if (f.overall) context.push(`Overall: ${f.overall.status}, ${f.overall.rate}% per session.`);
  if (f.recovery?.sleepAvg) context.push(`Sleep averaging ${f.recovery.sleepAvg} h.`);
  if (f.recovery?.stepsAvg) context.push(`Steps averaging ${Math.round(f.recovery.stepsAvg)} a day.`);
  if (f.checkin) {
    const parts = Object.entries(f.checkin).map(([k, v]) => `${k} ${v}/5`);
    if (parts.length) context.push(`Check-ins averaging ${parts.join(', ')}.`);
  }
  if (f.gyms?.length) context.push(`Training across: ${f.gyms.join(', ')}.`);

  const checkins = (Array.isArray(f.checkins) ? f.checkins : []).map(checkinLine).filter(Boolean);

  const profiles = (f.profiles ?? [])
    .map((p) => `- ${p.label}: ${p.percentPerSession > 0 ? '+' : ''}${p.percentPerSession}%/session over ${p.sessions} sessions`)
    .join('\n');

  const groups = (f.groups ?? [])
    .map((g) => `- ${g.muscleGroup}: ${g.percentPerSession > 0 ? '+' : ''}${g.percentPerSession}%/session, ${g.profiles} profiles${g.machines ? ` across ${g.machines} machines` : ''}`)
    .join('\n');

  const history = (f.history ?? [])
    .map((h) => `- ${h.date} ${h.day ?? ''}${h.gym ? ` @ ${h.gym}` : ''}: ${h.sets} sets, ${h.volume} lb`)
    .join('\n');

  // Kept separate from the session check-ins: he can score sets without ever
  // filling in a check-in, and then this explanation still has to appear.
  const flaggedEgo = (f.lifts ?? []).some((x) => x.ego);
  const scoredLifts = (f.lifts ?? []).some((x) => x.feel?.scored);
  const perLift = scoredLifts
    ? [
        'Some lifts carry a per-set feel score, shown on their line above as "felt N/5".',
        'That is 1 awful to 5 strong, tapped on the set itself. A lift that feels worse while',
        'its numbers hold is the earliest warning in this data — say so if you see it.',
      ].join('\n')
    : '';

  /**
   * What he has made of the program suggestions.
   *
   * The most directly useful thing in this whole payload, and the newest. These are
   * his own verdicts on the app's own advice — "declined four of the last five, and
   * rates the split 2 out of 5" is a fact that changes what is worth saying next,
   * and no trend line can produce it.
   */
  const feedback = f.feedback
    ? [
        'What he has made of the program suggestions this app has offered:',
        `- considered ${f.feedback.considered}, accepted ${f.feedback.accepted}, declined ${f.feedback.declined}`,
        f.feedback.splitSatisfaction !== null && f.feedback.splitSatisfaction !== undefined
          ? `- he rates his current split ${f.feedback.splitSatisfaction}/5`
          : '',
        f.feedback.suggestionRating !== null && f.feedback.suggestionRating !== undefined
          ? `- he rates these suggestions ${f.feedback.suggestionRating}/5`
          : '',
        Object.keys(f.feedback.reasons ?? {}).length
          ? `- reasons given for declining: ${Object.entries(f.feedback.reasons).map(([k, n]) => `${k} x${n}`).join(', ')}`
          : '',
        ...(f.feedback.notes ?? []).map((n) => `- in his words: "${n}"`),
        '',
        'Read this as instruction rather than as data. A low rating on the suggestions means',
        'stop suggesting that kind of thing. A low rating on the split with lifts that are',
        'fine is a motivation problem, not a programming one, and says to talk about the',
        'former. Declining with "I can keep this going" is him asking for patience — give it,',
        'and say what you would want to see before changing your mind.',
      ].filter(Boolean).join('\n')
    : '';

  const feel = checkins.length
    ? [
        'How each session felt, scored 1-5 right after the workout:',
        'For energy, sleep and hunger, higher is better. For stress and soreness, higher is WORSE.',
        'The quoted text is what he typed himself. Weight it heavily — it is the only place in',
        'this data where he says why, and it will often explain a number the trend cannot.',
        'If the same complaint appears in several notes, that repetition IS the finding, and it',
        'outranks anything you infer from the averages. Say it plainly and say which sessions.',
        ...checkins,
      ].join('\n')
    : 'He has not scored how any session felt yet.';

  return [
    'You are reading the output of a lifting log\'s trend analysis for one person.',
    'Every number below has ALREADY been computed from their logged sets. Do not recompute,',
    'restate, or list them back — they are on the screen directly underneath your answer.',
    '',
    ...(f.nutrition?.summary
      ? [
          'Bodyweight and intake. Read every trend below against this:',
          f.nutrition.summary,
          ...(f.nutrition.goal ? [`He says he is currently: ${f.nutrition.goal}.`] : []),
          ...(f.nutrition.deficitPerDay !== null && f.nutrition.deficitPerDay !== undefined
            ? [
                `The scale says his real deficit is about ${f.nutrition.deficitPerDay} kcal a day, which puts his actual daily burn near ${f.nutrition.impliedTDEE} kcal. That is measured from weight lost, not estimated, so trust it over any formula.`,
              ]
            : []),
          ...(f.nutrition.verdict ? [f.nutrition.verdict.message] : []),
          ...(f.nutrition.guidance ? [f.nutrition.guidance] : []),
          '',
        ]
      : []),
    'Per-lift verdicts:',
    lifts,
    '',
    context.length ? `Context:\n${context.join('\n')}` : 'No watch or overall data yet.',
    '',
    ...(profiles
      ? [
          'Per-machine trends. A lift on two machines is two series, because the loads do not',
          'compare across stacks — this is where "got stronger" and "changed machine" separate:',
          profiles,
          '',
        ]
      : []),
    ...(groups ? ['Muscle groups, each profile indexed to its own baseline before combining:', groups, ''] : []),
    ...(feedback ? [feedback, ''] : []),
    ...(history ? ['Every session logged, oldest first:', history, ''] : []),
    ...(perLift ? [perLift, ''] : []),
    ...(flaggedEgo
      ? [
          'A lift marked WEIGHT OUTRUNNING STRENGTH is adding load faster than its estimated',
          '1RM is rising — the extra weight is coming out of reps rather than strength. That is',
          'the most actionable thing in this payload; lead with it and say which lift.',
          '',
        ]
      : []),
    feel,
    '',
    'Your job is the one thing none of the individual readouts can do: say what it all means',
    'TOGETHER. Connect it. Look for a pattern across muscle groups, movement patterns, gyms,',
    'machines, recovery, and how the sessions felt — including what he wrote about them.',
    'Name the single most useful thing to do next.',
    '',
    'The lift trends and the session notes are two separate sources, and either one alone can',
    'carry the answer. If the lifts are too new to trend but the notes keep saying the same',
    'thing, the notes ARE the answer — report that rather than concluding there is nothing',
    'to say. Only say there is nothing yet when both sources are genuinely empty.',
    '',
    'Rules:',
    '- Plain language. Address him as "you".',
    '- If the lifts genuinely have nothing in common, say that plainly rather than inventing a link.',
    '- You cannot see his form, his technique, or his video. Never claim to.',
    '- Do not give medical advice.',
    '',
    reportInstructions(),
    ...(language ? ['', ...language] : []),
  ].join('\n');
}

/** Pull the text out of a Messages API response, or null if it is not there. */
export function parseSummaryResponse(body) {
  const blocks = body?.content;
  if (!Array.isArray(blocks)) return null;

  const text = blocks
    .filter((b) => b?.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text.trim())
    .filter(Boolean)
    .join('\n\n');

  return text || null;
}

/**
 * A key that changes exactly when the findings do.
 *
 * Opening the Coach tab four times must not be four requests — the answer can
 * only change when the numbers underneath it change, which is when a workout is
 * logged. Cheap and stable rather than cryptographic; it guards a cache, not a
 * secret.
 */
export function summaryCacheKey(findings, locale) {
  const f = findings ?? {};
  const shape = JSON.stringify({
    o: f.overall?.status ?? null,
    r: f.overall?.rate ?? null,
    l: (f.lifts ?? []).map((x) => [
      x.name, x.status, x.percentPerSession, x.machine ?? null,
      // Scoring a set has to invalidate the cache too, or the card keeps a
      // summary written before he said the lift felt awful.
      x.feel?.latest ?? null, x.feel?.scored ?? null,
    ]),
    s: f.recovery?.sleepAvg ?? null,
    c: f.checkin ?? null,
    // A newly logged check-in has to invalidate the cache, or the card keeps
    // showing a summary written before he said what happened.
    k: (Array.isArray(f.checkins) ? f.checkins : []).map((x) => [x?.date ?? null, x?.note ?? null]),
  });

  let hash = 0;
  for (let i = 0; i < shape.length; i++) {
    hash = (hash * 31 + shape.charCodeAt(i)) | 0;
  }
  // English keeps the key it always had, so nobody's cached summary goes stale
  // on the day this ships.
  const language = Object.hasOwn(LANGUAGE_RULES, locale) ? `-${locale}` : '';
  return `sum-${(hash >>> 0).toString(36)}${language}`;
}
