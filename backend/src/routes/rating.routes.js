import express from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { verifyAuth } from '../middleware/auth.js';
import { recomputeCompositeRating } from '../services/rating.service.js';
import { createAndEmitNotification } from '../services/notification.service.js';

const router = express.Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

router.post('/', verifyAuth, async (req, res) => {
  try {
    const raterId = req.user.id;
    const { ride_id: rideId, ratee_id: rateeId, stars, comment } = req.body;

    if (!UUID_RE.test(String(rideId || '')) || !UUID_RE.test(String(rateeId || ''))) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'Valid ride_id and ratee_id are required.' }
      });
    }

    if (raterId === rateeId) {
      return res.status(400).json({
        success: false,
        error: { code: 'SELF_RATING_FORBIDDEN', message: 'You cannot rate yourself.' }
      });
    }

    const parsedStars = Number(stars);
    if (!Number.isInteger(parsedStars) || parsedStars < 1 || parsedStars > 5) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_STARS', message: 'Stars must be an integer between 1 and 5.' }
      });
    }

    const { data: ride, error: rideErr } = await supabaseAdmin
      .from('rides')
      .select('id, driver_id, status')
      .eq('id', rideId)
      .is('deleted_at', null)
      .maybeSingle();

    if (rideErr) throw rideErr;
    if (!ride) {
      return res.status(404).json({
        success: false,
        error: { code: 'RIDE_NOT_FOUND', message: 'Ride not found.' }
      });
    }

    if (ride.status !== 'completed') {
      return res.status(400).json({
        success: false,
        error: { code: 'RIDE_NOT_COMPLETED', message: 'Ratings can only be submitted after the ride is completed.' }
      });
    }

    let isAuthorizedPair = false;
    if (raterId === ride.driver_id) {
      const { data: acceptedRider } = await supabaseAdmin
        .from('ride_requests')
        .select('id')
        .eq('ride_id', rideId)
        .eq('rider_id', rateeId)
        .eq('status', 'accepted')
        .is('deleted_at', null)
        .maybeSingle();
      isAuthorizedPair = Boolean(acceptedRider);
    } else if (rateeId === ride.driver_id) {
      const { data: acceptedSelf } = await supabaseAdmin
        .from('ride_requests')
        .select('id')
        .eq('ride_id', rideId)
        .eq('rider_id', raterId)
        .eq('status', 'accepted')
        .is('deleted_at', null)
        .maybeSingle();
      isAuthorizedPair = Boolean(acceptedSelf);
    }

    if (!isAuthorizedPair) {
      return res.status(403).json({
        success: false,
        error: { code: 'NOT_RIDE_PARTICIPANT', message: 'You can only rate participants you shared this completed ride with.' }
      });
    }

    const { data: existing } = await supabaseAdmin
      .from('ratings')
      .select('id')
      .eq('ride_id', rideId)
      .eq('rater_id', raterId)
      .eq('ratee_id', rateeId)
      .maybeSingle();

    if (existing) {
      return res.status(409).json({
        success: false,
        error: { code: 'ALREADY_RATED', message: 'You have already rated this user for this ride.' }
      });
    }

    const cleanComment = typeof comment === 'string' && comment.trim()
      ? comment.trim().slice(0, 500)
      : null;

    const { data: rating, error: insertErr } = await supabaseAdmin
      .from('ratings')
      .insert({
        ride_id: rideId,
        rater_id: raterId,
        ratee_id: rateeId,
        stars: parsedStars,
        comment: cleanComment
      })
      .select('*')
      .single();

    if (insertErr) throw insertErr;

    const updatedComposite = await recomputeCompositeRating(rateeId);

    try {
      const raterName = req.user.profile?.name || 'A campus peer';
      await createAndEmitNotification({
        userId: rateeId,
        type: 'general',
        title: `New ${parsedStars}★ rating received`,
        body: `${raterName} rated you ${parsedStars}/5 for a completed ride.`,
        relatedRideId: rideId
      });
    } catch (notifyErr) {
      console.error('[POST /ratings] Notification failed:', notifyErr.message);
    }

    return res.status(201).json({
      success: true,
      data: {
        rating,
        composite_rating: updatedComposite,
        message: 'Rating submitted and profile score updated.'
      }
    });
  } catch (err) {
    console.error('[POST /ratings] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'RATING_FAILED', message: err.message || 'Failed to submit rating.' }
    });
  }
});

router.get('/user/:id', verifyAuth, async (req, res) => {
  try {
    const targetUserId = req.params.id;
    if (!UUID_RE.test(targetUserId)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_USER_ID', message: 'Invalid user id.' }
      });
    }

    const { data: targetUser, error: userErr } = await supabaseAdmin
      .from('users')
      .select('id, name, branch, course, profile_photo_url, composite_rating, completed_rides_count, no_show_count')
      .eq('id', targetUserId)
      .is('deleted_at', null)
      .maybeSingle();

    if (userErr) throw userErr;
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found.' }
      });
    }

    const { data: reviews, error: revErr } = await supabaseAdmin
      .from('ratings')
      .select('id, ride_id, rater_id, stars, comment, created_at')
      .eq('ratee_id', targetUserId)
      .order('created_at', { ascending: false })
      .limit(20);

    if (revErr) throw revErr;

    const raterIds = [...new Set((reviews || []).map((r) => r.rater_id))];
    let raterMap = {};
    if (raterIds.length > 0) {
      const { data: raters } = await supabaseAdmin
        .from('users')
        .select('id, name')
        .in('id', raterIds);
      raterMap = Object.fromEntries((raters || []).map((u) => [u.id, u.name]));
    }

    const enrichedReviews = (reviews || []).map((r) => ({
      id: r.id,
      ride_id: r.ride_id,
      stars: r.stars,
      comment: r.comment,
      created_at: r.created_at,
      rater_name: raterMap[r.rater_id] || 'Verified Student'
    }));

    return res.status(200).json({
      success: true,
      data: {
        user: targetUser,
        total_ratings: enrichedReviews.length,
        ratings: enrichedReviews
      }
    });
  } catch (err) {
    console.error('[GET /ratings/user/:id] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Failed to retrieve ratings.' }
    });
  }
});

export default router;
