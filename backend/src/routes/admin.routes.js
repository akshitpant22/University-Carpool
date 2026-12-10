import express from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { verifyAuth, requireAdmin } from '../middleware/auth.js';
import { getIO } from '../config/socket.js';
import { createAndEmitNotification } from '../services/notification.service.js';

const router = express.Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIGNED_URL_EXPIRY_SECONDS = 300;

router.use(verifyAuth, requireAdmin);

async function createIdCardSignedUrl(storagePath) {
  if (!storagePath) return null;
  if (/^https?:\/\//i.test(storagePath)) return storagePath;

  for (const bucket of ['id_cards', 'id-cards']) {
    const { data, error } = await supabaseAdmin.storage
      .from(bucket)
      .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_SECONDS);
    if (!error && data?.signedUrl) {
      return data.signedUrl;
    }
  }
  return null;
}

router.get('/verifications/pending', async (req, res) => {
  try {
    const statusFilter = String(req.query.status || 'pending').toLowerCase();

    let query = supabaseAdmin
      .from('users')
      .select(`
        id,
        name,
        email,
        student_id_number,
        branch,
        course,
        year,
        semester,
        gender,
        phone_number,
        role,
        verification_status,
        id_card_image_url,
        dl_number,
        composite_rating,
        completed_rides_count,
        no_show_count,
        late_cancellation_count,
        created_at,
        updated_at
      `)
      .is('deleted_at', null)
      .order('created_at', { ascending: true });

    if (['pending', 'verified', 'rejected'].includes(statusFilter)) {
      query = query.eq('verification_status', statusFilter);
    }

    const [
      { data: users, error },
      { count: pendingCount },
      { count: verifiedCount },
      { count: rejectedCount },
      { count: incidentsCount }
    ] = await Promise.all([
      query.limit(100),
      supabaseAdmin.from('users').select('id', { count: 'exact', head: true }).is('deleted_at', null).eq('verification_status', 'pending'),
      supabaseAdmin.from('users').select('id', { count: 'exact', head: true }).is('deleted_at', null).eq('verification_status', 'verified'),
      supabaseAdmin.from('users').select('id', { count: 'exact', head: true }).is('deleted_at', null).eq('verification_status', 'rejected'),
      supabaseAdmin.from('incident_logs').select('id', { count: 'exact', head: true })
    ]);

    if (error) throw error;

    return res.status(200).json({
      success: true,
      data: {
        users: users || [],
        summary: {
          pending_count: pendingCount || 0,
          verified_count: verifiedCount || 0,
          rejected_count: rejectedCount || 0,
          incidents_count: incidentsCount || 0
        }
      }
    });
  } catch (err) {
    console.error('[GET /admin/verifications/pending] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'ADMIN_FETCH_FAILED', message: err.message || 'Failed to load verification queue.' }
    });
  }
});

router.get('/verifications/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_ID', message: 'Invalid user ID format.' }
      });
    }

    const { data: user, error } = await supabaseAdmin
      .from('users')
      .select(`
        id,
        name,
        email,
        student_id_number,
        branch,
        course,
        year,
        semester,
        gender,
        phone_number,
        parent_contact_number,
        role,
        verification_status,
        id_card_image_url,
        dl_number,
        composite_rating,
        completed_rides_count,
        no_show_count,
        late_cancellation_count,
        created_at,
        updated_at
      `)
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) throw error;
    if (!user) {
      return res.status(404).json({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found.' }
      });
    }

    const signedUrl = await createIdCardSignedUrl(user.id_card_image_url);

    return res.status(200).json({
      success: true,
      data: {
        user,
        signed_id_card_url: signedUrl,
        signed_expires_in_seconds: signedUrl ? SIGNED_URL_EXPIRY_SECONDS : null
      }
    });
  } catch (err) {
    console.error('[GET /admin/verifications/:id] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'ADMIN_DETAIL_FAILED', message: err.message || 'Failed to load verification detail.' }
    });
  }
});

router.patch('/verifications/:id/approve', async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_ID', message: 'Invalid user ID format.' }
      });
    }

    const { data: updatedUser, error } = await supabaseAdmin
      .from('users')
      .update({
        verification_status: 'verified',
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .is('deleted_at', null)
      .select('id, name, email, verification_status, student_id_number')
      .maybeSingle();

    if (error) throw error;
    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found.' }
      });
    }

    try {
      await createAndEmitNotification({
        userId: id,
        type: 'general',
        title: 'Student ID Verified',
        body: 'Your GEHU Student ID has been approved! You can now offer rides and request seats across campus corridors.'
      });
      getIO().to(`user_${id}`).emit('verification_updated', {
        verification_status: 'verified'
      });
    } catch (notifyErr) {
      console.error('[Admin Approve] Notification error:', notifyErr.message);
    }

    return res.status(200).json({
      success: true,
      data: {
        user: updatedUser,
        message: `${updatedUser.name} has been verified.`
      }
    });
  } catch (err) {
    console.error('[PATCH /admin/verifications/:id/approve] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'APPROVE_FAILED', message: err.message || 'Failed to approve user.' }
    });
  }
});

router.patch('/verifications/:id/reject', async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_ID', message: 'Invalid user ID format.' }
      });
    }

    const reason = String(req.body?.reason || '').trim().slice(0, 300);

    const { data: updatedUser, error } = await supabaseAdmin
      .from('users')
      .update({
        verification_status: 'rejected',
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .is('deleted_at', null)
      .select('id, name, email, verification_status, student_id_number')
      .maybeSingle();

    if (error) throw error;
    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found.' }
      });
    }

    try {
      await createAndEmitNotification({
        userId: id,
        type: 'general',
        title: 'Student ID Verification Rejected',
        body: reason
          ? `Your Student ID was declined: ${reason}. Please re-upload a clear photo of your GEHU ID card.`
          : 'Your Student ID photo could not be verified. Please re-upload a clear photo of your GEHU ID card.'
      });
      getIO().to(`user_${id}`).emit('verification_updated', {
        verification_status: 'rejected',
        reason: reason || null
      });
    } catch (notifyErr) {
      console.error('[Admin Reject] Notification error:', notifyErr.message);
    }

    return res.status(200).json({
      success: true,
      data: {
        user: updatedUser,
        reason: reason || null,
        message: `${updatedUser.name}'s ID verification was rejected.`
      }
    });
  } catch (err) {
    console.error('[PATCH /admin/verifications/:id/reject] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'REJECT_FAILED', message: err.message || 'Failed to reject user.' }
    });
  }
});

router.get('/incidents', async (req, res) => {
  try {
    const { data: logs, error } = await supabaseAdmin
      .from('incident_logs')
      .select(`
        id,
        ride_id,
        user_id,
        incident_type,
        stage,
        notes,
        created_at
      `)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) throw error;

    const list = logs || [];
    const userIds = [...new Set(list.map((l) => l.user_id).filter(Boolean))];
    const rideIds = [...new Set(list.map((l) => l.ride_id).filter(Boolean))];

    const [usersRes, ridesRes] = await Promise.all([
      userIds.length
        ? supabaseAdmin.from('users').select('id, name, email, student_id_number').in('id', userIds)
        : Promise.resolve({ data: [] }),
      rideIds.length
        ? supabaseAdmin.from('rides').select('id, origin_address_text, departure_time').in('id', rideIds)
        : Promise.resolve({ data: [] })
    ]);

    const userMap = Object.fromEntries((usersRes.data || []).map((u) => [u.id, u]));
    const rideMap = Object.fromEntries((ridesRes.data || []).map((r) => [r.id, r]));

    const incidents = list.map((l) => ({
      ...l,
      user: userMap[l.user_id] || null,
      ride: rideMap[l.ride_id] || null
    }));

    return res.status(200).json({
      success: true,
      data: { incidents }
    });
  } catch (err) {
    console.error('[GET /admin/incidents] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'INCIDENTS_FETCH_FAILED', message: err.message || 'Failed to load incident logs.' }
    });
  }
});

router.get('/users', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();

    const { data: users, error } = await supabaseAdmin
      .from('users')
      .select(`
        id,
        name,
        email,
        student_id_number,
        branch,
        course,
        year,
        role,
        verification_status,
        composite_rating,
        completed_rides_count,
        no_show_count,
        late_cancellation_count,
        created_at
      `)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(150);

    if (error) throw error;

    const filtered = q
      ? (users || []).filter((u) =>
          [u.name, u.email, u.student_id_number, u.branch, u.course]
            .filter(Boolean)
            .some((field) => String(field).toLowerCase().includes(q))
        )
      : (users || []);

    return res.status(200).json({
      success: true,
      data: { users: filtered }
    });
  } catch (err) {
    console.error('[GET /admin/users] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'USERS_FETCH_FAILED', message: err.message || 'Failed to load users.' }
    });
  }
});

export default router;
