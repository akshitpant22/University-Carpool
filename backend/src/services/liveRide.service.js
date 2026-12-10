const activeRides = new Map();
const stoppedRides = new Map();

const STOPPED_TTL_MS = 60 * 60 * 1000;

function pruneStopped() {
  const cutoff = Date.now() - STOPPED_TTL_MS;
  for (const [id, at] of stoppedRides) {
    if (at < cutoff) stoppedRides.delete(id);
  }
}

export function activateRide(rideId, driverId) {
  stoppedRides.delete(rideId);
  const existing = activeRides.get(rideId);
  activeRides.set(rideId, {
    driverId,
    lastLocation: existing?.lastLocation || null,
    lastEmitAt: 0
  });
}

export function restoreRide(rideId, driverId) {
  if (stoppedRides.has(rideId)) return false;
  activeRides.set(rideId, { driverId, lastLocation: null, lastEmitAt: 0 });
  return true;
}

export function deactivateRide(rideId) {
  activeRides.delete(rideId);
  stoppedRides.set(rideId, Date.now());
  pruneStopped();
}

export function isRideStopped(rideId) {
  return stoppedRides.has(rideId);
}

export function getActiveRide(rideId) {
  return activeRides.get(rideId) || null;
}
