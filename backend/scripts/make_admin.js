import { supabaseAdmin } from '../src/config/supabase.js';

const email = String(process.argv[2] || '').trim().toLowerCase();

if (!email) {
  console.error('Usage: node scripts/make_admin.js <email@gehu.ac.in>');
  process.exit(1);
}

const { data, error } = await supabaseAdmin
  .from('users')
  .update({
    role: 'admin',
    verification_status: 'verified',
    updated_at: new Date().toISOString()
  })
  .eq('email', email)
  .is('deleted_at', null)
  .select('id, name, email, role, verification_status')
  .maybeSingle();

if (error) {
  console.error('Database error:', error.message);
  process.exit(1);
}

if (!data) {
  console.error(`No user found with email "${email}". Sign up first on http://localhost:5173/`);
  process.exit(1);
}

console.log('Promoted to admin successfully:', data);
process.exit(0);
