import express from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { verifyAuth } from '../middleware/auth.js';

const router = express.Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

router.get('/', verifyAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const unreadOnly = req.query.unread === 'true';

    let query = supabaseAdmin
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (unreadOnly) {
      query = query.eq('is_read', false);
    }

    const { data, error } = await query;

    if (error) throw error;

    return res.status(200).json({
      success: true,
      data: {
        notifications: data || []
      }
    });
  } catch (error) {
    console.error('[GET Notifications]', error);

    return res.status(500).json({
      success: false,
      error: {
        message: error.message || 'Failed to fetch notifications.'
      }
    });
  }
});

router.patch('/read-all', verifyAuth, async (req, res) => {
  try {
    const { error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', req.user.id)
      .eq('is_read', false);

    if (error) throw error;

    return res.status(200).json({
      success: true,
      data: { message: 'All notifications marked as read.' }
    });
  } catch (error) {
    console.error('[PATCH Read All Notifications]', error);
    return res.status(500).json({
      success: false,
      error: { message: error.message || 'Failed to mark notifications as read.' }
    });
  }
});

router.patch('/:id/read', verifyAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid notification id.' }
      });
    }

    const { data, error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('user_id', req.user.id)
      .select('*')
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return res.status(404).json({
        success: false,
        error: { message: 'Notification not found.' }
      });
    }

    return res.status(200).json({
      success: true,
      data: { notification: data }
    });
  } catch (error) {
    console.error('[PATCH Read Notification]', error);
    return res.status(500).json({
      success: false,
      error: { message: error.message || 'Failed to mark notification as read.' }
    });
  }
});

router.delete('/', verifyAuth, async (req, res) => {
  try {
    const { error } = await supabaseAdmin
      .from('notifications')
      .delete()
      .eq('user_id', req.user.id);

    if (error) throw error;

    return res.status(200).json({
      success: true,
      data: { message: 'All notifications cleared.' }
    });
  } catch (error) {
    console.error('[DELETE Clear All Notifications]', error);
    return res.status(500).json({
      success: false,
      error: { message: error.message || 'Failed to clear notifications.' }
    });
  }
});

router.delete('/:id', verifyAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid notification id.' }
      });
    }

    const { data, error } = await supabaseAdmin
      .from('notifications')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return res.status(404).json({
        success: false,
        error: { message: 'Notification not found.' }
      });
    }

    return res.status(200).json({
      success: true,
      data: { id: data.id, message: 'Notification cleared.' }
    });
  } catch (error) {
    console.error('[DELETE Notification]', error);
    return res.status(500).json({
      success: false,
      error: { message: error.message || 'Failed to clear notification.' }
    });
  }
});

export default router;
