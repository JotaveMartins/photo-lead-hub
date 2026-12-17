import { createClient } from 'npm:@supabase/supabase-js@2';
import { addSlide, apiKeyValid, createImport, ImportError } from './logic.ts';

const corsHeaders = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-api-key' };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

/**
 * POST com x-api-key (CRM_API_KEY ou CRM_API_KEY_N8N).
 * acao "criar": { email, projeto, legenda } -> { project_id, carousel_id }
 * acao "lamina": { carousel_id, ordem, imagem_base64, nome? } -> { slide_id, photo_id }
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);
  const auth = req.headers.get('Authorization') ?? '';
  const provided = req.headers.get('x-api-key') || (auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '');
  if (!apiKeyValid(provided, [Deno.env.get('CRM_API_KEY'), Deno.env.get('CRM_API_KEY_N8N')])) return json({ error: 'Não autorizado' }, 401);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
  try {
    if (body.acao === 'criar') return json({ ok: true, ...(await createImport(admin as any, body as any)) });
    if (body.acao === 'lamina') return json({ ok: true, ...(await addSlide(admin as any, body as any)) });
    return json({ error: 'Campo "acao" deve ser "criar" ou "lamina"' }, 400);
  } catch (err) {
    if (err instanceof ImportError) return json({ error: err.message }, err.status);
    console.error('studio-import-carousel failed', err instanceof Error ? err.message : 'erro');
    return json({ error: 'Falha ao importar' }, 500);
  }
});
