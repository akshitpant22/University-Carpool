import express from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { verifyAuth, requireVerified } from '../middleware/auth.js';
import { rankCandidateRides } from '../services/matching.service.js';
import { getIO } from '../config/socket.js';
import { createAndEmitNotification } from '../services/notification.service.js';
import { activateRide, deactivateRide } from '../services/liveRide.service.js';
import { recomputeCompositeRating } from '../services/rating.service.js';

const router = express.Router();

const GEHU_CAMPUS_LNG = 77.9944;
const GEHU_CAMPUS_LAT = 30.2704;
const GEHU_CAMPUS_ADDRESS = 'Graphic Era Hill University (GEHU Campus), Dehradun';

function buildPaymentSettlement(ride, driverProfile) {
  const amount = ride?.price_per_seat ? Number(ride.price_per_seat) : 0;
  const isFree = !Number.isFinite(amount) || amount <= 0;
  const driverUpi = driverProfile?.upi_id ? String(driverProfile.upi_id).trim() : null;
  const driverName = driverProfile?.name || 'GEHU Driver';

  const upiUri = !isFree && driverUpi
    ? `upi://pay?pa=${encodeURIComponent(driverUpi)}&pn=${encodeURIComponent(driverName)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`GEHU Carpool: ${ride.origin_address_text || 'Campus Ride'}`)}`
    : null;

  return {
    is_free: isFree,
    amount: isFree ? 0 : amount,
    driver_id: ride.driver_id,
    driver_name: driverName,
    driver_upi_id: driverUpi,
    upi_uri: upiUri
  };
}

async function incrementCompletedAndRecompute(userIds) {
  const uniqueIds = [...new Set((userIds || []).filter(Boolean))];
  for (const uid of uniqueIds) {
    try {
      const { data: uRow } = await supabaseAdmin
        .from('users')
        .select('completed_rides_count')
        .eq('id', uid)
        .maybeSingle();

      if (uRow) {
        await supabaseAdmin
          .from('users')
          .update({
            completed_rides_count: (uRow.completed_rides_count || 0) + 1,
            updated_at: new Date().toISOString()
          })
          .eq('id', uid);
        await recomputeCompositeRating(uid);
      }
    } catch (err) {
      console.error('[Complete] Failed updating completed count/rating for', uid, err.message);
    }
  }
}

router.post('/', verifyAuth, requireVerified, async (req, res) => {
  try {
    const {
      vehicle_id,
      origin_address_text,
      origin_lat,
      origin_lng,
      departure_time,
      available_seats,
      price_per_seat,
      gender_preference,
      dl_number
    } = req.body;

    const { data: existingActiveRide, error: activeCheckErr } = await supabaseAdmin
      .from('rides')
      .select('id, status, origin_address_text, departure_time')
      .eq('driver_id', req.user.id)
      .in('status', ['posted', 'departed'])
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle();

    if (activeCheckErr) {
      throw activeCheckErr;
    }

    if (existingActiveRide) {
      return res.status(409).json({
        success: false,
        error: {
          code: 'ACTIVE_RIDE_EXISTS',
          message: 'You already have an active ride. Complete or cancel your current ride before offering a new one.',
          active_ride: existingActiveRide
        }
      });
    }

    let userDl = req.user.profile?.dl_number;
    if (!userDl && dl_number) {

      await supabaseAdmin
        .from('users')
        .update({ dl_number: dl_number.trim(), updated_at: new Date().toISOString() })
        .eq('id', req.user.id);
      userDl = dl_number.trim();
    }

    if (!userDl) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'DL_REQUIRED',
          message: 'A valid driving license number is required before offering a ride as driver.'
        }
      });
    }

    if (!vehicle_id) {
      return res.status(400).json({
        success: false,
        error: { code: 'VEHICLE_REQUIRED', message: 'Please select a registered vehicle for this ride.' }
      });
    }

    const { data: vehicle, error: vehicleErr } = await supabaseAdmin
      .from('vehicles')
      .select('*')
      .eq('id', vehicle_id)
      .eq('user_id', req.user.id)
      .single();

    if (vehicleErr || !vehicle) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_VEHICLE', message: 'Vehicle not found or does not belong to your account.' }
      });
    }

    const seatCount = parseInt(available_seats, 10);
    if (isNaN(seatCount) || seatCount < 1 || seatCount > vehicle.seat_capacity) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_SEATS',
          message: `Available seats must be between 1 and vehicle capacity (${vehicle.seat_capacity}).`
        }
      });
    }

    if (!departure_time) {
      return res.status(400).json({
        success: false,
        error: { code: 'TIME_REQUIRED', message: 'Departure time is required.' }
      });
    }

    const depDate = new Date(departure_time);
    if (isNaN(depDate.getTime()) || depDate <= new Date(Date.now() + 2 * 60 * 1000)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_DEPARTURE_TIME', message: 'Departure time must be at least 2 minutes in the future.' }
      });
    }

    const isFromCampus = req.body.commute_direction === 'from_campus';
    const lng = origin_lng !== undefined ? parseFloat(origin_lng) : GEHU_CAMPUS_LNG;
    const lat = origin_lat !== undefined ? parseFloat(origin_lat) : GEHU_CAMPUS_LAT;

    let originPointWKT;
    let destPointWKT;
    let formattedOriginText;

    if (isFromCampus) {

      originPointWKT = `POINT(${GEHU_CAMPUS_LNG} ${GEHU_CAMPUS_LAT})`;
      destPointWKT = `POINT(${lng} ${lat})`;
      formattedOriginText = `GEHU Campus → ${origin_address_text.trim()}`;
    } else {

      originPointWKT = `POINT(${lng} ${lat})`;
      destPointWKT = `POINT(${GEHU_CAMPUS_LNG} ${GEHU_CAMPUS_LAT})`;
      formattedOriginText = origin_address_text.trim();
    }

    const parsedPrice = price_per_seat !== undefined && price_per_seat !== null && price_per_seat !== ''
      ? Math.max(0, parseFloat(price_per_seat))
      : null;

    const parsedGenderPref = gender_preference === 'same_gender_only'
      ? 'same_gender_only'
      : 'no_preference';

    const { data: newRide, error: insertErr } = await supabaseAdmin
      .from('rides')
      .insert({
        driver_id: req.user.id,
        vehicle_id: vehicle.id,
        university_id: req.user.profile?.university_id || 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
        origin_point: originPointWKT,
        origin_address_text: formattedOriginText,
        destination_point: destPointWKT,
        departure_time: depDate.toISOString(),
        available_seats: seatCount,
        price_per_seat: parsedPrice,
        gender_preference: parsedGenderPref,
        status: 'posted'
      })
      .select('*, vehicles (*)')

      .single();

    if (insertErr) {
      console.error('[POST /rides] Database error:', insertErr);
      return res.status(500).json({
        success: false,
        error: { code: 'INSERT_FAILED', message: insertErr.message }
      });
    }

    return res.status(201).json({
      success: true,
      data: {
        ride: newRide,
        message: 'Ride offered successfully! Riders travelling towards campus can now discover your ride.'
      }
    });
  } catch (err) {
    console.error('[POST /rides] Unexpected error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Failed to post ride.' }
    });
  }
});

router.get('/mine', verifyAuth, async (req, res) => {
  try {
    const { data: rides, error } = await supabaseAdmin
      .from('rides')
      .select(`
        *,
        vehicles ( id, vehicle_type, vehicle_number, seat_capacity ),
        ride_requests ( id, status, rider_id, deleted_at )
      `)
      .eq('driver_id', req.user.id)
      .order('departure_time', { ascending: false });

    if (error) {
      return res.status(400).json({
        success: false,
        error: { code: 'FETCH_FAILED', message: error.message }
      });
    }

    const rideList = rides || [];
    const acceptedRiderIds = [...new Set(
      rideList.flatMap(r =>
        (r.ride_requests || [])
          .filter(rq => rq.status === 'accepted' && !rq.deleted_at)
          .map(rq => rq.rider_id)
      )
    )];

    let nameMap = {};
    if (acceptedRiderIds.length > 0) {
      const { data: riders } = await supabaseAdmin
        .from('users')
        .select('id, name')
        .in('id', acceptedRiderIds);
      nameMap = Object.fromEntries((riders || []).map(u => [u.id, u.name]));
    }

    const enriched = rideList.map(r => ({
      ...r,
      accepted_riders: (r.ride_requests || [])
        .filter(rq => rq.status === 'accepted' && !rq.deleted_at)
        .map(rq => ({
          request_id: rq.id,
          rider_id: rq.rider_id,
          name: nameMap[rq.rider_id] || 'Student'
        }))
    }));

    return res.status(200).json({
      success: true,
      data: { rides: enriched }
    });

  } catch (err) {
    console.error('[GET /rides/mine] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Failed to retrieve your rides.' }
    });
  }
});

router.get('/search', verifyAuth, async (req, res) => {
  try {
    const {
      pickup_lat,
      pickup_lng,
      pickup_address_text,
      departure_time,
      time_window_minutes = 120,
      max_detour_meters = 1500,
      gender_preference = 'no_preference',
      rider_gender,
      commute_direction = 'all',
      flexible_time = 'false',
      exclude_own = 'false'
    } = req.query;

    let depWindowStart;
    let depWindowEnd;
    let appliedWindowMinutes = null;

    const isFlexible = flexible_time === 'true' || !departure_time;

    if (!isFlexible && departure_time) {
      const targetTime = new Date(departure_time);
      if (!isNaN(targetTime.getTime())) {
        const parsedWindow = parseInt(time_window_minutes, 10);
        appliedWindowMinutes = Number.isFinite(parsedWindow)
          ? Math.min(Math.max(parsedWindow, 15), 720)
          : 120;
        depWindowStart = new Date(targetTime.getTime() - appliedWindowMinutes * 60 * 1000).toISOString();
        depWindowEnd = new Date(targetTime.getTime() + appliedWindowMinutes * 60 * 1000).toISOString();
      }
    }

    if (!depWindowStart) {

      depWindowStart = new Date().toISOString();
      depWindowEnd = null;
    }

    let query = supabaseAdmin
      .from('rides')
      .select(`
        *,
        vehicles ( id, vehicle_type, vehicle_number, seat_capacity ),
        users!rides_driver_id_fkey ( id, name, gender, branch, course, profile_photo_url, composite_rating, completed_rides_count )
      `)
      .eq('status', 'posted')
      .is('deleted_at', null)
      .gt('available_seats', 0)
      .gte('departure_time', depWindowStart)
      .gt('departure_time', new Date().toISOString())
      .order('departure_time', { ascending: true });

    if (depWindowEnd) {
      query = query.lte('departure_time', depWindowEnd);
    }

    if (exclude_own === 'true' && req.user?.id) {
      query = query.neq('driver_id', req.user.id);
    }

    const { data: rawRides, error: fetchErr } = await query;

    if (fetchErr) {
      console.error('[GET /rides/search] DB query error:', fetchErr);
      return res.status(500).json({
        success: false,
        error: { code: 'SEARCH_FAILED', message: fetchErr.message }
      });
    }

    const safeRawRides = rawRides || [];

    const matchingContext = {
      pickup_lat,
      pickup_lng,
      pickup_address_text: pickup_address_text || '',
      max_detour_meters: parseFloat(max_detour_meters) || 1500,
      gender_preference,
      rider_gender: rider_gender || req.user?.profile?.gender || req.user?.user_metadata?.gender || 'male',
      commute_direction,
      current_user_id: req.user?.id || null
    };

    const {
      rankedRides,
      excludedByGenderCount,
      genderExcludedRides
    } = await rankCandidateRides(safeRawRides, matchingContext);

    let otherTimesCount = 0;
    if (!isFlexible && appliedWindowMinutes !== null && rankedRides.length === 0) {
      let otherQuery = supabaseAdmin
        .from('rides')
        .select(`
          *,
          vehicles ( id, vehicle_type, vehicle_number, seat_capacity ),
          users!rides_driver_id_fkey ( id, name, gender, branch, course, profile_photo_url, composite_rating, completed_rides_count )
        `)
        .eq('status', 'posted')
        .is('deleted_at', null)
        .gt('available_seats', 0)
        .gt('departure_time', new Date().toISOString());

      if (exclude_own === 'true' && req.user?.id) {
        otherQuery = otherQuery.neq('driver_id', req.user.id);
      }

      const { data: otherRaw } = await otherQuery;
      if (otherRaw && otherRaw.length > 0) {
        const otherMatched = await rankCandidateRides(otherRaw, matchingContext);
        otherTimesCount = otherMatched.rankedRides.length;
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        results: rankedRides,
        total_matches: rankedRides.length,
        excluded_by_gender_count: excludedByGenderCount,
        gender_excluded_rides: genderExcludedRides,
        strict_time_applied: Boolean(!isFlexible && appliedWindowMinutes !== null),
        time_window_minutes: appliedWindowMinutes,
        other_times_count: otherTimesCount
      }
    });
    } catch (err) {
      console.error('[GET /rides/search] Error:', err);
      return res.status(500).json({
        success: false,
        error: {
          code: 'SERVER_ERROR',
          message: err.message || 'Failed to search rides.'
        }
      });
    }
    });

router.get('/:id', verifyAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const { data: ride, error } = await supabaseAdmin
      .from('rides')
      .select(`
        *,
        vehicles ( id, vehicle_type, vehicle_number, seat_capacity ),
        users!rides_driver_id_fkey ( id, name, gender, branch, course, profile_photo_url, composite_rating, completed_rides_count )
      `)
      .eq('id', id)
      .is('deleted_at', null)
      .single();

    if (error || !ride) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Ride not found.' }
      });
    }

    return res.status(200).json({
      success: true,
      data: { ride }
    });
  } catch (err) {
    console.error('[GET /rides/:id] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Failed to fetch ride details.' }
    });
  }
  }
);

router.patch('/:id/depart', verifyAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const { data: accepted, error: acceptedErr } = await supabaseAdmin
      .from('ride_requests')
      .select('rider_id')
      .eq('ride_id', id)
      .eq('status', 'accepted')
      .is('deleted_at', null);

    if (acceptedErr) throw acceptedErr;

    if (!accepted || accepted.length === 0) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_ACCEPTED_RIDERS', message: 'Accept at least one rider before starting the ride.' }
      });
    }

    const { data: ride, error: updateErr } = await supabaseAdmin
      .from('rides')
      .update({ status: 'departed' })
      .eq('id', id)
      .eq('driver_id', req.user.id)
      .eq('status', 'posted')
      .is('deleted_at', null)
      .select('*')
      .maybeSingle();

    if (updateErr) throw updateErr;

    if (!ride) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_STATUS', message: 'Ride not found, not yours, or already started.' }
      });
    }

    await supabaseAdmin
      .from('ride_requests')
      .update({ status: 'expired', responded_at: new Date().toISOString() })
      .eq('ride_id', id)
      .eq('status', 'pending');

    activateRide(id, req.user.id);

    for (const rq of accepted) {
      try {
        await createAndEmitNotification({
          userId: rq.rider_id,
          type: 'ride_departed',
          title: 'Your ride has departed',
          body: 'The driver is on the way. Open My Requests to track live.',
          relatedRideId: id
        });
        getIO().to(`user_${rq.rider_id}`).emit('ride_departed', { rideId: id });
      } catch (notifyErr) {
        console.error('[Depart] Notification failed:', notifyErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      data: { ride, message: 'Ride started. Live location is now shared with your riders.' }
    });
  } catch (err) {
    console.error('[PATCH /rides/:id/depart] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Failed to start ride.' }
    });
  }
});

router.patch('/:id/complete', verifyAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const { data: ride, error: updateErr } = await supabaseAdmin
      .from('rides')
      .update({ status: 'completed' })
      .eq('id', id)
      .eq('driver_id', req.user.id)
      .eq('status', 'departed')
      .select('*')
      .maybeSingle();

    if (updateErr) throw updateErr;

    if (!ride) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_STATUS', message: 'Only your own departed ride can be completed.' }
      });
    }

    deactivateRide(id);

    const [{ data: accepted }, { data: driverProfile }] = await Promise.all([
      supabaseAdmin
        .from('ride_requests')
        .select('rider_id')
        .eq('ride_id', id)
        .eq('status', 'accepted')
        .is('deleted_at', null),
      supabaseAdmin
        .from('users')
        .select('id, name, upi_id')
        .eq('id', req.user.id)
        .maybeSingle()
    ]);

    const acceptedList = accepted || [];
    const payment = buildPaymentSettlement(ride, driverProfile);

    await incrementCompletedAndRecompute([
      ride.driver_id,
      ...acceptedList.map((rq) => rq.rider_id)
    ]);

    try {
      const io = getIO();
      for (const rq of acceptedList) {
        io.to(`user_${rq.rider_id}`).emit('ride_completed', {
          rideId: id,
          ride,
          payment
        });
        try {
          await createAndEmitNotification({
            userId: rq.rider_id,
            type: 'ride_completed',
            title: 'Ride completed',
            body: payment.is_free
              ? 'Your ride is complete. Please rate your driver!'
              : `Your ride is complete (₹${payment.amount} fuel share). Open My Requests to pay via UPI & rate your driver.`,
            relatedRideId: id
          });
        } catch (e) {
          console.error('[Complete] Notification failed:', e.message);
        }
      }
      io.in(`ride_${id}`).socketsLeave(`ride_${id}`);
    } catch (socketErr) {
      console.error('[Complete] Socket error:', socketErr.message);
    }

    return res.status(200).json({
      success: true,
      data: { ride, payment, message: 'Ride completed.' }
    });
  } catch (err) {
    console.error('[PATCH /rides/:id/complete] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Failed to complete ride.' }
    });
  }
});

router.get('/:id/settlement', verifyAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const { data: ride, error: rideErr } = await supabaseAdmin
      .from('rides')
      .select('id, driver_id, origin_address_text, departure_time, price_per_seat, status')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (rideErr) throw rideErr;
    if (!ride) {
      return res.status(404).json({
        success: false,
        error: { code: 'RIDE_NOT_FOUND', message: 'Ride not found.' }
      });
    }

    const { data: accepted } = await supabaseAdmin
      .from('ride_requests')
      .select('rider_id')
      .eq('ride_id', id)
      .eq('status', 'accepted')
      .is('deleted_at', null);

    const acceptedIds = (accepted || []).map((r) => r.rider_id);
    const isDriver = ride.driver_id === userId;
    const isAcceptedRider = acceptedIds.includes(userId);

    if (!isDriver && !isAcceptedRider) {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only ride participants can view settlement details.' }
      });
    }

    const [{ data: driverProfile }, { data: existingRatings }] = await Promise.all([
      supabaseAdmin
        .from('users')
        .select('id, name, upi_id, composite_rating')
        .eq('id', ride.driver_id)
        .maybeSingle(),
      supabaseAdmin
        .from('ratings')
        .select('id, rater_id, ratee_id, stars, comment, created_at')
        .eq('ride_id', id)
        .eq('rater_id', userId)
    ]);

    const ratingByRatee = Object.fromEntries((existingRatings || []).map((r) => [r.ratee_id, r]));
    const payment = buildPaymentSettlement(ride, driverProfile);

    let ridersToRate = [];
    if (isDriver && acceptedIds.length > 0) {
      const { data: riderProfiles } = await supabaseAdmin
        .from('users')
        .select('id, name, composite_rating')
        .in('id', acceptedIds);
      ridersToRate = (riderProfiles || []).map((u) => ({
        id: u.id,
        name: u.name,
        composite_rating: u.composite_rating,
        my_rating: ratingByRatee[u.id] || null
      }));
    }

    return res.status(200).json({
      success: true,
      data: {
        ride,
        payment,
        driver: driverProfile ? {
          id: driverProfile.id,
          name: driverProfile.name,
          composite_rating: driverProfile.composite_rating
        } : null,
        my_rating_for_driver: ratingByRatee[ride.driver_id] || null,
        riders_to_rate: ridersToRate
      }
    });
  } catch (err) {
    console.error('[GET /rides/:id/settlement] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Failed to load ride settlement.' }
    });
  }
});

router.patch('/:id/cancel', verifyAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const { data: ride, error: fetchErr } = await supabaseAdmin
      .from('rides')
      .select('*')
      .eq('id', id)
      .eq('driver_id', req.user.id)
      .single();

    if (fetchErr || !ride) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Ride not found or unauthorized.' }
      });
    }

    if (ride.status === 'completed' || ride.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_STATUS', message: `Cannot cancel a ride that is already ${ride.status}.` }
      });
    }

    const { data: updatedRide, error: updateErr } = await supabaseAdmin
      .from('rides')
      .update({
        status: 'cancelled',
        deleted_at: new Date().toISOString()
      })
      .eq('id', id)
      .select('*')
      .single();

    if (updateErr) {
      return res.status(500).json({
        success: false,
        error: { code: 'UPDATE_FAILED', message: updateErr.message }
      });
    }

    const { data: cancelledRequests, error: requestCancelErr } =
      await supabaseAdmin
        .from('ride_requests')
        .update({
          status: 'cancelled_by_driver',
          responded_at: new Date().toISOString()
        })
        .eq('ride_id', id)
        .in('status', ['pending', 'accepted'])
        .select('id, rider_id');

    if (requestCancelErr) {
      console.error('[Ride Cancellation] Request update failed:', requestCancelErr);
    } else if (cancelledRequests?.length) {
      try {
        const socket = getIO();

        for (const request of cancelledRequests) {
          socket.to(`user_${request.rider_id}`).emit('ride_cancelled', {
            rideId: id,
            requestId: request.id,
            message: 'The driver has cancelled this ride.'
          });

          try {
            await createAndEmitNotification({
              userId: request.rider_id,
              type: 'general',
              title: 'Ride cancelled by driver',
              body: `Your ride from ${ride.origin_address_text} has been cancelled by the driver.`,
              relatedRideId: id
            });
          } catch (notifyErr) {
            console.error('[Ride Cancellation] Notification failed:', notifyErr.message);
          }
        }
      } catch (socketErr) {
        console.error('[Ride Cancellation] Socket error:', socketErr.message);
      }
    }
    return res.status(200).json({
      success: true,
      data: {
        ride: updatedRide,
        message: 'Ride cancelled successfully.'
      }
    });
  } catch (err) {
    console.error('[PATCH /rides/:id/cancel] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Failed to cancel ride.' }
    });
  }
});

export default router;
