import { supabaseAdmin } from '../config/supabase.js';

export function calculateCompositeRating({
  starsList = [],
  noShowCount = 0,
  lateCancellationCount = 0,
  completedRidesCount = 0
}) {
  const validStars = (starsList || [])
    .map((s) => Number(s))
    .filter((s) => Number.isFinite(s) && s >= 1 && s <= 5);

  const explicitAvg = validStars.length > 0
    ? validStars.reduce((sum, s) => sum + s, 0) / validStars.length
    : 5.0;

  const penalty = (Math.max(0, Number(noShowCount) || 0) * 0.5) +
                  (Math.max(0, Number(lateCancellationCount) || 0) * 0.25);
  const recovery = Math.min(0.20, Math.max(0, Number(completedRidesCount) || 0) * 0.02);
  const effectivePenalty = Math.max(0, penalty - recovery);

  const raw = explicitAvg - effectivePenalty;
  const clamped = Math.max(1.0, Math.min(5.0, raw));
  return Math.round(clamped * 10) / 10;
}

export async function recomputeCompositeRating(userId) {
  if (!userId) return null;

  const [{ data: userRow, error: userErr }, { data: ratingRows, error: ratErr }] = await Promise.all([
    supabaseAdmin
      .from('users')
      .select('id, no_show_count, late_cancellation_count, completed_rides_count')
      .eq('id', userId)
      .maybeSingle(),
    supabaseAdmin
      .from('ratings')
      .select('stars')
      .eq('ratee_id', userId)
  ]);

  if (userErr) throw userErr;
  if (ratErr) throw ratErr;
  if (!userRow) return null;

  const newComposite = calculateCompositeRating({
    starsList: (ratingRows || []).map((r) => r.stars),
    noShowCount: userRow.no_show_count || 0,
    lateCancellationCount: userRow.late_cancellation_count || 0,
    completedRidesCount: userRow.completed_rides_count || 0
  });

  const { error: updateErr } = await supabaseAdmin
    .from('users')
    .update({
      composite_rating: newComposite,
      updated_at: new Date().toISOString()
    })
    .eq('id', userId);

  if (updateErr) throw updateErr;

  return newComposite;
}
