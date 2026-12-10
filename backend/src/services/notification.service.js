import { supabaseAdmin } from '../config/supabase.js';
import { getIO } from '../config/socket.js';

export async function createAndEmitNotification({
  userId,
  type = 'general',
  title,
  body,
  relatedRideId = null
}) {
  const { data: notification, error } = await supabaseAdmin
    .from('notifications')
    .insert({
      user_id: userId,
      type,
      title,
      body,
      related_ride_id: relatedRideId,
      is_read: false
    })
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  try {
    getIO().to(`user_${userId}`).emit('new_notification', notification);
  } catch (socketError) {
    console.error(
      '[Notification] Saved, but live delivery was unavailable:',
      socketError.message
    );
  }

  return notification;
}
