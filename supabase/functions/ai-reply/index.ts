import { inactiveCrmResponse } from "../_shared/account-access.ts";
import { authenticateCaller, canActFor } from "../_shared/caller-auth.ts";
import {
  buildBusinessContext, buildChatHistory, buildReplyRules, mediaTypeFor, productPhotos, requestedFileIds, requestedPhotoItems,
  splitReplyIntoMessages, stripInternalCommands, typingDelayMs,
} from "../_shared/ai-prompt.ts";
import {
  brasiliaDate, buildQuoteRules, fillQuote, hasQuote, markQuote, parseQuote, quoteAlreadySent, quoteStagePath,
  type Quote,
} from "../_shared/ai-quote.ts";
import { buildOpenAiBody, isGroupConversation, OPENAI_CHAT_URL, resolveOpenAiKey } from "../_shared/ai-conversation.ts";
 import { createClient } from "npm:@supabase/supabase-js@2";
 
 const corsHeaders = {
   "Access-Control-Allow-Origin": "*",
   "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
 };

// Transcribe an audio file (URL) to text using Whisper (OpenAI/Groq) or the Lovable gateway.
async function transcribeAudio(mediaUrl: string, provider: string, apiKey: string | null): Promise<string | null> {
  try {
    let url: string;
    let key: string;
    let model: string;
    if (provider === "groq" && apiKey) {
      url = "https://api.groq.com/openai/v1/audio/transcriptions";
      key = apiKey;
      model = "whisper-large-v3";
    } else if (provider === "openai" && apiKey) {
      url = "https://api.openai.com/v1/audio/transcriptions";
      key = apiKey;
      model = "whisper-1";
    } else {
      // Fallback: try OpenAI key from secrets, otherwise give up
      const envKey = Deno.env.get("OPENAI_API_KEY");
      if (!envKey) {
        console.log("No transcription provider available (provider=" + provider + ")");
        return null;
      }
      url = "https://api.openai.com/v1/audio/transcriptions";
      key = envKey;
      model = "whisper-1";
    }

    const audioResp = await fetch(mediaUrl);
    if (!audioResp.ok) {
      console.error("Failed to fetch audio for transcription:", audioResp.status);
      return null;
    }
    const audioBlob = await audioResp.blob();
    const form = new FormData();
    form.append("file", audioBlob, "audio.ogg");
    form.append("model", model);
    form.append("language", "pt");

    const resp = await fetch(url, {
      method: "POST",
      headers: { "Authorization": `Bearer ${key}` },
      body: form,
    });
    if (!resp.ok) {
      console.error("Transcription API error:", resp.status, (await resp.text()).slice(0, 300));
      return null;
    }
    const result = await resp.json();
    return (result?.text || "").trim() || null;
  } catch (err) {
    console.error("transcribeAudio error:", err);
    return null;
  }
}

 Deno.serve(async (req) => {
   if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
 
   try {
     const supabase = createClient(
       Deno.env.get("SUPABASE_URL")!,
       Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
     );
 
     const json = (body: unknown, status: number) =>
       new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

     // Só o backend (evolution-webhook) ou o dono da conta/admin podem pedir resposta da IA.
     const caller = await authenticateCaller(req, supabase, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
     if (!caller) return json({ error: "Não autorizado" }, 401);

     const { lead_id, conversation_id } = await req.json();

     let userId: string | null = null;
     let phoneNumber: string | null = null;
     let conv: any = null;

     if (conversation_id) {
       const { data } = await supabase.from("inbox_conversations").select("*").eq("id", conversation_id).single();
       if (!data) throw new Error("Conversation not found");
       conv = data;
       // Só conversas individuais com a IA ligada (frase gatilho ou religada pela equipe).
       if (conv.ai_enabled !== true || isGroupConversation(conv)) {
         return new Response(JSON.stringify({ skipped: "ai_not_enabled_for_conversation" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
       }
       userId = conv.user_id;
       phoneNumber = conv.contact_number;
     } else if (lead_id) {
       const { data: lead } = await supabase.from("leads").select("*").eq("id", lead_id).single();
       if (!lead) throw new Error("Lead not found");
       if (lead.ai_paused) return new Response(JSON.stringify({ message: "AI paused" }), { headers: corsHeaders });
       userId = lead.user_id;
       phoneNumber = lead.whatsapp;
     } else {
       throw new Error("lead_id or conversation_id required");
     }

    if (!(await canActFor(caller, userId!, supabase))) return json({ error: "Sem permissão para esta conta" }, 403);
    const inactive = await inactiveCrmResponse(supabase, userId!, corsHeaders);
    if (inactive) return inactive;
     const { data: aiConfig } = await supabase.from("ai_config").select("*").eq("user_id", userId).maybeSingle();
     if (!aiConfig) throw new Error("AI config not found");
     // A chave "IA ligada" da conta desliga tudo na hora.
     if (!aiConfig.is_active) {
       return new Response(JSON.stringify({ skipped: "ai_not_active" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
     }
     // Fase de teste: a IA (com a chave OpenAI da Avanzo) só atende contas de administrador.
     const { data: ownerIsAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
     if (ownerIsAdmin !== true) {
       return new Response(JSON.stringify({ skipped: "ai_not_released_for_account" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
     }

     // Buffer / debounce: wait N seconds so rapid-fire messages are batched into one reply.
     // If a newer inbound message arrives during the wait, this invocation bows out — the
     // invocation triggered by that newer message will respond to the whole batch.
     const bufferSeconds = Number(aiConfig.ai_buffer_seconds) || 0;
     if (conv && bufferSeconds > 0) {
       const { data: beforeMsgs } = await supabase
         .from("inbox_messages")
         .select("id")
         .eq("conversation_id", conv.id)
         .eq("direction", "inbound")
         .order("created_at", { ascending: false })
         .limit(1);
       const beforeLatest = beforeMsgs?.[0]?.id;

       await new Promise((r) => setTimeout(r, bufferSeconds * 1000));

       const { data: afterMsgs } = await supabase
         .from("inbox_messages")
         .select("id")
         .eq("conversation_id", conv.id)
         .eq("direction", "inbound")
         .order("created_at", { ascending: false })
         .limit(1);
       const afterLatest = afterMsgs?.[0]?.id;

       if (beforeLatest && afterLatest && beforeLatest !== afterLatest) {
         console.log(`Buffer: newer message arrived, this invocation bows out (conv ${conv.id})`);
         return new Response(JSON.stringify({ skipped: "superseded_by_newer_message" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
       }

       // Se alguém da equipe assumiu a conversa durante a espera, não responde.
       const { data: freshConv } = await supabase.from("inbox_conversations").select("ai_enabled").eq("id", conv.id).single();
       if (freshConv && freshConv.ai_enabled !== true) {
         return new Response(JSON.stringify({ skipped: "ai_paused_after_buffer" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
       }
     }

     // Build history
     let chatHistory: any[] = [];
     let answeredInboundId: string | null = null;
     if (conv) {
       const { data: msgs } = await supabase.from("inbox_messages").select("*").eq("conversation_id", conv.id).order("created_at", { ascending: false }).limit(50);
       const ordered = (msgs || []).slice().reverse();
       for (const m of ordered) {
         const text = m.body || "";
         // Transcribe inbound voice messages so the AI understands them
         if (m.type === "audio" && m.media_url && !text && m.direction === "inbound") {
           const transcript = await transcribeAudio(m.media_url, aiConfig.provider || "openai", aiConfig.api_key);
           if (transcript) {
             m.body = transcript;
             // Cache the transcription so we don't transcribe the same audio again
             await supabase.from("inbox_messages").update({ body: transcript }).eq("id", m.id);
             console.log(`Transcribed audio ${m.id}: "${transcript.slice(0, 80)}"`);
           } else {
             m.type = "text";
             m.body = "[o cliente enviou um áudio, mas não foi possível transcrever]";
           }
         }
       }
       chatHistory = buildChatHistory(ordered);
       answeredInboundId = ordered.filter((m: any) => m.direction === "inbound").pop()?.id ?? null;
     } else {
       const { data: msgs } = await supabase.from("messages").select("*").eq("lead_id", lead_id).order("created_at", { ascending: false }).limit(20);
       chatHistory = buildChatHistory((msgs || []).slice().reverse().map((m: any) => ({ direction: m.direction, type: m.type, body: m.content })));
     }

     // Triagem já registrada nesta conversa: a IA não anuncia nem registra de novo.
     let triageDone = false;
     if (conv?.lead_id) {
       const { data: triageNotes } = await supabase.from("lead_notes").select("id")
         .eq("lead_id", conv.lead_id).gte("created_at", conv.created_at).like("content", "Triagem feita pela IA%").limit(1);
       triageDone = !!triageNotes?.length;
     }

     // Contexto do cliente montado pelo CRM: negócio, segmento, catálogo e arquivos.
     const [{ data: profileRow }, { data: catalogRows }, { data: fileRows }] = await Promise.all([
       supabase.from("profiles").select("nome, segmento").eq("user_id", userId).maybeSingle(),
       supabase.from("services").select("id, nome, descricao, categoria, valor_base, unidade_cobranca, duracao_horas, precos, fotos")
         .eq("user_id", userId).eq("ativo", true).is("deleted_at", null).order("nome"),
       supabase.from("ai_files").select("id, name, description, send_condition, file_url, file_type").eq("user_id", userId),
     ]);
     const aiFiles = Array.isArray(fileRows) ? fileRows : [];
     const useCatalog = aiConfig.use_catalog !== false;
     const catalog = useCatalog && Array.isArray(catalogRows) ? catalogRows : [];
     const businessContext = buildBusinessContext({
       businessName: profileRow?.nome,
       segment: profileRow?.segmento,
       catalog,
       useCatalog,
       files: aiFiles,
       contactName: conv?.contact_name,
       today: new Date(),
     });

     // Chama a OpenAI. Nunca usa o gateway da Lovable (não gasta créditos da Lovable).
     const apiKey = resolveOpenAiKey(aiConfig, Deno.env.get("OPENAI_API_KEY"));
     if (!apiKey) throw new Error("OPENAI_API_KEY não configurada");
     const systemPrompt = [
       aiConfig.system_prompt || "",
       aiConfig.knowledge_base ? `\n\n---\nInformações sobre o negócio:\n${aiConfig.knowledge_base}` : "",
       businessContext,
       buildReplyRules(chatHistory, { triageDone }),
       conv ? buildQuoteRules(quoteAlreadySent(chatHistory)) : "",
     ].join("");
     const response = await fetch(OPENAI_CHAT_URL, {
       method: "POST",
       headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
       body: JSON.stringify(buildOpenAiBody({
         model: aiConfig.model,
         messages: [{ role: "system", content: systemPrompt }, ...chatHistory],
         temperature: aiConfig.temperature,
         maxTokens: aiConfig.max_tokens,
       })),
     });
     let aiResponse = "";
     const result = await response.json();
     aiResponse = result?.choices?.[0]?.message?.content || "";
     if (!aiResponse) {
       console.error("OpenAI sem resposta", response.status, JSON.stringify(result?.error ?? {}).slice(0, 300));
       throw new Error("A IA não devolveu resposta");
     }

     // Depois de gerar e entre uma mensagem e outra, confere se ainda faz sentido enviar:
     // - a equipe assumiu a conversa: a IA para;
     // - o cliente escreveu de novo: esta resposta ficou velha (perguntaria algo que ele acabou de
     //   dizer). Quem responde é a chamada disparada pela mensagem nova, com a conversa completa.
     const stopReason = async (): Promise<string | null> => {
       if (!conv) return null;
       const [{ data: now }, { data: latest }] = await Promise.all([
         supabase.from("inbox_conversations").select("ai_enabled").eq("id", conv.id).single(),
         supabase.from("inbox_messages").select("id").eq("conversation_id", conv.id).eq("direction", "inbound")
           .order("created_at", { ascending: false }).limit(1),
       ]);
       if (now && now.ai_enabled !== true) return "team_took_over";
       const latestId = latest?.[0]?.id;
       if (answeredInboundId && latestId && latestId !== answeredInboundId) return "superseded_by_newer_message";
       return null;
     };
     const staleReply = await stopReason();
     if (staleReply) return json({ skipped: staleReply }, 200);

     // --- Internal triagem commands (executed in the CRM, never shown to the customer) ---
     const obsMatch = aiResponse.match(/\[CRIAR_OBSERVACAO_LEAD\]([\s\S]*?)\[\/CRIAR_OBSERVACAO_LEAD\]/i);
     const moveMatch = aiResponse.match(/\[MOVER_LEAD_ETAPA:\s*([^\]]+)\]/i);

     // Lead da conversa. Cria um se a conversa ainda não tiver.
     const ensureLead = async (): Promise<string | null> => {
       if (!conv.lead_id) {
         const { data: newLead } = await supabase.from("leads").insert({
           nome: conv.contact_name || `Lead ${phoneNumber}`,
           whatsapp: conv.contact_number,
           status: "Novo Lead",
           origem: "WhatsApp Inbox",
           user_id: userId,
         }).select().single();
         if (newLead) {
           conv.lead_id = newLead.id;
           await supabase.from("inbox_conversations").update({ lead_id: newLead.id }).eq("id", conv.id);
         }
       }
       return conv.lead_id ?? null;
     };

     // Orçamento enviado: preenche o lead, leva para a etapa de proposta (e Follow-up) e cria a
     // primeira tarefa de follow-up para a equipe. Uma falha aqui não desfaz o que já foi enviado.
     const registerQuote = async (quote: Quote) => {
       const leadId = await ensureLead();
       if (!leadId) return;
       const [{ data: lead }, { data: stages }, { data: openFollowUps }] = await Promise.all([
         supabase.from("leads").select("stage_id, city").eq("id", leadId).single(),
         supabase.from("pipeline_stages").select("id, position, stage_role, legacy_status").eq("user_id", userId).order("position"),
         supabase.from("lead_tasks").select("id").eq("lead_id", leadId).eq("is_cadence", false).eq("completed", false).limit(1),
       ]);
       const update = async (fields: Record<string, unknown>) => {
         const { error } = await supabase.from("leads").update(fields).eq("id", leadId);
         if (error) console.error(`Falha ao atualizar o lead ${leadId} com o orçamento:`, error.message);
       };
       const today = brasiliaDate(new Date());
       await update({
         valor: quote.total,
         interesse: quote.itens.map((i) => i.nome).join(", "),
         data_proposta: today,
         ...(quote.dataIso ? { data_evento: quote.dataIso } : {}),
         ...(quote.local && !lead?.city ? { city: quote.local } : {}),
       });
       const path = quoteStagePath(Array.isArray(stages) ? stages : [], lead?.stage_id ?? null);
       for (const stageId of path) await update({ stage_id: stageId });
       if (path.length && !openFollowUps?.length) {
         const { error } = await supabase.from("lead_tasks").insert({
           lead_id: leadId, user_id: userId, title: "Follow-up 1", task_number: 1,
           due_date: brasiliaDate(new Date(), 3), is_cadence: false,
         });
         if (error) console.error(`Falha ao criar o follow-up do lead ${leadId}:`, error.message);
       }
     };

     if (conv && (obsMatch || moveMatch)) {
       const leadIdForConv = await ensureLead();
       if (leadIdForConv) {
         if (obsMatch) {
           const noteText = obsMatch[1].trim();
           if (noteText) {
             await supabase.from("lead_notes").insert({ lead_id: leadIdForConv, user_id: userId, content: noteText });
             console.log(`Triagem note saved for lead ${leadIdForConv}`);
           }
         }
         if (moveMatch) {
           const raw = moveMatch[1].trim().toUpperCase().replace(/\s+/g, "_");
           const stageMap: Record<string, string> = {
             "TRIAGEM_FEITA": "Triagem Feita",
             "CONTATO_INICIADO": "Contato Iniciado",
             "NOVO_LEAD": "Novo Lead",
           };
           const newStatus = stageMap[raw] || "Triagem Feita";
           // Só avança: lead que já recebeu orçamento ou fechou não volta para a triagem.
           await supabase.from("leads").update({ status: newStatus }).eq("id", leadIdForConv)
             .in("status", ["Novo Lead", "Contato Iniciado", "Triagem Feita"]);
           console.log(`Lead ${leadIdForConv} moved to "${newStatus}"`);
         }
       }
     }

     // Arquivos pedidos pela IA: só os da própria conta.
     const fileIdsToSend = requestedFileIds(aiResponse, aiFiles.map((f: any) => f.id));
     const photoItems = requestedPhotoItems(aiResponse, catalog);

     const quote = conv ? parseQuote(aiResponse) : null;
     if (!quote && /\[ENVIAR_ORCAMENTO\]/i.test(aiResponse)) console.error(`Orçamento inválido na conversa ${conv?.id}, não enviado`);

     // Strip ALL internal commands so the customer never sees them
     aiResponse = stripInternalCommands(markQuote(aiResponse, quote));

     // If the response was only internal commands, there's nothing to send to the customer
     if (!aiResponse && fileIdsToSend.length === 0 && photoItems.length === 0) {
       return new Response(JSON.stringify({ success: true, reply: "", note: "only_internal_commands" }), {
         headers: { ...corsHeaders, "Content-Type": "application/json" }
       });
     }

     // Responde pelo mesmo número da conversa (Evolution ou WhatsApp oficial).
     // Sem conversa, usa a primeira conexão ativa da conta (a conta pode ter mais de uma).
     let instanceId: string | null = null;
     if (conv?.instance_id) {
       const { data: convInstance } = await supabase.from("whatsapp_instances").select("id, user_id").eq("id", conv.instance_id).maybeSingle();
       if (convInstance?.user_id === userId) instanceId = convInstance.id;
     }
     if (!instanceId) {
       const { data: connectedRows } = await supabase.from("whatsapp_instances").select("id").eq("user_id", userId).eq("status", "connected").order("created_at", { ascending: true }).limit(1);
       instanceId = connectedRows?.[0]?.id ?? null;
     }
     if (!instanceId) throw new Error("No WhatsApp instance available");

     const sendWhatsapp = (payload: Record<string, unknown>) =>
       fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-whatsapp-message`, {
         method: "POST",
         headers: { "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`, "Content-Type": "application/json" },
         body: JSON.stringify({ lead_id: lead_id || null, phone_number: phoneNumber, jid: conv?.contact_jid || undefined, instance_id: instanceId, sent_by: "ai", ...payload })
       });

     // Grava no Inbox logo depois de enviar, com o id do WhatsApp para não duplicar.
     const saveOutbound = async (resp: Response, row: Record<string, unknown>) => {
       if (!conv) return;
       const sent = await resp.json().catch(() => null);
       await supabase.from("inbox_messages").insert({
         conversation_id: conv.id, user_id: userId, direction: "outbound", read: true,
         whatsapp_message_id: sent?.result?.key?.id ?? null, ...row,
       });
     };

     // Primeiro o texto (cada parágrafo é uma mensagem, com pausa de digitação), depois as fotos e os arquivos.
     // Se a equipe assumir ou o cliente escrever no meio, a IA para de enviar.
     let stopped: string | null = null;
     const sentParts: string[] = [];
     let quoteSent = false;
     for (const rawPart of splitReplyIntoMessages(aiResponse)) {
       const part = fillQuote(rawPart, quote);
       if (sentParts.length) {
         await new Promise((r) => setTimeout(r, typingDelayMs(part)));
         stopped = await stopReason();
         if (stopped) break;
       }
       const resp = await sendWhatsapp({ type: "text", content: part });
       if (!resp.ok) throw new Error(`Falha ao enviar a resposta no WhatsApp (${resp.status})`);
       sentParts.push(part);
       await saveOutbound(resp, { body: part });
       if (hasQuote(rawPart)) quoteSent = true;
     }
     if (quote && quoteSent) await registerQuote(quote);
     // Fotos dos produtos: a primeira leva o nome do item como legenda.
     let photosSent = 0;
     for (const item of stopped ? [] : photoItems) {
       for (const [i, url] of productPhotos(item).entries()) {
         const filename = `${item.nome}.jpg`;
         const resp = await sendWhatsapp({ type: "image", media_base64: url, media_filename: filename, ...(i === 0 ? { content: item.nome } : {}) });
         if (!resp.ok) { console.error(`Falha ao enviar foto do item ${item.id}:`, resp.status); continue; }
         photosSent++;
         await saveOutbound(resp, { body: item.nome, type: "image", media_url: url, media_filename: filename });
       }
     }
     let filesSent = 0;
     for (const fileId of stopped ? [] : fileIdsToSend) {
       const file = aiFiles.find((f: any) => String(f.id).toLowerCase() === fileId);
       if (!file?.file_url) continue;
       const type = mediaTypeFor(file.file_type, file.file_url);
       // Evolution e WhatsApp oficial aceitam URL pública no campo de mídia.
       const resp = await sendWhatsapp({ type, media_base64: file.file_url, media_filename: file.name });
       if (!resp.ok) { console.error(`Falha ao enviar arquivo ${file.id}:`, resp.status); continue; }
       filesSent++;
       await saveOutbound(resp, { body: file.name, type, media_url: file.file_url, media_filename: file.name });
     }
     if (conv && sentParts.length) {
       await supabase.from("inbox_conversations").update({ last_message: sentParts[sentParts.length - 1], updated_at: new Date().toISOString() }).eq("id", conv.id);
     }

     return new Response(JSON.stringify({ success: true, reply: fillQuote(aiResponse, quote), quote_sent: quoteSent, messages_sent: sentParts.length, photos_sent: photosSent, files_sent: filesSent, stopped }), {
       headers: { ...corsHeaders, "Content-Type": "application/json" }
     });
   } catch (err) {
     console.error(err);
     return new Response(JSON.stringify({ error: (err as Error).message }), {
       status: 500,
       headers: { ...corsHeaders, "Content-Type": "application/json" }
     });
   }
 });