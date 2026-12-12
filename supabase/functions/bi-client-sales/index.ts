// Vendas (leads em Fechado Ganho) por conta de anúncio, para o BI Avanzo guardar o faturamento de cada cliente.
// Chamada servidor a servidor pelo BI com x-api-key (CRM_API_KEY), no mesmo padrão de bi-whatsapp-leads.
// Não devolve nome nem telefone do lead.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { isWon, toBiSale, type BiSale, type SaleLead } from '../_shared/bi-sales.ts'

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } })
const DATE = /^\d{4}-\d{2}-\d{2}$/
const validDate = (s: string) => DATE.test(s) && new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s
const MAX_SALES = 20000

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)
  const expected = Deno.env.get('CRM_API_KEY')
  if (!expected) return json({ error: 'API key não configurada' }, 500)
  if (req.headers.get('x-api-key') !== expected) return json({ error: 'Não autorizado' }, 401)

  let body: any
  try { body = await req.json() } catch { return json({ error: 'JSON inválido' }, 400) }
  const { accounts, from, to } = body ?? {}
  if (!Array.isArray(accounts) || accounts.length > 1000 || !accounts.every((a) => typeof a === 'string' && a.length <= 64))
    return json({ error: 'accounts inválido' }, 400)
  if (typeof from !== 'string' || typeof to !== 'string' || !validDate(from) || !validDate(to) || from > to)
    return json({ error: 'from/to inválidos' }, 400)

  const norm = (s: string) => s.trim().replace(/^act_/i, '')
  const wanted = [...new Set(accounts.map(norm).filter(Boolean))]
  const result: Record<string, { in_crm: boolean; mapping_ambiguous?: boolean; sales: BiSale[] }> = {}
  for (const a of wanted) result[a] = { in_crm: false, sales: [] }
  const response = () => json({ accounts: result, period: { from, to }, timezone: 'America/Sao_Paulo' })
  if (!wanted.length) return response()

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const variants = wanted.flatMap((a) => [a, `act_${a}`])
  const profiles: { user_id: string; meta_ad_account_id: string | null }[] = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.from('profiles').select('user_id, meta_ad_account_id')
      .in('meta_ad_account_id', variants).order('user_id').range(offset, offset + 999)
    if (error) return json({ error: error.message }, 500)
    profiles.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }

  const accountUsers = new Map<string, Set<string>>()
  for (const p of profiles) {
    const acc = norm(String(p.meta_ad_account_id))
    if (!result[acc]) continue
    result[acc].in_crm = true
    accountUsers.set(acc, (accountUsers.get(acc) ?? new Set<string>()).add(p.user_id))
  }
  const userToAcc = new Map<string, string>()
  for (const [acc, users] of accountUsers) {
    // Nunca mistura empresas diferentes no total de um cliente do BI.
    if (users.size === 1) userToAcc.set([...users][0], acc)
    else result[acc].mapping_ambiguous = true
  }
  const userIds = [...userToAcc.keys()]
  if (!userIds.length) return response()

  const { data: stages, error: sErr } = await db.from('pipeline_stages').select('id').in('user_id', userIds).eq('stage_role', 'won')
  if (sErr) return json({ error: sErr.message }, 500)
  const wonStageIds = new Set((stages ?? []).map((s) => s.id as string))

  let total = 0
  for (let offset = 0; ; offset += 1000) {
    const { data: leads, error } = await db.from('leads')
      .select('id, user_id, status, stage_id, valor, data_fechamento, data_entrada_fechado_ganho, origem, interesse')
      .in('user_id', userIds).is('deleted_at', null)
      .or('status.eq."Fechado Ganho",data_entrada_fechado_ganho.not.is.null,data_fechamento.not.is.null')
      .order('id').range(offset, offset + 999)
    if (error) return json({ error: error.message }, 500)
    for (const lead of (leads ?? []) as SaleLead[]) {
      if (!isWon(lead, wonStageIds)) continue
      const sale = toBiSale(lead)
      if (!sale || sale.won_on < from || sale.won_on > to) continue
      result[userToAcc.get(lead.user_id)!].sales.push(sale)
      if (++total > MAX_SALES) return json({ error: 'Período com vendas demais. Use um intervalo menor.' }, 400)
    }
    if (!leads || leads.length < 1000) break
  }
  return response()
})
