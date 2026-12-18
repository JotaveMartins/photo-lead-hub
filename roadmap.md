# Roadmap

## Concluído
- Robustez (dez/2026): manage-evolution só age na conexão do dono ou admin; sync-inbox-messages, evolution-webhook, Asaas e Autentique com autenticação; listas de leads, conversas e tarefas sem corte em 1.000; conversas carregam as mensagens mais recentes; limpeza de 30 dias do webhook_logs e índices (migração 0034); telas carregadas sob demanda (pacote inicial de 2,5 MB para 0,7 MB); tela de erro amigável; CI no GitHub
- Avanzo Academy com vídeo por link (Panda, Vimeo, YouTube) e player no CRM, lista de aulas com progresso e prazos, painel admin em abas; aceite LGPD versionado com autorização separada para cases e anúncios e página /termos (migração 0030 pendente de aplicação)
- Compilação da Academy na prévia principal corrigida sem aplicar sua migração em produção
- Filtro por campanha no kanban: grupo Campanha no painel de Filtros, chips, URL e visões salvas (v3.21.0)
- Canal, subcanal e campanha em Leads e gatilhos da Inbox; Tráfego Pago com Meta Ads/Google Ads, filtros e webhook (v3.20.0)
- Navegação de Equipamentos corrigida para abrir a página própria, com item e título ativos (v3.20.0)
- Sprint 02 — Funil de Leads: relatórios migrados para pipeline_stages/lead_stage_history com paridade total (v3.10.0)
- Sprint 03 — Funil de Leads personalizável: stage_id como fonte operacional, editor de etapas (criar/renomear/colorir/reordenar/excluir) via RPCs, Kanban/Drawer/Modal/Tabela/Dashboard/Admin migrados, status legado mantido em sincronia por trigger (v3.11.0)

- Vigia do WhatsApp ignora contas bloqueadas/sem acesso (v3.19.1)
- Causa raiz dos atrasos do WhatsApp identificada (falha da Evolution 2.3.7 com status/stories; corrigida na v2.3.8)
- WhatsApp Caminho 1: vigia automático a cada 10 min com reinício e aviso "Reconectar QR"; "sempre online" mantido desligado (v3.19.0)

## Pendências
- Atualizar a Evolution da VPS para v2.3.8 (corrige a causa raiz dos atrasos: aviso de status/stories sem confirmação derruba a conexão a cada 50 min e trava a fila) — depende do usuário no Easypanel; depois conferir atraso de Igor, Eduardo, Gilberto e Soares Photos
- Limpeza do banco da Evolution (>30 dias) deixou de ser necessária para os atrasos; opcional
- Item 0 da Sprint 02 pendente: registrar migrations da Sprint 01 em supabase/migrations — não forçado (diretório é gerenciado pelo sistema; drizzle/migrations é o sistema vigente)
- Flávio Cardoso: sem conta Meta encontrada — precisa do ID
- Confirmar Denilson Alves → 1086802835630668
