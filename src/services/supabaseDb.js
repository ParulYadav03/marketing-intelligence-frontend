import { isSupabaseConfigured, supabase } from './supabase';

const USER_ID_DEFAULT = 'demo-user';

function ensureSupabase() {
  if (!isSupabaseConfigured || !supabase) {
    const err = new Error(
      'Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars',
    );
    err.code = 'SUPABASE_NOT_CONFIGURED';
    throw err;
  }
}

export function getSupabaseConfigError() {
  if (isSupabaseConfigured) return null;
  return 'Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars';
}

export async function saveUploadedFileToDb({
  userId = USER_ID_DEFAULT,
  fileName,
  fileSize,
  fileType,
  content,
}) {
  ensureSupabase();
  const { data, error } = await supabase
    .from('uploaded_files')
    .insert({
      user_id: userId,
      file_name: fileName,
      file_size: fileSize ?? null,
      file_type: fileType ?? null,
      file_content: content ?? null,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getLatestUploadedFileFromDb(userId = USER_ID_DEFAULT) {
  ensureSupabase();
  const { data, error } = await supabase
    .from('uploaded_files')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function saveAnalysisToDb({
  userId = USER_ID_DEFAULT,
  fileName,
  summary,
  insights,
  recommendations,
  rawResponse,
}) {
  ensureSupabase();
  const basePayload = {
    user_id: userId,
    file_name: fileName ?? null,
    summary: summary ?? null,
    insights: insights ?? null,
    recommendations: recommendations ?? null,
  };

  const payloadWithRaw = { ...basePayload, raw_response: rawResponse ?? null };

  let { data, error } = await supabase
    .from('analyses')
    .insert(payloadWithRaw)
    .select()
    .single();

  // Tolerate missing raw_response column on older DB schemas.
  if (error && String(error.message || '').toLowerCase().includes('raw_response')) {
    console.warn('analyses.raw_response missing; retrying insert without raw_response.');
    ({ data, error } = await supabase.from('analyses').insert(basePayload).select().single());
  }

  if (error) throw error;
  return data;
}

export async function getLatestAnalysisFromDb(userId = USER_ID_DEFAULT) {
  ensureSupabase();
  const { data, error } = await supabase
    .from('analyses')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function getAppliedRecommendationIdsFromDb(userId = USER_ID_DEFAULT) {
  ensureSupabase();
  const { data, error } = await supabase
    .from('recommendations_state')
    .select('recommendation_id, status')
    .eq('user_id', userId)
    .eq('status', 'applied');

  if (error) throw error;
  return (data || []).map((row) => String(row.recommendation_id)).filter(Boolean);
}

export async function saveRecommendationStateToDb({
  userId = USER_ID_DEFAULT,
  recommendationId,
  status = 'applied',
  recommendation = null,
}) {
  ensureSupabase();
  const payload = {
    user_id: userId,
    recommendation_id: String(recommendationId),
    status,
    recommendation,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('recommendations_state')
    .upsert(payload, { onConflict: 'user_id,recommendation_id' })
    .select()
    .single();

  if (error) throw error;
  return data;
}
