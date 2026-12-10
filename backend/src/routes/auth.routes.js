import express from 'express';
import rateLimit from 'express-rate-limit';
import { supabaseAdmin, createAuthClient } from '../config/supabase.js';

const router = express.Router();

const recoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many recovery attempts. Please wait a few minutes and try again.' }
  }
});

function maskEmail(email) {
  const [local = '', domain = 'gehu.ac.in'] = String(email || '').split('@');
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  const visibleStart = local.slice(0, 2);
  const visibleEnd = local.length > 4 ? local.slice(-1) : '';
  return `${visibleStart}${'*'.repeat(Math.max(3, local.length - 3))}${visibleEnd}@${domain}`;
}

function lastTenDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

router.post('/signup', async (req, res) => {
  try {
    const {
      email,
      password,
      name,
      gender,
      student_id_number,
      branch,
      course,
      year,
      semester,
      phone_number,
      parent_contact_number,
      upi_id
    } = req.body;

    if (!email || !password || !name || !student_id_number || !gender) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Name, gender,email, password, and Student ID are required.' }
      });
    }

    const emailParts = email.toLowerCase().trim().split('@');
    if (emailParts.length !== 2) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_EMAIL', message: 'Invalid email address format.' }
      });
    }
    const domain = emailParts[1];

    let { data: university, error: uniError } = await supabaseAdmin
      .from('universities')
      .select('id, name, email_domain')
      .eq('email_domain', domain)
      .single();

    if (uniError && uniError.message?.includes('fetch failed')) {
      return res.status(500).json({
        success: false,
        error: {
          code: 'DB_CONNECTION_ERROR',
          message: 'Backend cannot connect to Supabase. Please ensure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env are filled and saved.'
        }
      });
    }

    if (!university && domain === 'gehu.ac.in') {
      const { data: seededUni, error: seedError } = await supabaseAdmin
        .from('universities')
        .insert({
          id: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
          name: 'Graphic Era Hill University, Dehradun',
          email_domain: 'gehu.ac.in'
        })
        .select('*')
        .single();

      if (seededUni) {
        university = seededUni;
      } else if (seedError) {
        console.warn('[Signup] Auto-seed error:', seedError);
      }
    }

    if (!university) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED_DOMAIN',
          message: `Registration is restricted to verified university domains (e.g. @gehu.ac.in). Domain '@${domain}' is not registered.`
        }
      });
    }

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: email.toLowerCase().trim(),
      password,
      email_confirm: true,
      user_metadata: { name, gender, student_id_number }
    });

    if (authError) {
      return res.status(400).json({
        success: false,
        error: { code: 'AUTH_ERROR', message: authError.message }
      });
    }

    const userId = authData.user.id;

    const { data: newUser, error: profileError } = await supabaseAdmin
      .from('users')
      .insert({
        id: userId,
        university_id: university.id,
        name: name.trim(),
        gender: gender.trim().toLowerCase(),
        email: email.toLowerCase().trim(),
        student_id_number: student_id_number.trim(),
        branch: branch || null,
        course: course || null,
        year: year ? parseInt(year, 10) : null,
        semester: semester ? parseInt(semester, 10) : null,
        phone_number: phone_number || null,
        parent_contact_number: parent_contact_number || null,
        upi_id: upi_id || null,
        role: 'student',
        verification_status: 'pending'
      })
      .select('*')
      .single();

    if (profileError) {
      console.error('[Signup] Error inserting user profile:', profileError);
      await supabaseAdmin.auth.admin.deleteUser(userId);
      return res.status(500).json({
        success: false,
        error: { code: 'DB_ERROR', message: 'Failed to create student profile record: ' + profileError.message }
      });
    }

    return res.status(201).json({
      success: true,
      data: {
        user: newUser,
        university: { id: university.id, name: university.name },
        message: 'Account created successfully. Please upload your student ID card for verification.'
      }
    });
  } catch (err) {
    console.error('[Signup] Unexpected error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: err.message || 'Internal server error during registration.' }
    });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_CREDENTIALS', message: 'Email and password are required.' }
      });
    }

    const { data, error } = await createAuthClient().auth.signInWithPassword({
      email: email.toLowerCase().trim(),
      password
    });

    if (error) {
      return res.status(401).json({
        success: false,
        error: { code: 'AUTH_FAILED', message: error.message }
      });
    }

    const { data: profile } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('id', data.user.id)
      .single();

    return res.status(200).json({
      success: true,
      data: {
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
          expires_in: data.session.expires_in
        },
        user: profile || data.user
      }
    });
  } catch (err) {
    console.error('[Login] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Authentication service unavailable.' }
    });
  }
});

router.post('/forgot-password', recoveryLimiter, async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const redirectTo = String(req.body?.redirect_to || process.env.CLIENT_URL || 'http://localhost:5173').trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_EMAIL', message: 'Please enter your @gehu.ac.in email address.' }
      });
    }

    const domain = cleanEmail.split('@')[1];
    if (domain !== 'gehu.ac.in') {
      return res.status(400).json({
        success: false,
        error: { code: 'UNAUTHORIZED_DOMAIN', message: 'Only @gehu.ac.in institutional emails are supported.' }
      });
    }

    const { error } = await createAuthClient().auth.resetPasswordForEmail(cleanEmail, {
      redirectTo
    });

    if (error) {
      console.warn('[Forgot Password] Supabase reset notice:', error.message);
      const lowerMsg = error.message?.toLowerCase() || '';
      if (error.status === 429 || lowerMsg.includes('rate limit') || lowerMsg.includes('only request this after')) {
        return res.status(429).json({
          success: false,
          error: { code: 'EMAIL_RATE_LIMIT', message: error.message || 'Too many reset emails requested. Please wait a minute before trying again.' }
        });
      }
      return res.status(502).json({
        success: false,
        error: { code: 'RESET_DELIVERY_ERROR', message: `Email reset could not be dispatched (${error.message}).` }
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        message: `If an account exists for ${cleanEmail}, a password reset link has been sent to your inbox.`
      }
    });
  } catch (err) {
    console.error('[Forgot Password] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Unable to initiate password reset.' }
    });
  }
});

router.post('/recover-email', recoveryLimiter, async (req, res) => {
  try {
    const studentId = String(req.body?.student_id_number || '').trim();
    const phoneInput = lastTenDigits(req.body?.phone_number);
    const sendReset = Boolean(req.body?.send_reset);
    const redirectTo = String(req.body?.redirect_to || process.env.CLIENT_URL || 'http://localhost:5173').trim();

    if (!studentId || phoneInput.length < 10) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Please provide both your GEHU Student ID number and 10-digit registered phone number.'
        }
      });
    }

    const { data: candidates, error } = await supabaseAdmin
      .from('users')
      .select('id, name, email, student_id_number, phone_number')
      .ilike('student_id_number', studentId)
      .is('deleted_at', null)
      .limit(5);

    if (error) throw error;

    const matched = (candidates || []).find(
      (u) => lastTenDigits(u.phone_number) === phoneInput
    );

    if (!matched) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'No student account matched that Student ID and phone number combination.'
        }
      });
    }

    let resetSent = false;
    if (sendReset && matched.email) {
      const { error: resetErr } = await createAuthClient().auth.resetPasswordForEmail(matched.email, {
        redirectTo
      });
      if (!resetErr) resetSent = true;
    }

    return res.status(200).json({
      success: true,
      data: {
        masked_email: maskEmail(matched.email),
        first_name: matched.name ? matched.name.split(' ')[0] : 'Student',
        reset_sent: resetSent,
        message: resetSent
          ? `Found your account (${maskEmail(matched.email)}) and sent a password reset link.`
          : `Found your registered account: ${maskEmail(matched.email)}`
      }
    });
  } catch (err) {
    console.error('[Recover Email] Error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Unable to look up account details.' }
    });
  }
});

export default router;
