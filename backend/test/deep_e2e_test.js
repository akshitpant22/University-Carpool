import { supabaseAdmin } from '../src/config/supabase.js';
import { io as ioClient } from 'socket.io-client';

const API_BASE = process.env.API_BASE_URL || 'http://localhost:5000/api/v1';
const SOCKET_URL = API_BASE.replace(/\/api\/v1\/?$/, '');
const RUN_TAG = `deep_${Date.now()}`;

let passed = 0;
let failed = 0;
const fixtures = { authUsers: [], users: [], vehicles: [], rides: [] };
const sockets = [];

function assert(cond, label, detail = '') {
  if (cond) {
    passed++;
    console.log(`  \x1b[32m✔ PASS:\x1b[0m ${label}`);
  } else {
    failed++;
    console.error(`  \x1b[31m✖ FAIL:\x1b[0m ${label}${detail ? ` (${detail})` : ''}`);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function apiReq(method, path, token, body) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  let json = null;
  try { json = await res.json(); } catch {  }
  return { status: res.status, json };
}

async function getUniversityId() {
  const { data } = await supabaseAdmin
    .from('universities')
    .select('id')
    .eq('email_domain', 'gehu.ac.in')
    .limit(1)
    .single();
  return data.id;
}

async function createUser({ label, gender = 'male', rating = 5.0, dl = 'UK0720200001', role = 'student', verificationStatus = 'verified', phone = '9876543210' }) {
  const email = `${RUN_TAG}_${label}@gehu.ac.in`;
  const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
    email,
    password: 'DeepTest@123',
    email_confirm: true,
    user_metadata: { name: label, gender }
  });
  if (authErr) throw authErr;
  const id = authData.user.id;
  fixtures.authUsers.push(id);

  const uniId = await getUniversityId();
  const { error: dbErr } = await supabaseAdmin.from('users').insert({
    id,
    university_id: uniId,
    name: label,
    gender,
    email,
    student_id_number: `${RUN_TAG}_${label}`,
    role,
    verification_status: verificationStatus,
    dl_number: dl,
    phone_number: phone,
    composite_rating: rating
  });
  if (dbErr) throw dbErr;
  fixtures.users.push(id);

  const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
    type: 'magiclink',
    email
  });
  if (linkErr) throw linkErr;

  const { data: sessData, error: otpErr } = await supabaseAdmin.auth.verifyOtp({
    token_hash: linkData.properties.hashed_token,
    type: 'magiclink'
  });
  if (otpErr) throw otpErr;

  return { id, email, label, gender, token: sessData.session.access_token };
}

async function connectSocket(token) {
  return new Promise((resolve) => {
    const s = ioClient(SOCKET_URL, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false
    });
    sockets.push(s);
    const events = { notifs: [], messages: [], responded: [], autoCancelled: [], cancelled: [], departed: [], arrived: [], completed: [], verifUpdated: [] };
    s.on('new_notification', (e) => events.notifs.push(e));
    s.on('new_message', (e) => events.messages.push(e));
    s.on('request_responded', (e) => events.responded.push(e));
    s.on('request_auto_cancelled', (e) => events.autoCancelled.push(e));
    s.on('ride_cancelled', (e) => events.cancelled.push(e));
    s.on('ride_departed', (e) => events.departed.push(e));
    s.on('driver_arrived', (e) => events.arrived.push(e));
    s.on('ride_completed', (e) => events.completed.push(e));
    s.on('verification_updated', (e) => events.verifUpdated.push(e));

    const t = setTimeout(() => resolve({ socket: s, events, ok: false }), 5000);
    s.on('connect', () => { clearTimeout(t); resolve({ socket: s, events, ok: true }); });
    s.on('connect_error', () => { clearTimeout(t); resolve({ socket: s, events, ok: false }); });
  });
}

async function registerVehicle(token, type = 'car', seats) {
  const num = `UK07${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const res = await apiReq('POST', '/vehicles', token, {
    vehicle_type: type,
    vehicle_number: num,
    ...(seats ? { seat_capacity: seats } : {})
  });
  if (res.json?.data?.vehicle?.id) {
    fixtures.vehicles.push(res.json.data.vehicle.id);
  }
  return res;
}

async function postRide(token, { vehicleId, direction = 'to_campus', place, hoursAhead = 2, seats = 2, price = 30, genderPref = 'no_preference' }) {
  const dep = new Date(Date.now() + hoursAhead * 3600 * 1000).toISOString();
  const res = await apiReq('POST', '/rides', token, {
    vehicle_id: vehicleId,
    commute_direction: direction,
    origin_address_text: place.name,
    origin_lat: place.lat,
    origin_lng: place.lng,
    departure_time: dep,
    available_seats: seats,
    price_per_seat: price,
    gender_preference: genderPref
  });
  if (res.json?.data?.ride?.id) {
    fixtures.rides.push(res.json.data.ride.id);
  }
  return res;
}

async function searchRides(token, { place, direction = 'to_campus', detourMeters = 1500, flexibleTime = true, departureTime = null, timeWindowMinutes = 120, genderPref = 'no_preference', riderGender = 'male' }) {
  const qs = new URLSearchParams({
    pickup_address_text: place.name,
    pickup_lat: String(place.lat),
    pickup_lng: String(place.lng),
    max_detour_meters: String(detourMeters),
    commute_direction: direction,
    flexible_time: flexibleTime ? 'true' : 'false',
    gender_preference: genderPref,
    rider_gender: riderGender
  });
  if (!flexibleTime && departureTime) {
    qs.set('departure_time', departureTime);
    qs.set('time_window_minutes', String(timeWindowMinutes));
  }
  return apiReq('GET', `/rides/search?${qs.toString()}`, token);
}

async function cleanup() {
  sockets.forEach((s) => { try { s.close(); } catch {  } });
  const rIds = fixtures.rides;
  const uIds = fixtures.users;
  if (rIds.length) {
    await supabaseAdmin.from('ratings').delete().in('ride_id', rIds);
    await supabaseAdmin.from('incident_logs').delete().in('ride_id', rIds);
    await supabaseAdmin.from('messages').delete().in('ride_id', rIds);
    await supabaseAdmin.from('notifications').delete().in('related_ride_id', rIds);
    await supabaseAdmin.from('ride_requests').delete().in('ride_id', rIds);
    await supabaseAdmin.from('rides').delete().in('id', rIds);
  }
  if (uIds.length) {
    await supabaseAdmin.from('incident_logs').delete().in('user_id', uIds);
    await supabaseAdmin.from('notifications').delete().in('user_id', uIds);
  }
  if (fixtures.vehicles.length) {
    await supabaseAdmin.from('vehicles').delete().in('id', fixtures.vehicles);
  }
  if (uIds.length) {
    await supabaseAdmin.from('users').delete().in('id', uIds);
  }
  for (const id of fixtures.authUsers) {
    await supabaseAdmin.auth.admin.deleteUser(id);
  }
}

async function run() {
  console.log('\n======================================================');
  console.log('   DEEP END-TO-END SYSTEM & MATCHING VERIFICATION     ');
  console.log('======================================================');

  try {

    const health = await apiReq('GET', '/health');
    assert(health.status === 200 && health.json?.data?.status === 'healthy', 'Backend server reachable at /api/v1/health');

    const drvMaleTop = await createUser({ label: 'DrvMaleTop', gender: 'male', rating: 5.0 });
    const drvMaleMid = await createUser({ label: 'DrvMaleMid', gender: 'male', rating: 4.5 });
    const drvMaleLow = await createUser({ label: 'DrvMaleLow', gender: 'male', rating: 3.0 });
    const drvFemSafe = await createUser({ label: 'DrvFemSafe', gender: 'female', rating: 4.9 });
    const drvFemOpen = await createUser({ label: 'DrvFemOpen', gender: 'female', rating: 4.8 });
    const drvExtra   = await createUser({ label: 'DrvExtra',   gender: 'male', rating: 4.6 });
    const drvTom     = await createUser({ label: 'DrvTom',     gender: 'male', rating: 4.7 });
    const riderMale  = await createUser({ label: 'RiderMale',  gender: 'male', rating: 5.0 });
    const riderFem   = await createUser({ label: 'RiderFem',   gender: 'female', rating: 5.0 });

    const sDrvTop  = await connectSocket(drvMaleTop.token);
    const sDrvMid  = await connectSocket(drvMaleMid.token);
    const sDrvLow  = await connectSocket(drvMaleLow.token);
    const sDrvFemO = await connectSocket(drvFemOpen.token);
    const sDrvExt  = await connectSocket(drvExtra.token);
    const sRidM    = await connectSocket(riderMale.token);
    const sRidF    = await connectSocket(riderFem.token);
    assert(sDrvTop.ok && sRidM.ok && sRidF.ok, 'Socket.IO authenticated connections established');

    const vTop  = (await registerVehicle(drvMaleTop.token, 'car', 4)).json.data.vehicle;
    const vMid  = (await registerVehicle(drvMaleMid.token, 'car', 4)).json.data.vehicle;
    const vLow  = (await registerVehicle(drvMaleLow.token, 'scooty')).json.data.vehicle;
    const vFemS = (await registerVehicle(drvFemSafe.token, 'scooty')).json.data.vehicle;
    const vFemO = (await registerVehicle(drvFemOpen.token, 'car', 2)).json.data.vehicle;
    const vExt  = (await registerVehicle(drvExtra.token, 'car', 3)).json.data.vehicle;
    const vTom  = (await registerVehicle(drvTom.token, 'car', 3)).json.data.vehicle;

    console.log('\n\x1b[36m[SCENARIO A] Custom Locations, Disambiguation & Corridor Detour\x1b[0m');
    const queries = ['Patel Nagar', 'Prem Nagar', 'Majra', 'Ballupur', 'Clock Tower', 'IT Park', 'Rispana Pul', 'ISBT'];
    const places = {};
    for (const q of queries) {
      const r = await apiReq('GET', `/locations/search?q=${encodeURIComponent(q)}`, riderMale.token);
      assert(r.status === 200 && Array.isArray(r.json?.data?.places) && r.json.data.places.length >= 1, `Location search "${q}" returned places (${r.json?.data?.places?.length})`);
      places[q] = r.json.data.places[0];
    }

    const patelPlace = places['Patel Nagar'];
    const premPlace  = places['Prem Nagar'];
    const majraPlace = places['Majra'];
    const clockPlace = places['Clock Tower'];
    const itPark     = places['IT Park'];
    const rispana    = places['Rispana Pul'];

    const rPremToCampus = (await postRide(drvMaleTop.token, { vehicleId: vTop.id, direction: 'to_campus', place: premPlace, hoursAhead: 2, seats: 2, price: 0 })).json.data.ride;
    const rFromCampusClock = (await postRide(drvMaleMid.token, { vehicleId: vMid.id, direction: 'from_campus', place: clockPlace, hoursAhead: 3, seats: 2, price: 30 })).json.data.ride;
    const rItParkToCampus = (await postRide(drvExtra.token, { vehicleId: vExt.id, direction: 'to_campus', place: itPark, hoursAhead: 2, seats: 2, price: 40 })).json.data.ride;

    const sPremExact = await searchRides(riderMale.token, { place: premPlace, direction: 'to_campus', detourMeters: 1500 });
    const premMatch = sPremExact.json.data.results.find((r) => r.id === rPremToCampus.id);
    assert(Boolean(premMatch) && premMatch.detour_distance_meters === 0, `Exact custom landmark Prem Nagar matched with 0m detour`);
    assert(!sPremExact.json.data.results.some((r) => r.id === rFromCampusClock.id), 'from_campus ride is strictly excluded from to_campus search');
    assert(!sPremExact.json.data.results.some((r) => r.id === rItParkToCampus.id), 'Far off-corridor IT Park ride is excluded from Prem Nagar search (>3km detour)');

    const sMajraTight = await searchRides(riderMale.token, { place: majraPlace, direction: 'to_campus', detourMeters: 500 });
    const sMajraWide  = await searchRides(riderMale.token, { place: majraPlace, direction: 'to_campus', detourMeters: 2500 });
    const majraMatchWide = sMajraWide.json.data.results.find((r) => r.id === rPremToCampus.id);
    assert(Boolean(majraMatchWide), `Intermediate corridor pickup (Majra) matches Prem Nagar -> GEHU ride within 2.5km (${majraMatchWide?.detour_distance_meters}m)`);
    assert(sMajraTight.json.data.results.every((r) => r.detour_distance_meters <= 500), '0.5km detour budget strictly rejects rides exceeding 500m');

    const sFromCampus = await searchRides(riderMale.token, { place: patelPlace, direction: 'from_campus', detourMeters: 1500 });
    const fromMatch = sFromCampus.json.data.results.find((r) => r.id === rFromCampusClock.id);
    assert(Boolean(fromMatch) && fromMatch.commute_direction === 'from_campus', `from_campus search finds GEHU -> Clock Tower ride for Patel Nagar dropoff (${fromMatch?.detour_distance_meters}m detour)`);
    assert(!sFromCampus.json.data.results.some((r) => r.id === rPremToCampus.id), 'to_campus ride is strictly excluded from from_campus search');

    const sAll = await searchRides(riderMale.token, { place: patelPlace, direction: 'all', detourMeters: 2500 });
    assert(sAll.json.data.results.some((r) => r.id === rFromCampusClock.id), '"all" direction includes from_campus rides');

    const duplicateOffer = await postRide(drvMaleTop.token, { vehicleId: vTop.id, direction: 'to_campus', place: premPlace, hoursAhead: 4, seats: 2, price: 25 });
    assert(duplicateOffer.status === 409 && duplicateOffer.json?.error?.code === 'ACTIVE_RIDE_EXISTS', 'Offering 2nd ride while one is active is rejected (409 ACTIVE_RIDE_EXISTS)');

    await Promise.all([
      apiReq('PATCH', `/rides/${rPremToCampus.id}/cancel`, drvMaleTop.token),
      apiReq('PATCH', `/rides/${rFromCampusClock.id}/cancel`, drvMaleMid.token),
      apiReq('PATCH', `/rides/${rItParkToCampus.id}/cancel`, drvExtra.token)
    ]);

    console.log('\n\x1b[36m[SCENARIO B] Departure Timings, Windows & Validation\x1b[0m');
    const pastPost = await postRide(drvMaleTop.token, { vehicleId: vTop.id, place: rispana, hoursAhead: -1, seats: 1, price: 20 });
    assert(pastPost.status === 400, 'Posting ride in the past is rejected (400)');

    const rToday2h   = (await postRide(drvMaleTop.token, { vehicleId: vTop.id, place: rispana, hoursAhead: 2, seats: 2, price: 20 })).json.data.ride;
    const rToday10h  = (await postRide(drvMaleMid.token, { vehicleId: vMid.id, place: rispana, hoursAhead: 10, seats: 2, price: 20 })).json.data.ride;
    const rTom30h    = (await postRide(drvTom.token,     { vehicleId: vTom.id, place: rispana, hoursAhead: 30, seats: 2, price: 20 })).json.data.ride;
    const rFuture96h = (await postRide(drvExtra.token,   { vehicleId: vExt.id, place: rispana, hoursAhead: 96, seats: 2, price: 20 })).json.data.ride;

    const targetTom = new Date(Date.now() + 30 * 3600 * 1000).toISOString();
    const sTomStrict = await searchRides(riderMale.token, { place: rispana, flexibleTime: false, departureTime: targetTom, timeWindowMinutes: 120 });
    const tomIds = sTomStrict.json.data.results.map((r) => r.id);
    assert(tomIds.includes(rTom30h.id) && !tomIds.includes(rToday2h.id) && !tomIds.includes(rToday10h.id), 'Strict timing (+30h ±2h) finds tomorrow ride and excludes same-day rides');

    const targetToday2h = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
    const sTodayStrict = await searchRides(riderMale.token, { place: rispana, flexibleTime: false, departureTime: targetToday2h, timeWindowMinutes: 120 });
    const todayIds = sTodayStrict.json.data.results.map((r) => r.id);
    assert(todayIds.includes(rToday2h.id) && !todayIds.includes(rToday10h.id) && !todayIds.includes(rTom30h.id), 'Strict timing (+2h ±2h) separates same-day morning (+2h) from evening (+10h)');

    const targetGap6h = new Date(Date.now() + 6 * 3600 * 1000).toISOString();
    const sGapStrict = await searchRides(riderMale.token, { place: rispana, flexibleTime: false, departureTime: targetGap6h, timeWindowMinutes: 120 });
    assert(
      sGapStrict.json.data.results.length === 0 &&
      sGapStrict.json.data.strict_time_applied === true &&
      sGapStrict.json.data.other_times_count >= 4,
      `Strict empty gap (+6h ±2h) returns 0 results & reports other_times_count (${sGapStrict.json.data.other_times_count})`
    );

    const sFlex = await searchRides(riderMale.token, { place: rispana, flexibleTime: true });
    const flexIds = sFlex.json.data.results.map((r) => r.id);
    assert(flexIds.includes(rToday2h.id) && flexIds.includes(rToday10h.id) && flexIds.includes(rTom30h.id), 'Flexible mode includes +2h, +10h, and +30h rides');
    assert(flexIds.includes(rFuture96h.id), 'Flexible mode ("Show all upcoming rides") includes rides >72h ahead (+96h)');

    await Promise.all([
      apiReq('PATCH', `/rides/${rToday2h.id}/cancel`, drvMaleTop.token),
      apiReq('PATCH', `/rides/${rToday10h.id}/cancel`, drvMaleMid.token)
    ]);

    console.log('\n\x1b[36m[SCENARIO C] Pricing, Rating & 50/50 Fusion Ranking\x1b[0m');
    const rScoreFreeTop = (await postRide(drvMaleTop.token, { vehicleId: vTop.id, place: clockPlace, hoursAhead: 4, seats: 2, price: 0 })).json.data.ride;
    const rScorePaidMid = (await postRide(drvMaleMid.token, { vehicleId: vMid.id, place: clockPlace, hoursAhead: 4, seats: 2, price: 30 })).json.data.ride;
    const rScoreExpLow  = (await postRide(drvMaleLow.token, { vehicleId: vLow.id, place: clockPlace, hoursAhead: 4, seats: 1, price: 150 })).json.data.ride;

    const sPriceRank = await searchRides(riderMale.token, { place: clockPlace, detourMeters: 1500, flexibleTime: true });
    const rankedClock = sPriceRank.json.data.results.filter((r) => [rScoreFreeTop.id, rScorePaidMid.id, rScoreExpLow.id].includes(r.id));
    assert(rankedClock.length === 3, 'All 3 Clock Tower rides returned');
    assert(
      rankedClock[0].id === rScoreFreeTop.id &&
      rankedClock[1].id === rScorePaidMid.id &&
      rankedClock[2].id === rScoreExpLow.id,
      `50/50 fusion ordered Free+5.0 (${rankedClock[0]?.final_score}) > ₹30+4.5 (${rankedClock[1]?.final_score}) > ₹150+3.0 (${rankedClock[2]?.final_score})`
    );
    assert(rankedClock[0].is_free === true && rankedClock[0].match_quality === 'Excellent', 'Free high-rated ride marked is_free & Excellent');
    assert(rankedClock[2].match_quality === 'Fair', '₹150 low-rated ride marked Fair');

    console.log('\n\x1b[36m[SCENARIO D] Mutual Gender Filter & Transparent Excluded Rides\x1b[0m');
    const rFemSafeRide = (await postRide(drvFemSafe.token, { vehicleId: vFemS.id, place: patelPlace, hoursAhead: 5, seats: 1, price: 20, genderPref: 'same_gender_only' })).json.data.ride;
    const rFemOpenRide = (await postRide(drvFemOpen.token, { vehicleId: vFemO.id, place: patelPlace, hoursAhead: 5, seats: 2, price: 20, genderPref: 'no_preference' })).json.data.ride;

    const sMalePatel = await searchRides(riderMale.token, { place: patelPlace, detourMeters: 1000, genderPref: 'no_preference', riderGender: 'male' });
    assert(!sMalePatel.json.data.results.some((r) => r.id === rFemSafeRide.id), 'Male rider excluded from female same_gender_only ride');
    assert(sMalePatel.json.data.results.some((r) => r.id === rFemOpenRide.id), 'Male rider sees female no_preference ride');
    assert(sMalePatel.json.data.excluded_by_gender_count >= 1, 'excluded_by_gender_count reports gender exclusion');
    assert(sMalePatel.json.data.gender_excluded_rides.some((r) => r.id === rFemSafeRide.id), 'gender_excluded_rides includes excluded ride for transparent banner');

    const sFemSame = await searchRides(riderFem.token, { place: patelPlace, detourMeters: 1000, genderPref: 'same_gender_only', riderGender: 'female' });
    assert(sFemSame.json.data.results.some((r) => r.id === rFemSafeRide.id) && sFemSame.json.data.results.some((r) => r.id === rFemOpenRide.id), 'Female rider (same_gender_only) matches both female drivers');
    assert(sFemSame.json.data.results.every((r) => r.driver.gender === 'female'), 'Female rider (same_gender_only) never sees male drivers');

    console.log('\n\x1b[36m[SCENARIO E] Requests, Acceptance, Seat Exhaustion & Rider Visibility\x1b[0m');

    const selfReq = await apiReq('POST', '/requests', drvMaleTop.token, { ride_id: rScoreFreeTop.id });
    assert(selfReq.status === 400, 'Driver cannot request own ride (400)');

    const targetRides = [rScoreExpLow, rScorePaidMid, rTom30h, rFuture96h, rFemOpenRide];
    const reqIds = {};
    for (const r of targetRides) {
      const rq = await apiReq('POST', '/requests', riderMale.token, { ride_id: r.id });
      assert(rq.status === 201, `Rider requested ride ${r.id.slice(0, 8)} (status ${rq.status})`);
      reqIds[r.id] = rq.json.data.id;
    }

    const dupReq = await apiReq('POST', '/requests', riderMale.token, { ride_id: rScoreExpLow.id });
    assert(dupReq.status === 409, 'Duplicate request rejected (409)');
    const sixthReq = await apiReq('POST', '/requests', riderMale.token, { ride_id: rScoreFreeTop.id });
    assert(sixthReq.status === 409, '6th parallel request rejected by 5-request cap (409)');

    await sleep(300);
    assert(sDrvLow.events.notifs.some((n) => n.title === 'New ride request'), 'Driver received real-time request notification');

    const incLow = await apiReq('GET', '/requests/incoming', drvMaleLow.token);
    assert(incLow.json.data.requests.some((rq) => rq.id === reqIds[rScoreExpLow.id]), 'Driver sees pending request in /requests/incoming');

    const decRes = await apiReq('PATCH', `/requests/${reqIds[rScorePaidMid.id]}/respond`, drvMaleMid.token, { decision: 'declined' });
    assert(decRes.status === 200, 'Driver declined request (200)');
    await sleep(300);
    assert(sRidM.events.notifs.some((n) => n.type === 'request_declined'), 'Rider received real-time request_declined notification');

    const afterDeclineReq = await apiReq('POST', '/requests', riderMale.token, { ride_id: rScoreFreeTop.id });
    assert(afterDeclineReq.status === 201, 'Decline freed slot so rider can send a new request');
    reqIds[rScoreFreeTop.id] = afterDeclineReq.json.data.id;

    const femCompetingReq = await apiReq('POST', '/requests', riderFem.token, { ride_id: rScoreExpLow.id });
    assert(femCompetingReq.status === 201, 'Second rider queued pending request on 1-seat ride');

    const accRes = await apiReq('PATCH', `/requests/${reqIds[rScoreExpLow.id]}/respond`, drvMaleLow.token, { decision: 'accepted' });
    assert(accRes.status === 200, 'Driver accepted RiderMale on 1-seat ride (200)');
    await sleep(400);

    assert(sRidM.events.notifs.some((n) => n.type === 'request_accepted'), 'RiderMale received real-time request_accepted notification');
    assert(sRidM.events.responded.some((e) => e.requestId === reqIds[rScoreExpLow.id] && e.status === 'accepted'), 'RiderMale received live request_responded event');
    assert(sDrvFemO.events.autoCancelled.length >= 1 || sDrvExt.events.autoCancelled.length >= 1, 'Competing driver received request_auto_cancelled socket event');
    assert(sDrvFemO.events.notifs.some((n) => n.title === 'Ride request withdrawn'), 'Competing driver received withdrawal notification');

    const myReqsM = await apiReq('GET', '/requests/mine', riderMale.token);
    const reqMapM = Object.fromEntries(myReqsM.json.data.requests.map((r) => [r.id, r]));
    assert(reqMapM[reqIds[rScoreExpLow.id]]?.status === 'accepted', 'Rider /requests/mine shows accepted ride');
    assert(reqMapM[reqIds[rScorePaidMid.id]]?.status === 'declined', 'Rider /requests/mine shows declined ride');
    assert(reqMapM[reqIds[rFemOpenRide.id]]?.status === 'cancelled_by_rider', 'Rider /requests/mine shows auto-cancelled competing request');

    const drvRides = await apiReq('GET', '/rides/mine', drvMaleLow.token);
    const lowRideRow = drvRides.json.data.rides.find((r) => r.id === rScoreExpLow.id);
    assert(lowRideRow?.available_seats === 0 && lowRideRow?.accepted_riders?.some((ar) => ar.rider_id === riderMale.id), 'Driver /rides/mine reflects 0 seats left & lists accepted rider');

    const searchAfterFull = await searchRides(riderFem.token, { place: clockPlace, detourMeters: 1500, flexibleTime: true });
    assert(!searchAfterFull.json.data.results.some((r) => r.id === rScoreExpLow.id), 'Full ride (0 available seats) no longer appears in rider search');

    const overAccept = await apiReq('PATCH', `/requests/${femCompetingReq.json.data.id}/respond`, drvMaleLow.token, { decision: 'accepted' });
    assert(overAccept.status === 400, `Accepting second rider when 0 seats remain is blocked (got ${overAccept.status})`);

    const newRiderOnFull = await apiReq('POST', '/requests', riderFem.token, { ride_id: rScorePaidMid.id });
    assert(newRiderOnFull.status === 201, 'RiderFem can still request other open ride rScorePaidMid');

    console.log('\n\x1b[36m[SCENARIO F] Chat, Depart, Arrival, Completion & Cancellation\x1b[0m');

    const chatSend = await apiReq('POST', `/chat/${rScoreExpLow.id}/messages`, drvMaleLow.token, {
      receiver_id: riderMale.id,
      content: 'Standing near Clock Tower entrance'
    });
    assert(chatSend.status === 201, 'Driver sent pre-departure chat message (201)');
    await sleep(300);
    assert(sRidM.events.messages.some((m) => m.content === 'Standing near Clock Tower entrance'), 'Rider received live new_message');
    assert(sRidM.events.notifs.some((n) => n.title.includes('New message from DrvMaleLow')), 'Rider received persistent chat notification');

    const unauthorizedChat = await apiReq('POST', `/chat/${rScoreExpLow.id}/messages`, riderFem.token, {
      receiver_id: drvMaleLow.id,
      content: 'hello'
    });
    assert(unauthorizedChat.status === 403, 'Non-accepted rider blocked from chat (403)');

    const depRes = await apiReq('PATCH', `/rides/${rScoreExpLow.id}/depart`, drvMaleLow.token);
    assert(depRes.status === 200, 'Driver departed ride (200)');
    await sleep(300);
    assert(sRidM.events.departed.some((e) => e.rideId === rScoreExpLow.id), 'Rider received ride_departed socket event');
    const chatAfterDepart = await apiReq('POST', `/chat/${rScoreExpLow.id}/messages`, drvMaleLow.token, {
      receiver_id: riderMale.id,
      content: 'On the way'
    });
    assert(chatAfterDepart.status === 403, 'Pre-departure chat closes after departure (403)');

    const arrRes = await apiReq('PATCH', `/requests/${reqIds[rScoreExpLow.id]}/arrived`, drvMaleLow.token);
    assert(arrRes.status === 200 && Boolean(arrRes.json?.data?.arrived_at), 'Driver marked arrival (200)');
    await sleep(300);
    assert(sRidM.events.arrived.some((e) => e.rideId === rScoreExpLow.id), 'Rider received driver_arrived socket event');

    const badUpi = await apiReq('PATCH', '/users/me', drvMaleLow.token, { upi_id: 'invalid-upi' });
    assert(badUpi.status === 400, 'Invalid UPI ID format rejected (400)');
    const goodUpi = await apiReq('PATCH', '/users/me', drvMaleLow.token, { upi_id: 'drvlow@okicici' });
    assert(goodUpi.status === 200 && goodUpi.json?.data?.user?.upi_id === 'drvlow@okicici', 'Valid driver UPI ID saved (200)');

    const preRate = await apiReq('POST', '/ratings', riderMale.token, {
      ride_id: rScoreExpLow.id,
      ratee_id: drvMaleLow.id,
      stars: 5
    });
    assert(preRate.status === 400, 'Rating blocked before ride completion (400)');

    const compRes = await apiReq('PATCH', `/rides/${rScoreExpLow.id}/complete`, drvMaleLow.token);
    assert(compRes.status === 200, 'Driver completed ride (200)');
    assert(
      compRes.json?.data?.payment?.upi_uri?.includes('pa=drvlow%40okicici') &&
      compRes.json?.data?.payment?.upi_uri?.includes('am=150.00'),
      'Completion response includes valid UPI deep-link URI for ₹150.00'
    );
    await sleep(300);
    const completedEvt = sRidM.events.completed.find((e) => e.rideId === rScoreExpLow.id);
    assert(Boolean(completedEvt) && Boolean(completedEvt?.payment?.upi_uri), 'Rider received ride_completed socket event with UPI settlement payload');
    const finalMine = await apiReq('GET', '/requests/mine', riderMale.token);
    const finalRow = finalMine.json.data.requests.find((r) => r.id === reqIds[rScoreExpLow.id]);
    assert(finalRow?.ride?.status === 'completed' && Boolean(finalRow?.arrived_at), 'Rider /requests/mine reflects completed status and arrival timestamp');

    console.log('\n\x1b[36m[SCENARIO G] M6 Settlement Endpoint, Mutual Ratings & Composite Rating\x1b[0m');
    const settRider = await apiReq('GET', `/rides/${rScoreExpLow.id}/settlement`, riderMale.token);
    assert(
      settRider.status === 200 &&
      settRider.json?.data?.payment?.driver_upi_id === 'drvlow@okicici' &&
      settRider.json?.data?.my_rating_for_driver === null,
      'Accepted rider can load /rides/:id/settlement with driver UPI details'
    );
    const settStranger = await apiReq('GET', `/rides/${rScoreExpLow.id}/settlement`, riderFem.token);
    assert(settStranger.status === 403, 'Non-participant blocked from /rides/:id/settlement (403)');

    const selfRate = await apiReq('POST', '/ratings', riderMale.token, { ride_id: rScoreExpLow.id, ratee_id: riderMale.id, stars: 5 });
    assert(selfRate.status === 400, 'Self-rating rejected (400)');
    const badStars = await apiReq('POST', '/ratings', riderMale.token, { ride_id: rScoreExpLow.id, ratee_id: drvMaleLow.id, stars: 6 });
    assert(badStars.status === 400, 'Out-of-range stars (6) rejected (400)');
    const strangerRate = await apiReq('POST', '/ratings', riderFem.token, { ride_id: rScoreExpLow.id, ratee_id: drvMaleLow.id, stars: 1 });
    assert(strangerRate.status === 403, 'Non-participant blocked from rating ride (403)');

    const rateDrv = await apiReq('POST', '/ratings', riderMale.token, {
      ride_id: rScoreExpLow.id,
      ratee_id: drvMaleLow.id,
      stars: 4,
      comment: 'Smooth ride on time'
    });
    assert(rateDrv.status === 201 && rateDrv.json?.data?.composite_rating === 4.0, `Rider rated driver 4★ -> composite_rating updated to ${rateDrv.json?.data?.composite_rating}`);
    await sleep(300);
    assert(sDrvLow.events.notifs.some((n) => n.title.includes('4★ rating')), 'Driver received real-time rating notification');

    const dupRate = await apiReq('POST', '/ratings', riderMale.token, {
      ride_id: rScoreExpLow.id,
      ratee_id: drvMaleLow.id,
      stars: 5
    });
    assert(dupRate.status === 409, 'Duplicate rating for same ride/pair rejected (409)');

    const rateRid = await apiReq('POST', '/ratings', drvMaleLow.token, {
      ride_id: rScoreExpLow.id,
      ratee_id: riderMale.id,
      stars: 5,
      comment: 'Punctual at pickup'
    });
    assert(rateRid.status === 201 && rateRid.json?.data?.composite_rating === 5.0, 'Driver rated accepted rider 5★ -> composite_rating 5.0');

    const pubDrvRatings = await apiReq('GET', `/ratings/user/${drvMaleLow.id}`, riderFem.token);
    assert(
      pubDrvRatings.status === 200 &&
      pubDrvRatings.json?.data?.user?.completed_rides_count >= 1 &&
      pubDrvRatings.json?.data?.user?.composite_rating === 4.0 &&
      pubDrvRatings.json?.data?.ratings?.length === 1,
      'GET /ratings/user/:id reflects updated decimal score, completed_rides_count, and public review'
    );

    const cancelRes = await apiReq('PATCH', `/rides/${rScorePaidMid.id}/cancel`, drvMaleMid.token);
    assert(cancelRes.status === 200, 'Driver cancelled posted ride (200)');
    await sleep(300);
    assert(sRidF.events.cancelled.some((e) => e.rideId === rScorePaidMid.id), 'Affected rider received ride_cancelled socket event');
    assert(sRidF.events.notifs.some((n) => n.title === 'Ride cancelled by driver'), 'Affected rider received persisted cancellation notification');

    const searchAfterCancel = await searchRides(riderFem.token, { place: clockPlace, detourMeters: 1500, flexibleTime: true });
    assert(!searchAfterCancel.json.data.results.some((r) => r.id === rScorePaidMid.id), 'Cancelled ride no longer appears in rider search');

    const femMineAfterCancel = await apiReq('GET', '/requests/mine', riderFem.token);
    assert(femMineAfterCancel.json.data.requests.find((r) => r.id === newRiderOnFull.json.data.id)?.status === 'cancelled_by_driver', 'Rider /requests/mine shows cancelled_by_driver');

    console.log('\n\x1b[36m[SCENARIO H] Post-Completion Unlock & Notification Clear/Clear-All\x1b[0m');
    const unlockAfterComplete = await postRide(drvMaleLow.token, { vehicleId: vLow.id, direction: 'to_campus', place: rispana, hoursAhead: 5, seats: 1, price: 25 });
    assert(unlockAfterComplete.status === 201, 'Driver can offer a new ride after completing previous active ride (201)');

    const unlockAfterCancel = await postRide(drvMaleMid.token, { vehicleId: vMid.id, direction: 'to_campus', place: majraPlace, hoursAhead: 6, seats: 2, price: 30 });
    assert(unlockAfterCancel.status === 201, 'Driver can offer a new ride after cancelling previous active ride (201)');

    const listNotifsBefore = await apiReq('GET', '/notifications', riderMale.token);
    const notifList = listNotifsBefore.json?.data?.notifications || [];
    assert(notifList.length >= 2, `Rider inbox contains persisted notifications (${notifList.length})`);

    const badDel = await apiReq('DELETE', '/notifications/not-a-uuid', riderMale.token);
    assert(badDel.status === 400, 'Clearing invalid notification UUID rejected (400)');

    const delOne = await apiReq('DELETE', `/notifications/${notifList[0].id}`, riderMale.token);
    assert(delOne.status === 200, 'Single notification cleared via DELETE /notifications/:id (200)');

    const afterOne = await apiReq('GET', '/notifications', riderMale.token);
    assert(!afterOne.json.data.notifications.some((n) => n.id === notifList[0].id), 'Cleared notification no longer appears in GET /notifications');

    const delAll = await apiReq('DELETE', '/notifications', riderMale.token);
    assert(delAll.status === 200, 'All notifications cleared via DELETE /notifications (200)');

    const afterAll = await apiReq('GET', '/notifications', riderMale.token);
    assert(afterAll.json.data.notifications.length === 0, 'Notification inbox is empty after Clear All');

    console.log('\n\x1b[36m[SCENARIO I] Admin Verification Queue & Role Guard\x1b[0m');
    const adminUser = await createUser({ label: 'AdminUser', gender: 'male', role: 'admin', verificationStatus: 'verified' });
    const pendStudent = await createUser({ label: 'PendStud', gender: 'female', role: 'student', verificationStatus: 'pending' });
    const sPend = await connectSocket(pendStudent.token);

    const nonAdminQueue = await apiReq('GET', '/admin/verifications/pending', riderMale.token);
    assert(nonAdminQueue.status === 403, 'Non-admin student blocked from /admin/verifications/pending (403)');
    const nonAdminIncidents = await apiReq('GET', '/admin/incidents', riderMale.token);
    assert(nonAdminIncidents.status === 403, 'Non-admin student blocked from /admin/incidents (403)');

    const pendingReqAttempt = await apiReq('POST', '/requests', pendStudent.token, { ride_id: rFuture96h.id });
    assert(pendingReqAttempt.status === 403, 'Unverified pending student blocked from requesting rides (403)');

    const admList = await apiReq('GET', '/admin/verifications/pending?status=pending', adminUser.token);
    assert(
      admList.status === 200 && admList.json?.data?.users?.some((u) => u.id === pendStudent.id),
      'Admin sees pending student in GET /admin/verifications/pending'
    );
    const admDetail = await apiReq('GET', `/admin/verifications/${pendStudent.id}`, adminUser.token);
    assert(admDetail.status === 200 && admDetail.json?.data?.user?.id === pendStudent.id, 'Admin retrieves student detail view');

    const admReject = await apiReq('PATCH', `/admin/verifications/${pendStudent.id}/reject`, adminUser.token, { reason: 'ID image blurry' });
    assert(admReject.status === 200 && admReject.json?.data?.user?.verification_status === 'rejected', 'Admin rejected student ID verification (200)');
    await sleep(300);
    assert(sPend.events.verifUpdated.some((e) => e.verification_status === 'rejected'), 'Student received live rejection socket update');
    assert(sPend.events.notifs.some((n) => n.title.includes('Rejected')), 'Student received rejection notification with reason');

    const admApprove = await apiReq('PATCH', `/admin/verifications/${pendStudent.id}/approve`, adminUser.token, {});
    assert(admApprove.status === 200 && admApprove.json?.data?.user?.verification_status === 'verified', 'Admin approved student ID verification (200)');
    await sleep(300);
    assert(sPend.events.verifUpdated.some((e) => e.verification_status === 'verified'), 'Student received live verification approval socket update');
    assert(sPend.events.notifs.some((n) => n.title.includes('Verified')), 'Student received approval notification');

    const [admInc, admUsers] = await Promise.all([
      apiReq('GET', '/admin/incidents', adminUser.token),
      apiReq('GET', `/admin/users?q=${encodeURIComponent(pendStudent.email)}`, adminUser.token)
    ]);
    assert(admInc.status === 200 && Array.isArray(admInc.json?.data?.incidents), 'Admin loads /admin/incidents (200)');
    assert(admUsers.status === 200 && admUsers.json?.data?.users?.some((u) => u.id === pendStudent.id), 'Admin searches /admin/users (200)');

    console.log('\n\x1b[36m[SCENARIO J] Account & Password Recovery\x1b[0m');
    const recMatch = await apiReq('POST', '/auth/recover-email', null, {
      student_id_number: `${RUN_TAG}_RiderMale`,
      phone_number: '9876543210'
    });
    assert(
      recMatch.status === 200 &&
      recMatch.json?.data?.masked_email?.endsWith('@gehu.ac.in') &&
      recMatch.json?.data?.masked_email?.includes('*') &&
      recMatch.json?.data?.masked_email !== riderMale.email,
      `Student ID + phone returns safely masked email hint (${recMatch.json?.data?.masked_email})`
    );

    const recWrongPhone = await apiReq('POST', '/auth/recover-email', null, {
      student_id_number: `${RUN_TAG}_RiderMale`,
      phone_number: '9999900000'
    });
    assert(recWrongPhone.status === 404, 'Mismatched Student ID + phone is rejected (404)');

    const badResetDomain = await apiReq('POST', '/auth/forgot-password', null, {
      email: 'student@gmail.com'
    });
    assert(badResetDomain.status === 400, 'Forgot-password rejects non-@gehu.ac.in domain (400)');

    const validResetReq = await apiReq('POST', '/auth/forgot-password', null, {
      email: riderMale.email
    });
    assert([200, 429].includes(validResetReq.status), `Forgot-password endpoint accepts @gehu.ac.in request (status ${validResetReq.status})`);

  } finally {
    console.log('\n\x1b[36m[CLEANUP] Removing deep test fixtures...\x1b[0m');
    await cleanup();
  }

  console.log('\n======================================================');
  console.log(`   DEEP E2E TOTAL: ${passed + failed}`);
  console.log(`   PASSED:         \x1b[32m${passed}\x1b[0m`);
  console.log(`   FAILED:         ${failed > 0 ? `\x1b[31m${failed}\x1b[0m` : '\x1b[32m0\x1b[0m'}`);
  console.log('======================================================\n');
  process.exit(failed > 0 ? 1 : 0);
}

run().catch(async (err) => {
  console.error('Fatal deep test error:', err);
  await cleanup();
  process.exit(1);
});
