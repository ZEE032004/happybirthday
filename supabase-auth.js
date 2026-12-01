import { supabase, isSupabaseConfigured } from './supabase-client.js';

function requireSupabase() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured. Add the project URL and anon key in config.js.');
  }
}

export async function signIn(email) {
  requireSupabase();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin }
  });
  if (error) throw error;
}

export async function signOutUser() {
  requireSupabase();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export function watchAuth(callback) {
  if (!isSupabaseConfigured) {
    callback(null);
    return () => {};
  }
  const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
    const user = session ? session.user : null;
    window.setTimeout(() => callback(user), 0);
  });
  return () => subscription.unsubscribe();
}
