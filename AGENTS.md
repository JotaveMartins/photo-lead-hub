# Project Architecture Rules

- Studio previews must use signed thumbnail URLs and DOM layout composition; reserve original images and canvas rendering for download and publication so editing stays responsive.
- publish-instagram-carousel accepts only a verified user JWT (post owner or admin) or the backend service key sent by run-scheduled-posts for due posts, and claims a post atomically before calling Instagram; never call it with the service key from the frontend, so unauthenticated or duplicate publications stay impossible.
- run-scheduled-posts is triggered only by the managed HTTP schedule and must authenticate with the shared cron-auth helper (private cron secret); never re-add a cron job that calls it with the public key, so outsiders cannot trigger automatic processing.
- OAuth callback Edge Functions (Google Calendar, Instagram) must answer with a 303 redirect to a CRM route on the signed-state origin, never HTML, because the gateway serves function HTML as plain text.
- evolution-webhook must save the message and answer 200 before any media download (background via EdgeRuntime.waitUntil, size caps in _shared/media-limits.ts), and answer 200 for unknown instances, so one heavy file or orphan instance never stalls Evolution's queue.
- whatsapp-watchdog runs every 10 min via the managed HTTP schedule (cron-auth) or an admin JWT; detection/cooldown rules live in _shared/whatsapp-watchdog.ts and state in app_settings key whatsapp_watchdog, and it only restarts sessions (never logout/delete) so it can never force a client to rescan the QR Code; it skips owners without has_active_crm_access so blocked or former clients are never restarted or flagged.
- send-whatsapp-message and ai-reply keep verify_jwt = false but authenticate in code with _shared/caller-auth.ts: only a verified user JWT (account owner or admin) or the backend service key sent by other functions; never call them with the public key, so outsiders cannot send WhatsApp messages or AI replies for any account.
- studio-import-carousel (verify_jwt = false) only accepts the CRM API key, only creates projects in admin accounts (never a client account), only adds slides to carousels it created (IMPORT_MARKER) and never schedules or publishes; review and publication stay in the Studio, so outsiders or a leaked key cannot post on any Instagram.
- manage-evolution loads the instance by id and only acts for its owner or an admin, and always uses the Evolution name stored in the database (instance_key, else name), never the one sent by the browser; a new connection whose name is already used by another connection is refused (name_conflict), so no account can disconnect, delete or share another account's WhatsApp.
- sync-inbox-messages accepts only the managed HTTP schedule (cron-auth), the backend service key, or a user JWT for conversations of an account they own (admin for all_instances); never schedule it with the public key.
- evolution-webhook checks ?secret= against EVOLUTION_WEBHOOK_SECRET (ignored with 200 when wrong; also when missing once EVOLUTION_WEBHOOK_ENFORCE = "true"), maps instances by instance_key before name, and logs payloads without base64 media; webhook_logs keeps 30 days via purge_old_webhook_logs.
- asaas-webhook and autentique-webhook stay closed unless ASAAS_WEBHOOK_TOKEN / AUTENTIQUE_WEBHOOK_TOKEN is set and sent (asaas-access-token header or ?token=), so nobody can mark charges paid or contracts signed.
- Lists that can pass 1,000 rows (leads, conversations, tasks) load with fetchAllRows; conversations load the newest messages first with "Carregar mensagens anteriores", never the oldest 1,000.
- Inbox message search goes through the search_inbox_messages RPC (security definer: account owner with active CRM access or admin, accent-insensitive, 500 rows) with a 400 ms debounce and a visible "Buscando nas mensagens..." state; never filter inbox_messages by body directly from the browser, because RLS checks every row and big accounts hit the 8 s timeout.
- WhatsApp oficial (Cloud API, always coexistence): connections are whatsapp_instances rows with provider = 'cloud_api' (only the backend may set provider, enforced by trigger); the Meta token and ids live in whatsapp_cloud_accounts (RLS on, no policies, service role only). whatsapp-cloud-connect exchanges the Embedded Signup code with WHATSAPP_APP_SECRET, refuses numbers of another account or WABAs in WHATSAPP_CLOUD_RESERVED_WABA_IDS, subscribes the app with override_callback_uri and never registers numbers or imports history/contacts. Evolution-only functions (manage-evolution, whatsapp-watchdog, sync-inbox-messages, resolve-lid-contacts) must skip cloud_api connections.
- whatsapp-cloud-webhook (verify_jwt = false) answers the GET challenge only with WHATSAPP_CLOUD_VERIFY_TOKEN, accepts POST only with a valid X-Hub-Signature-256 (WHATSAPP_APP_SECRET; closed when unset), processes only phone_number_ids found in whatsapp_cloud_accounts, saves the message before downloading media in the background, and starts the conversational AI only by the rules in _shared/ai-conversation.ts (ai_config.is_active, admin-owned account while in test, never groups, trigger phrase sets inbox_conversations.ai_enabled, a phone echo or a human send from the CRM sets it to false). evolution-webhook keeps its AI behind AI_CONVERSATIONAL_ENABLED = false.
- whatsapp-cloud-token-refresh runs once a day via the managed HTTP schedule (cron-auth only) and renews the 60-day Embedded Signup tokens that expire within 15 days (grant_type=fb_exchange_token with set_token_expires_in_60_days); an expired token can't be renewed, so never pause this schedule while official numbers are connected.
- ai-reply always calls OpenAI (OPENAI_API_KEY on the server, or the account's own OpenAI key) and never the Lovable AI gateway, so conversational AI never spends Lovable credits; it only answers conversations with ai_enabled = true in accounts with ai_config.is_active whose owner is admin (test phase), and gpt-5+ models go without temperature and max_tokens.

# Padrões de UI

Todo agente lê esta seção e `src/components/ui/README-padroes.md` (componentes obrigatórios, formulários, carregando, erro, vazio, mobile) antes de mexer em tela. Antes de criar algo visual, procure um componente existente e siga a tela de referência. Telas antigas fora do padrão não precisam ser refeitas agora, mas toda tela tocada sai no padrão. Textos do produto em português, sem travessão.

| Caso | Use | Tela de referência |
| --- | --- | --- |
| Tooltip de ícone, botão ou texto | `Tooltip`, `TooltipTrigger asChild`, `TooltipContent` de `@/components/ui/tooltip` (o `TooltipProvider` já está no App). Nunca o atributo `title` (tooltip do navegador). | Ícones do card de lead em `src/components/KanbanBoard.tsx` (/leads) |
| Tooltip de gráfico | `<Tooltip {...chartTooltipProps} formatter={...} />` de `@/components/ui/chart-tooltip`; conteúdo próprio só com `content={...}` dentro de `ChartTooltipBox`. Sem `contentStyle` ou cores manuais. É o mesmo visual do Avanzo OS. | `src/components/reports/DailyChart.tsx` (/relatorios) |
| Gráfico | recharts dentro de `Card` + `ResponsiveContainer`; eixos com `stroke="hsl(var(--muted-foreground))"`; cores por token (`hsl(var(--primary))` e afins); valores em pt-BR e moeda BRL. | `src/components/reports/RevenueSection.tsx` e `src/pages/FinanceiroResumoPage.tsx` |
| Card e KPI | `Card` de `@/components/ui/card`; KPI com `StatsCard` de `@/components/StatsCard`. | Cards do topo em `src/pages/Dashboard.tsx` |
| Tabela | `Table` e afins de `@/components/ui/table`; no mobile vira card ou rola na horizontal. | `src/components/clientes/ClienteTable.tsx` (/clientes) |
| Estado vazio | `EmptyState` de `@/components/ui/empty-state`. | README-padroes, seção 10 |
| Carregando | `Skeleton`, `ListSkeleton` ou `ColumnsSkeleton`. | README-padroes, "Estados de carregamento e erro" |
| Erro de consulta | `ErrorState` com `onRetry`. Erro nunca vira estado vazio. | Idem |
| Botão | `Button` nas variantes `default`, `outline`, `ghost`, `destructive`; botão só com ícone leva `aria-label` e `Tooltip`. | README-padroes, seção 2 |
| Status | `StatusBadge` de `@/components/ui/status-badge`. | README-padroes, seção 9 |
| Confirmação e feedback | `AlertDialog` ou `ConfirmDialog`; `toast` do sonner. Nunca `window.confirm` ou `alert`. | README-padroes, seções 7 e 12 |
| Cores | Somente tokens semânticos (README-padroes, seção 8). | Tema em `src/index.css` |

Regras automáticas (`npm run lint:ui`, em `eslint.ui.config.js` e `eslint-rules/avanzo-ui.js`): bloqueiam `title` nativo, tooltip de gráfico fora de `chartTooltipProps`, `contentStyle` manual e `confirm`/`alert` do navegador. Arquivos antigos com desvio ficam em `eslint-rules/ui-legado.json` só como aviso (`npm run lint:ui:legado` lista todos).

## Juiz de padrão visual (obrigatório antes de todo commit com mudança de tela)

Quem escreve o código não aprova o próprio visual. Antes do commit:

1. **Portão automático:** `npm run lint:ui` precisa passar sem erros (também roda dentro de `npm test`, em `src/test/padroes-ui.test.ts`). Nunca acrescente arquivos em `eslint-rules/ui-legado.json` nem desligue regra para passar; ao mexer numa tela antiga listada lá, corrija o desvio e tire o arquivo da lista.
2. **Juiz:** abra um subagente novo (que não escreveu o código), passando só: o `git diff` da entrega, a seção "Padrões de UI" deste arquivo e, quando houver tela, prints da tela alterada e da tela de referência do mesmo tipo de componente (prévia da Lovable ou `npm run dev`; sem acesso, o juiz revisa pelo código). Não passe a sua opinião sobre a entrega. Use o pedido abaixo.
3. **Veredito:** se vier REPROVADO, corrija cada item e chame um juiz novo com o diff atualizado. Depois de duas reprovações seguidas no mesmo ponto, pare e explique ao João qual é a dúvida de padrão. Só faça commit com APROVADO, e cite no resumo da entrega que o juiz aprovou.

Pedido para o juiz:

> Você é o juiz de padrão visual deste sistema. Não escreveu este código. Compare a mudança abaixo com o guia "Padrões de UI" e com os prints de referência. Para cada elemento visual novo ou alterado (tooltip, card, tabela, gráfico, estado vazio, carregando, erro, botão, badge, cores, textos), verifique se usa o componente e o visual de referência do guia, e se textos do produto estão em português sem travessão. Responda APROVADO, ou REPROVADO com uma lista de itens no formato `arquivo:linha: o que está fora do padrão -> como corrigir (componente de referência)`. Aponte só desvios de padrão e inconsistências visuais com o resto do sistema; não reescreva a lógica nem sugira melhorias fora do guia.

Ao encontrar um caso que o guia não cobre, escolha a tela existente mais parecida como referência, documente o novo padrão na seção "Padrões de UI" no mesmo commit e, se der para detectar no código, crie a regra em `eslint-rules/avanzo-ui.js`.
