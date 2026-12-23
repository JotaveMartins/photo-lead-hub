export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      academy_lessons: {
        Row: {
          created_at: string
          description: string | null
          due_days: number | null
          id: string
          module: string
          pdf: string | null
          position: number
          published: boolean
          section: string | null
          title: string
          track: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          due_days?: number | null
          id?: string
          module: string
          pdf?: string | null
          position?: number
          published?: boolean
          section?: string | null
          title: string
          track: string
          video_url?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          due_days?: number | null
          id?: string
          module?: string
          pdf?: string | null
          position?: number
          published?: boolean
          section?: string | null
          title?: string
          track?: string
          video_url?: string | null
        }
        Relationships: []
      }
      academy_progress: {
        Row: {
          completed_at: string
          lesson_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          lesson_id: string
          user_id?: string
        }
        Update: {
          completed_at?: string
          lesson_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "academy_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_settings: {
        Row: {
          banner: string | null
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          banner?: string | null
          id?: boolean
          updated_at?: string
        }
        Update: {
          banner?: string | null
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      academy_students: {
        Row: {
          modules: string[]
          project_start: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          modules?: string[]
          project_start?: string | null
          user_id: string
        }
        Update: {
          modules?: string[]
          project_start?: string | null
          user_id?: string
        }
        Relationships: []
      }
      academy_tracks: {
        Row: {
          cover: string | null
          module: string
          name: string
          position: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover?: string | null
          module: string
          name: string
          position?: number
          updated_at?: string
        }
        Update: {
          cover?: string | null
          module?: string
          name?: string
          position?: number
          updated_at?: string
        }
        Relationships: []
      }
      ai_config: {
        Row: {
          ai_buffer_seconds: number
          ai_trigger_enabled: boolean
          ai_trigger_keyword: string | null
          ai_trigger_keywords: string[] | null
          api_key: string
          created_at: string | null
          id: string
          is_active: boolean | null
          knowledge_base: string | null
          max_tokens: number | null
          model: string
          provider: string
          system_prompt: string | null
          temperature: number | null
          updated_at: string | null
          use_catalog: boolean
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_buffer_seconds?: number
          ai_trigger_enabled?: boolean
          ai_trigger_keyword?: string | null
          ai_trigger_keywords?: string[] | null
          api_key: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          knowledge_base?: string | null
          max_tokens?: number | null
          model: string
          provider: string
          system_prompt?: string | null
          temperature?: number | null
          updated_at?: string | null
          use_catalog?: boolean
          user_id?: string | null
        }
        Update: {
          ai_buffer_seconds?: number
          ai_trigger_enabled?: boolean
          ai_trigger_keyword?: string | null
          ai_trigger_keywords?: string[] | null
          api_key?: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          knowledge_base?: string | null
          max_tokens?: number | null
          model?: string
          provider?: string
          system_prompt?: string | null
          temperature?: number | null
          updated_at?: string | null
          use_catalog?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
      ai_files: {
        Row: {
          created_at: string | null
          description: string | null
          file_size_bytes: number | null
          file_type: string
          file_url: string
          id: string
          name: string
          send_condition: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          file_size_bytes?: number | null
          file_type: string
          file_url: string
          id?: string
          name: string
          send_condition?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          file_size_bytes?: number | null
          file_type?: string
          file_url?: string
          id?: string
          name?: string
          send_condition?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          id: string
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      carousel_slides: {
        Row: {
          carousel_id: string
          created_at: string
          id: string
          layout_type: string
          slide_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          carousel_id: string
          created_at?: string
          id?: string
          layout_type?: string
          slide_order?: number
          user_id: string
        }
        Update: {
          carousel_id?: string
          created_at?: string
          id?: string
          layout_type?: string
          slide_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "carousel_slides_carousel_id_fkey"
            columns: ["carousel_id"]
            isOneToOne: false
            referencedRelation: "carousels"
            referencedColumns: ["id"]
          },
        ]
      }
      carousels: {
        Row: {
          created_at: string
          id: string
          legenda: string | null
          project_id: string
          rendered_meta: Json | null
          rendered_slides: Json | null
          status: string
          titulo: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          legenda?: string | null
          project_id: string
          rendered_meta?: Json | null
          rendered_slides?: Json | null
          status?: string
          titulo?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          legenda?: string | null
          project_id?: string
          rendered_meta?: Json | null
          rendered_slides?: Json | null
          status?: string
          titulo?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "carousels_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      clientes: {
        Row: {
          cpf_cnpj: string | null
          created_at: string | null
          deleted_at: string | null
          email: string | null
          endereco: string | null
          id: string
          nome: string
          observacoes: string | null
          origem: string | null
          updated_at: string | null
          user_id: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          cpf_cnpj?: string | null
          created_at?: string | null
          deleted_at?: string | null
          email?: string | null
          endereco?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          origem?: string | null
          updated_at?: string | null
          user_id: string
          whatsapp?: string | null
        }
        Update: {
          cpf_cnpj?: string | null
          created_at?: string | null
          deleted_at?: string | null
          email?: string | null
          endereco?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          origem?: string | null
          updated_at?: string | null
          user_id?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      cobrancas: {
        Row: {
          asaas_billet_url: string | null
          asaas_id: string | null
          asaas_invoice_url: string | null
          asaas_pix_code: string | null
          cliente_id: string | null
          created_at: string
          data_pagamento: string | null
          deleted_at: string | null
          descricao: string | null
          forma_pagamento: Database["public"]["Enums"]["payment_method"]
          grupo_id: string | null
          id: string
          lead_id: string | null
          package_id: string | null
          parcela_numero: number | null
          parcela_total: number | null
          service_id: string | null
          status: Database["public"]["Enums"]["cobranca_status"]
          tipo: Database["public"]["Enums"]["cobranca_tipo"]
          updated_at: string
          user_id: string
          valor: number
          vencimento: string
        }
        ComputedFields: never
        Insert: {
          asaas_billet_url?: string | null
          asaas_id?: string | null
          asaas_invoice_url?: string | null
          asaas_pix_code?: string | null
          cliente_id?: string | null
          created_at?: string
          data_pagamento?: string | null
          deleted_at?: string | null
          descricao?: string | null
          forma_pagamento?: Database["public"]["Enums"]["payment_method"]
          grupo_id?: string | null
          id?: string
          lead_id?: string | null
          package_id?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          service_id?: string | null
          status?: Database["public"]["Enums"]["cobranca_status"]
          tipo?: Database["public"]["Enums"]["cobranca_tipo"]
          updated_at?: string
          user_id: string
          valor?: number
          vencimento: string
        }
        Update: {
          asaas_billet_url?: string | null
          asaas_id?: string | null
          asaas_invoice_url?: string | null
          asaas_pix_code?: string | null
          cliente_id?: string | null
          created_at?: string
          data_pagamento?: string | null
          deleted_at?: string | null
          descricao?: string | null
          forma_pagamento?: Database["public"]["Enums"]["payment_method"]
          grupo_id?: string | null
          id?: string
          lead_id?: string | null
          package_id?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          service_id?: string | null
          status?: Database["public"]["Enums"]["cobranca_status"]
          tipo?: Database["public"]["Enums"]["cobranca_tipo"]
          updated_at?: string
          user_id?: string
          valor?: number
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "cobrancas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cobrancas_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cobrancas_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cobrancas_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      contratos: {
        Row: {
          arquivo_contrato_path: string | null
          arquivo_contrato_url: string | null
          autentique_document_id: string | null
          cliente_id: string | null
          cpf_cnpj: string | null
          created_at: string
          data_evento: string | null
          deleted_at: string | null
          email: string | null
          endereco_cliente: string | null
          forma_pagamento: string | null
          horario_fim: string | null
          horario_inicio: string | null
          id: string
          lead_id: string | null
          local_evento: string | null
          nome_cliente: string
          observacoes: string | null
          pacote: string | null
          status: string
          tipo_servico: string | null
          updated_at: string
          user_id: string
          valor: number | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          arquivo_contrato_path?: string | null
          arquivo_contrato_url?: string | null
          autentique_document_id?: string | null
          cliente_id?: string | null
          cpf_cnpj?: string | null
          created_at?: string
          data_evento?: string | null
          deleted_at?: string | null
          email?: string | null
          endereco_cliente?: string | null
          forma_pagamento?: string | null
          horario_fim?: string | null
          horario_inicio?: string | null
          id?: string
          lead_id?: string | null
          local_evento?: string | null
          nome_cliente: string
          observacoes?: string | null
          pacote?: string | null
          status?: string
          tipo_servico?: string | null
          updated_at?: string
          user_id: string
          valor?: number | null
          whatsapp?: string | null
        }
        Update: {
          arquivo_contrato_path?: string | null
          arquivo_contrato_url?: string | null
          autentique_document_id?: string | null
          cliente_id?: string | null
          cpf_cnpj?: string | null
          created_at?: string
          data_evento?: string | null
          deleted_at?: string | null
          email?: string | null
          endereco_cliente?: string | null
          forma_pagamento?: string | null
          horario_fim?: string | null
          horario_inicio?: string | null
          id?: string
          lead_id?: string | null
          local_evento?: string | null
          nome_cliente?: string
          observacoes?: string | null
          pacote?: string | null
          status?: string
          tipo_servico?: string | null
          updated_at?: string
          user_id?: string
          valor?: number | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contratos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contratos_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_access_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          new_access: NonNullable<Json>
          note: string
          previous_access: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_access: NonNullable<Json>
          note?: string
          previous_access?: Json | null
          user_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_access?: NonNullable<Json>
          note?: string
          previous_access?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      crm_account_access: {
        Row: {
          mode: string
          plan: string | null
          trial_ends_at: string | null
          trial_started_at: string | null
          updated_at: string
          user_id: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          mode: string
          plan?: string | null
          trial_ends_at?: string | null
          trial_started_at?: string | null
          updated_at?: string
          user_id: string
          valid_until?: string | null
        }
        Update: {
          mode?: string
          plan?: string | null
          trial_ends_at?: string | null
          trial_started_at?: string | null
          updated_at?: string
          user_id?: string
          valid_until?: string | null
        }
        Relationships: []
      }
      delivery_stage_history: {
        Row: {
          changed_at: string
          delivery_id: string
          from_stage_id: string | null
          id: string
          to_stage_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          delivery_id: string
          from_stage_id?: string | null
          id?: string
          to_stage_id: string
          user_id: string
        }
        Update: {
          changed_at?: string
          delivery_id?: string
          from_stage_id?: string | null
          id?: string
          to_stage_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_stage_history_delivery_id_fkey"
            columns: ["delivery_id"]
            isOneToOne: false
            referencedRelation: "entregas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_stage_history_from_stage_id_fkey"
            columns: ["from_stage_id"]
            isOneToOne: false
            referencedRelation: "delivery_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_stage_history_to_stage_id_fkey"
            columns: ["to_stage_id"]
            isOneToOne: false
            referencedRelation: "delivery_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_stages: {
        Row: {
          color_key: string
          created_at: string
          id: string
          name: string
          position: number
          stage_role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color_key: string
          created_at?: string
          id?: string
          name: string
          position: number
          stage_role?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color_key?: string
          created_at?: string
          id?: string
          name?: string
          position?: number
          stage_role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      despesas: {
        Row: {
          categoria: string
          created_at: string
          data: string
          deleted_at: string | null
          descricao: string
          evento_id: string | null
          forma_pagamento: Database["public"]["Enums"]["payment_method"]
          grupo_id: string | null
          id: string
          observacoes: string | null
          parcela_numero: number | null
          parcela_total: number | null
          recorrencia_frequencia: string | null
          recorrencia_intervalo_dias: number | null
          recorrente: boolean
          status: Database["public"]["Enums"]["despesa_status"]
          team_member_id: string | null
          updated_at: string
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria?: string
          created_at?: string
          data: string
          deleted_at?: string | null
          descricao: string
          evento_id?: string | null
          forma_pagamento?: Database["public"]["Enums"]["payment_method"]
          grupo_id?: string | null
          id?: string
          observacoes?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          recorrencia_frequencia?: string | null
          recorrencia_intervalo_dias?: number | null
          recorrente?: boolean
          status?: Database["public"]["Enums"]["despesa_status"]
          team_member_id?: string | null
          updated_at?: string
          user_id: string
          valor?: number
        }
        Update: {
          categoria?: string
          created_at?: string
          data?: string
          deleted_at?: string | null
          descricao?: string
          evento_id?: string | null
          forma_pagamento?: Database["public"]["Enums"]["payment_method"]
          grupo_id?: string | null
          id?: string
          observacoes?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          recorrencia_frequencia?: string | null
          recorrencia_intervalo_dias?: number | null
          recorrente?: boolean
          status?: Database["public"]["Enums"]["despesa_status"]
          team_member_id?: string | null
          updated_at?: string
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "despesas_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_team_member_fk"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
        ]
      }
      entregas: {
        Row: {
          cliente_id: string | null
          created_at: string
          data_ensaio: string | null
          data_entrada_em_edicao: string | null
          data_entrada_ensaio_agendado: string | null
          data_entrada_ensaio_realizado: string | null
          data_entrada_entregue: string | null
          data_entrada_previa_enviada: string | null
          data_entrada_pronto_para_entrega: string | null
          data_entrega_final: string | null
          data_entrega_prevista: string | null
          data_previa_prevista: string | null
          deleted_at: string | null
          etapa: Database["public"]["Enums"]["entrega_etapa"]
          event_id: string | null
          id: string
          lead_id: string | null
          link_galeria: string | null
          observacoes: string | null
          service_id: string | null
          stage_id: string | null
          titulo: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cliente_id?: string | null
          created_at?: string
          data_ensaio?: string | null
          data_entrada_em_edicao?: string | null
          data_entrada_ensaio_agendado?: string | null
          data_entrada_ensaio_realizado?: string | null
          data_entrada_entregue?: string | null
          data_entrada_previa_enviada?: string | null
          data_entrada_pronto_para_entrega?: string | null
          data_entrega_final?: string | null
          data_entrega_prevista?: string | null
          data_previa_prevista?: string | null
          deleted_at?: string | null
          etapa?: Database["public"]["Enums"]["entrega_etapa"]
          event_id?: string | null
          id?: string
          lead_id?: string | null
          link_galeria?: string | null
          observacoes?: string | null
          service_id?: string | null
          stage_id?: string | null
          titulo?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cliente_id?: string | null
          created_at?: string
          data_ensaio?: string | null
          data_entrada_em_edicao?: string | null
          data_entrada_ensaio_agendado?: string | null
          data_entrada_ensaio_realizado?: string | null
          data_entrada_entregue?: string | null
          data_entrada_previa_enviada?: string | null
          data_entrada_pronto_para_entrega?: string | null
          data_entrega_final?: string | null
          data_entrega_prevista?: string | null
          data_previa_prevista?: string | null
          deleted_at?: string | null
          etapa?: Database["public"]["Enums"]["entrega_etapa"]
          event_id?: string | null
          id?: string
          lead_id?: string | null
          link_galeria?: string | null
          observacoes?: string | null
          service_id?: string | null
          stage_id?: string | null
          titulo?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entregas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entregas_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "delivery_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      equipamento_alocacoes: {
        Row: {
          created_at: string
          equipamento_id: string
          event_id: string | null
          fim: string
          id: string
          inicio: string
          observacoes: string | null
          quantidade: number
          situacao: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          equipamento_id: string
          event_id?: string | null
          fim: string
          id?: string
          inicio: string
          observacoes?: string | null
          quantidade?: number
          situacao?: string
          user_id: string
        }
        Update: {
          created_at?: string
          equipamento_id?: string
          event_id?: string | null
          fim?: string
          id?: string
          inicio?: string
          observacoes?: string | null
          quantidade?: number
          situacao?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipamento_alocacoes_equipamento_id_fkey"
            columns: ["equipamento_id"]
            isOneToOne: false
            referencedRelation: "equipamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipamento_alocacoes_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      equipamentos: {
        Row: {
          ativo: boolean
          categoria: string | null
          created_at: string
          deleted_at: string | null
          desmontagem_min: number
          id: string
          montagem_min: number
          nome: string
          observacoes: string | null
          quantidade: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          categoria?: string | null
          created_at?: string
          deleted_at?: string | null
          desmontagem_min?: number
          id?: string
          montagem_min?: number
          nome: string
          observacoes?: string | null
          quantidade?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          ativo?: boolean
          categoria?: string | null
          created_at?: string
          deleted_at?: string | null
          desmontagem_min?: number
          id?: string
          montagem_min?: number
          nome?: string
          observacoes?: string | null
          quantidade?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      event_team_members: {
        Row: {
          created_at: string
          event_id: string
          id: string
          team_member_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          team_member_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          team_member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_team_members_event_fk"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_team_members_member_fk"
            columns: ["team_member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          cliente_id: string | null
          created_at: string
          data_evento: string
          data_fim: string | null
          deleted_at: string | null
          descricao: string | null
          google_event_id: string | null
          id: string
          lead_id: string | null
          local: string | null
          responsavel_proprio: boolean
          service_id: string | null
          tipo: string
          titulo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cliente_id?: string | null
          created_at?: string
          data_evento: string
          data_fim?: string | null
          deleted_at?: string | null
          descricao?: string | null
          google_event_id?: string | null
          id?: string
          lead_id?: string | null
          local?: string | null
          responsavel_proprio?: boolean
          service_id?: string | null
          tipo?: string
          titulo: string
          user_id: string
        }
        Update: {
          cliente_id?: string | null
          created_at?: string
          data_evento?: string
          data_fim?: string | null
          deleted_at?: string | null
          descricao?: string | null
          google_event_id?: string | null
          id?: string
          lead_id?: string | null
          local?: string | null
          responsavel_proprio?: boolean
          service_id?: string | null
          tipo?: string
          titulo?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      galleries: {
        Row: {
          cliente_id: string | null
          cover_media_id: string | null
          cover_position_x: number
          cover_position_y: number
          created_at: string
          deleted_at: string | null
          download_enabled: boolean
          download_quality: string
          entrega_id: string | null
          event_date: string | null
          expires_at: string | null
          gallery_type: Database["public"]["Enums"]["gallery_type"]
          id: string
          lead_id: string | null
          media_count: number
          name: string
          password_hash: string | null
          published_at: string | null
          selection_finalized_at: string | null
          selection_limit: number | null
          slug: string
          status: Database["public"]["Enums"]["gallery_status"]
          storage_bytes: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cliente_id?: string | null
          cover_media_id?: string | null
          cover_position_x?: number
          cover_position_y?: number
          created_at?: string
          deleted_at?: string | null
          download_enabled?: boolean
          download_quality?: string
          entrega_id?: string | null
          event_date?: string | null
          expires_at?: string | null
          gallery_type?: Database["public"]["Enums"]["gallery_type"]
          id?: string
          lead_id?: string | null
          media_count?: number
          name: string
          password_hash?: string | null
          published_at?: string | null
          selection_finalized_at?: string | null
          selection_limit?: number | null
          slug: string
          status?: Database["public"]["Enums"]["gallery_status"]
          storage_bytes?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          cliente_id?: string | null
          cover_media_id?: string | null
          cover_position_x?: number
          cover_position_y?: number
          created_at?: string
          deleted_at?: string | null
          download_enabled?: boolean
          download_quality?: string
          entrega_id?: string | null
          event_date?: string | null
          expires_at?: string | null
          gallery_type?: Database["public"]["Enums"]["gallery_type"]
          id?: string
          lead_id?: string | null
          media_count?: number
          name?: string
          password_hash?: string | null
          published_at?: string | null
          selection_finalized_at?: string | null
          selection_limit?: number | null
          slug?: string
          status?: Database["public"]["Enums"]["gallery_status"]
          storage_bytes?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "galleries_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "galleries_entrega_id_fkey"
            columns: ["entrega_id"]
            isOneToOne: false
            referencedRelation: "entregas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "galleries_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      gallery_favorites: {
        Row: {
          created_at: string
          gallery_id: string
          id: string
          media_id: string
          visitor_session_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          gallery_id: string
          id?: string
          media_id: string
          visitor_session_id: string
        }
        Update: {
          created_at?: string
          gallery_id?: string
          id?: string
          media_id?: string
          visitor_session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gallery_favorites_gallery_id_fkey"
            columns: ["gallery_id"]
            isOneToOne: false
            referencedRelation: "galleries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_favorites_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "gallery_media"
            referencedColumns: ["id"]
          },
        ]
      }
      gallery_media: {
        Row: {
          captured_at: string | null
          created_at: string
          filename: string
          gallery_id: string
          height: number | null
          id: string
          is_cover: boolean
          is_disabled: boolean
          media_type: string
          original_key: string | null
          preview_key: string | null
          preview_size_bytes: number
          processing_error: string | null
          processing_status: Database["public"]["Enums"]["gallery_media_status"]
          section_id: string | null
          size_bytes: number
          sort_order: number
          thumbnail_key: string | null
          thumbnail_size_bytes: number
          updated_at: string
          uploaded_at: string | null
          user_id: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          captured_at?: string | null
          created_at?: string
          filename: string
          gallery_id: string
          height?: number | null
          id?: string
          is_cover?: boolean
          is_disabled?: boolean
          media_type?: string
          original_key?: string | null
          preview_key?: string | null
          preview_size_bytes?: number
          processing_error?: string | null
          processing_status?: Database["public"]["Enums"]["gallery_media_status"]
          section_id?: string | null
          size_bytes?: number
          sort_order?: number
          thumbnail_key?: string | null
          thumbnail_size_bytes?: number
          updated_at?: string
          uploaded_at?: string | null
          user_id: string
          width?: number | null
        }
        Update: {
          captured_at?: string | null
          created_at?: string
          filename?: string
          gallery_id?: string
          height?: number | null
          id?: string
          is_cover?: boolean
          is_disabled?: boolean
          media_type?: string
          original_key?: string | null
          preview_key?: string | null
          preview_size_bytes?: number
          processing_error?: string | null
          processing_status?: Database["public"]["Enums"]["gallery_media_status"]
          section_id?: string | null
          size_bytes?: number
          sort_order?: number
          thumbnail_key?: string | null
          thumbnail_size_bytes?: number
          updated_at?: string
          uploaded_at?: string | null
          user_id?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "gallery_media_gallery_id_fkey"
            columns: ["gallery_id"]
            isOneToOne: false
            referencedRelation: "galleries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_media_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "gallery_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      gallery_sections: {
        Row: {
          created_at: string
          gallery_id: string
          id: string
          name: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          gallery_id: string
          id?: string
          name: string
          sort_order?: number
          user_id: string
        }
        Update: {
          created_at?: string
          gallery_id?: string
          id?: string
          name?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gallery_sections_gallery_id_fkey"
            columns: ["gallery_id"]
            isOneToOne: false
            referencedRelation: "galleries"
            referencedColumns: ["id"]
          },
        ]
      }
      gallery_selections: {
        Row: {
          created_at: string
          gallery_id: string
          id: string
          media_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          gallery_id: string
          id?: string
          media_id: string
        }
        Update: {
          created_at?: string
          gallery_id?: string
          id?: string
          media_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gallery_selections_gallery_id_fkey"
            columns: ["gallery_id"]
            isOneToOne: false
            referencedRelation: "galleries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_selections_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "gallery_media"
            referencedColumns: ["id"]
          },
        ]
      }
      google_calendar_connections: {
        Row: {
          access_token: string
          calendar_id: string
          created_at: string
          google_email: string
          id: string
          refresh_token: string
          scope: string | null
          token_expires_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          calendar_id?: string
          created_at?: string
          google_email: string
          id?: string
          refresh_token: string
          scope?: string | null
          token_expires_at: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          calendar_id?: string
          created_at?: string
          google_email?: string
          id?: string
          refresh_token?: string
          scope?: string | null
          token_expires_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      inbox_conversations: {
        Row: {
          ad_clicked_at: string | null
          ad_ctwa_clid: string | null
          ad_source_id: string | null
          ad_source_type: string | null
          ad_source_url: string | null
          ai_enabled: boolean | null
          assigned_to: string | null
          contact_jid: string | null
          contact_lid: string | null
          contact_name: string | null
          contact_number: string
          created_at: string
          id: string
          instance_id: string | null
          is_group: boolean | null
          last_message: string | null
          lead_id: string | null
          status: Database["public"]["Enums"]["inbox_status"]
          unread_count: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ad_clicked_at?: string | null
          ad_ctwa_clid?: string | null
          ad_source_id?: string | null
          ad_source_type?: string | null
          ad_source_url?: string | null
          ai_enabled?: boolean | null
          assigned_to?: string | null
          contact_jid?: string | null
          contact_lid?: string | null
          contact_name?: string | null
          contact_number: string
          created_at?: string
          id?: string
          instance_id?: string | null
          is_group?: boolean | null
          last_message?: string | null
          lead_id?: string | null
          status?: Database["public"]["Enums"]["inbox_status"]
          unread_count?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          ad_clicked_at?: string | null
          ad_ctwa_clid?: string | null
          ad_source_id?: string | null
          ad_source_type?: string | null
          ad_source_url?: string | null
          ai_enabled?: boolean | null
          assigned_to?: string | null
          contact_jid?: string | null
          contact_lid?: string | null
          contact_name?: string | null
          contact_number?: string
          created_at?: string
          id?: string
          instance_id?: string | null
          is_group?: boolean | null
          last_message?: string | null
          lead_id?: string | null
          status?: Database["public"]["Enums"]["inbox_status"]
          unread_count?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inbox_conversations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      inbox_messages: {
        Row: {
          body: string | null
          conversation_id: string
          created_at: string
          direction: string
          id: string
          is_note: boolean | null
          media_filename: string | null
          media_mime_type: string | null
          media_url: string | null
          read: boolean | null
          timestamp: string | null
          type: string | null
          user_id: string
          whatsapp_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          conversation_id: string
          created_at?: string
          direction: string
          id?: string
          is_note?: boolean | null
          media_filename?: string | null
          media_mime_type?: string | null
          media_url?: string | null
          read?: boolean | null
          timestamp?: string | null
          type?: string | null
          user_id: string
          whatsapp_message_id?: string | null
        }
        Update: {
          body?: string | null
          conversation_id?: string
          created_at?: string
          direction?: string
          id?: string
          is_note?: boolean | null
          media_filename?: string | null
          media_mime_type?: string | null
          media_url?: string | null
          read?: boolean | null
          timestamp?: string | null
          type?: string | null
          user_id?: string
          whatsapp_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inbox_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "inbox_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      inbox_quick_replies: {
        Row: {
          body: string
          created_at: string | null
          id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string | null
          id?: string
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string | null
          id?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      inbox_triggers: {
        Row: {
          active: boolean | null
          campanha: string | null
          created_at: string
          id: string
          keyword: string
          origem: string | null
          subcanal: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          campanha?: string | null
          created_at?: string
          id?: string
          keyword: string
          origem?: string | null
          subcanal?: string | null
          user_id: string
        }
        Update: {
          active?: boolean | null
          campanha?: string | null
          created_at?: string
          id?: string
          keyword?: string
          origem?: string | null
          subcanal?: string | null
          user_id?: string
        }
        Relationships: []
      }
      interesse_options: {
        Row: {
          created_at: string
          id: string
          nome: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          user_id?: string
        }
        Relationships: []
      }
      lead_admin_tags: {
        Row: {
          admin_id: string
          color: string
          created_at: string
          id: string
          lead_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          color: string
          created_at?: string
          id?: string
          lead_id: string
          updated_at?: string
        }
        Update: {
          admin_id?: string
          color?: string
          created_at?: string
          id?: string
          lead_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_admin_tags_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_history: {
        Row: {
          created_at: string
          field_label: string
          field_name: string
          id: string
          lead_id: string
          new_value: string | null
          old_value: string | null
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          field_label: string
          field_name: string
          id?: string
          lead_id: string
          new_value?: string | null
          old_value?: string | null
          source?: string
          user_id: string
        }
        Update: {
          created_at?: string
          field_label?: string
          field_name?: string
          id?: string
          lead_id?: string
          new_value?: string | null
          old_value?: string | null
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_history_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_notes: {
        Row: {
          content: string
          created_at: string
          id: string
          lead_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          lead_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          lead_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_notes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_stage_history: {
        Row: {
          created_at: string
          entered_at: string
          from_stage_id: string | null
          from_stage_name: string | null
          from_stage_role: string | null
          id: string
          lead_id: string
          source: string
          to_stage_id: string | null
          to_stage_name: string
          to_stage_role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entered_at: string
          from_stage_id?: string | null
          from_stage_name?: string | null
          from_stage_role?: string | null
          id?: string
          lead_id: string
          source: string
          to_stage_id?: string | null
          to_stage_name: string
          to_stage_role: string
          user_id: string
        }
        Update: {
          created_at?: string
          entered_at?: string
          from_stage_id?: string | null
          from_stage_name?: string | null
          from_stage_role?: string | null
          id?: string
          lead_id?: string
          source?: string
          to_stage_id?: string | null
          to_stage_name?: string
          to_stage_role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_stage_history_from_stage_id_fkey"
            columns: ["from_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_stage_history_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_stage_history_to_stage_id_fkey"
            columns: ["to_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_tasks: {
        Row: {
          cliente_id: string | null
          completed: boolean
          completed_at: string | null
          created_at: string
          description: string | null
          due_date: string
          due_time: string | null
          id: string
          is_cadence: boolean
          lead_id: string | null
          task_number: number
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cliente_id?: string | null
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string
          due_time?: string | null
          id?: string
          is_cadence?: boolean
          lead_id?: string | null
          task_number?: number
          title: string
          user_id: string
        }
        Update: {
          cliente_id?: string | null
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string
          due_time?: string | null
          id?: string
          is_cadence?: boolean
          lead_id?: string | null
          task_number?: number
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_tasks_cliente_fk"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_tasks_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          ai_paused: boolean | null
          budget: string | null
          cadencia_1: string | null
          cadencia_2: string | null
          cadencia_3: string | null
          cadencia_4: string | null
          cadencia_5: string | null
          campanha: string | null
          city: string | null
          created_at: string
          created_via: string
          data_contato: string | null
          data_entrada_contato_iniciado: string | null
          data_entrada_contrato_enviado: string | null
          data_entrada_fechado_ganho: string | null
          data_entrada_fechado_perdido: string | null
          data_entrada_follow_up: string | null
          data_entrada_novo_lead: string | null
          data_entrada_proposta_enviada: string | null
          data_entrada_triagem_feita: string | null
          data_evento: string | null
          data_fechamento: string | null
          data_pedido: string | null
          data_proposta: string | null
          deleted_at: string | null
          follow_up_1: string | null
          follow_up_2: string | null
          follow_up_3: string | null
          follow_up_4: string | null
          follow_up_5: string | null
          id: string
          iniciar_atendimento: boolean
          interesse: string | null
          last_message_at: string | null
          motivo_perda: string | null
          nome: string
          observacao_perda: string | null
          origem: string | null
          package_id: string | null
          stage_id: string | null
          status: Database["public"]["Enums"]["lead_status"]
          subcanal: string | null
          triagem_at: string | null
          unread_count: number | null
          updated_at: string
          user_id: string
          valor: number | null
          whatsapp: string
          whatsapp_instance_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_paused?: boolean | null
          budget?: string | null
          cadencia_1?: string | null
          cadencia_2?: string | null
          cadencia_3?: string | null
          cadencia_4?: string | null
          cadencia_5?: string | null
          campanha?: string | null
          city?: string | null
          created_at?: string
          created_via?: string
          data_contato?: string | null
          data_entrada_contato_iniciado?: string | null
          data_entrada_contrato_enviado?: string | null
          data_entrada_fechado_ganho?: string | null
          data_entrada_fechado_perdido?: string | null
          data_entrada_follow_up?: string | null
          data_entrada_novo_lead?: string | null
          data_entrada_proposta_enviada?: string | null
          data_entrada_triagem_feita?: string | null
          data_evento?: string | null
          data_fechamento?: string | null
          data_pedido?: string | null
          data_proposta?: string | null
          deleted_at?: string | null
          follow_up_1?: string | null
          follow_up_2?: string | null
          follow_up_3?: string | null
          follow_up_4?: string | null
          follow_up_5?: string | null
          id?: string
          iniciar_atendimento?: boolean
          interesse?: string | null
          last_message_at?: string | null
          motivo_perda?: string | null
          nome: string
          observacao_perda?: string | null
          origem?: string | null
          package_id?: string | null
          stage_id?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          subcanal?: string | null
          triagem_at?: string | null
          unread_count?: number | null
          updated_at?: string
          user_id: string
          valor?: number | null
          whatsapp: string
          whatsapp_instance_id?: string | null
        }
        Update: {
          ai_paused?: boolean | null
          budget?: string | null
          cadencia_1?: string | null
          cadencia_2?: string | null
          cadencia_3?: string | null
          cadencia_4?: string | null
          cadencia_5?: string | null
          campanha?: string | null
          city?: string | null
          created_at?: string
          created_via?: string
          data_contato?: string | null
          data_entrada_contato_iniciado?: string | null
          data_entrada_contrato_enviado?: string | null
          data_entrada_fechado_ganho?: string | null
          data_entrada_fechado_perdido?: string | null
          data_entrada_follow_up?: string | null
          data_entrada_novo_lead?: string | null
          data_entrada_proposta_enviada?: string | null
          data_entrada_triagem_feita?: string | null
          data_evento?: string | null
          data_fechamento?: string | null
          data_pedido?: string | null
          data_proposta?: string | null
          deleted_at?: string | null
          follow_up_1?: string | null
          follow_up_2?: string | null
          follow_up_3?: string | null
          follow_up_4?: string | null
          follow_up_5?: string | null
          id?: string
          iniciar_atendimento?: boolean
          interesse?: string | null
          last_message_at?: string | null
          motivo_perda?: string | null
          nome?: string
          observacao_perda?: string | null
          origem?: string | null
          package_id?: string | null
          stage_id?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          subcanal?: string | null
          triagem_at?: string | null
          unread_count?: number | null
          updated_at?: string
          user_id?: string
          valor?: number | null
          whatsapp?: string
          whatsapp_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_whatsapp_instance_id_fkey"
            columns: ["whatsapp_instance_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      lgpd_consents: {
        Row: {
          accepted_at: string
          accepted_terms: boolean
          id: string
          marketing_consent: boolean
          terms_version: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          accepted_terms: boolean
          id?: string
          marketing_consent?: boolean
          terms_version: string
          user_agent?: string | null
          user_id?: string
        }
        Update: {
          accepted_at?: string
          accepted_terms?: boolean
          id?: string
          marketing_consent?: boolean
          terms_version?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          created_at: string
          direction: string
          id: string
          lead_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          direction?: string
          id?: string
          lead_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          direction?: string
          id?: string
          lead_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_ad_creatives: {
        Row: {
          ad_account_id: string
          ad_id: string
          client_id: string | null
          created_at: string
          creative_type: string | null
          image_url: string | null
          permalink_url: string | null
          thumbnail_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad_account_id: string
          ad_id: string
          client_id?: string | null
          created_at?: string
          creative_type?: string | null
          image_url?: string | null
          permalink_url?: string | null
          thumbnail_url?: string | null
          updated_at?: string
        }
        Update: {
          ad_account_id?: string
          ad_id?: string
          client_id?: string | null
          created_at?: string
          creative_type?: string | null
          image_url?: string | null
          permalink_url?: string | null
          thumbnail_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      meta_conversion_events: {
        Row: {
          attempts: number
          created_at: string
          ctwa_clid: string | null
          detail: string | null
          event_name: string
          event_time: string
          id: string
          lead_id: string
          sent_at: string | null
          status: string
          updated_at: string
          user_id: string
          value: number | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          ctwa_clid?: string | null
          detail?: string | null
          event_name?: string
          event_time?: string
          id?: string
          lead_id: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
          value?: number | null
        }
        Update: {
          attempts?: number
          created_at?: string
          ctwa_clid?: string | null
          detail?: string | null
          event_name?: string
          event_time?: string
          id?: string
          lead_id?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "meta_conversion_events_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_conversion_settings: {
        Row: {
          created_at: string
          dataset_id: string | null
          enabled: boolean
          page_id: string | null
          test_event_code: string | null
          updated_at: string
          updated_by: string | null
          user_id: string
          waba_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dataset_id?: string | null
          enabled?: boolean
          page_id?: string | null
          test_event_code?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id: string
          waba_id?: string | null
        }
        Update: {
          created_at?: string
          dataset_id?: string | null
          enabled?: boolean
          page_id?: string | null
          test_event_code?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string
          waba_id?: string | null
        }
        Relationships: []
      }
      meta_daily_ads: {
        Row: {
          ad_account_id: string
          ad_id: string
          ad_name: string
          adset_id: string | null
          adset_name: string
          campaign_id: string | null
          campaign_name: string
          campaign_objective: string | null
          clicks: number
          client_id: string | null
          cost_per_messaging_conversation: number | null
          cost_per_result: number | null
          cpm: number | null
          created_at: string
          ctr: number | null
          date: string
          id: string
          impressions: number
          messaging_conversations_started: number
          reach: number
          result_type: string | null
          results: number
          spend: number
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad_account_id: string
          ad_id: string
          ad_name: string
          adset_id?: string | null
          adset_name: string
          campaign_id?: string | null
          campaign_name: string
          campaign_objective?: string | null
          clicks?: number
          client_id?: string | null
          cost_per_messaging_conversation?: number | null
          cost_per_result?: number | null
          cpm?: number | null
          created_at?: string
          ctr?: number | null
          date: string
          id?: string
          impressions?: number
          messaging_conversations_started?: number
          reach?: number
          result_type?: string | null
          results?: number
          spend?: number
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          ad_account_id?: string
          ad_id?: string
          ad_name?: string
          adset_id?: string | null
          adset_name?: string
          campaign_id?: string | null
          campaign_name?: string
          campaign_objective?: string | null
          clicks?: number
          client_id?: string | null
          cost_per_messaging_conversation?: number | null
          cost_per_result?: number | null
          cpm?: number | null
          created_at?: string
          ctr?: number | null
          date?: string
          id?: string
          impressions?: number
          messaging_conversations_started?: number
          reach?: number
          result_type?: string | null
          results?: number
          spend?: number
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      package_services: {
        Row: {
          created_at: string
          id: string
          package_id: string
          service_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          package_id: string
          service_id: string
        }
        Update: {
          created_at?: string
          id?: string
          package_id?: string
          service_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "package_services_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "package_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      packages: {
        Row: {
          categoria: string | null
          created_at: string
          deleted_at: string | null
          descricao: string | null
          id: string
          is_default: boolean
          nome: string
          preco_final: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          categoria?: string | null
          created_at?: string
          deleted_at?: string | null
          descricao?: string | null
          id?: string
          is_default?: boolean
          nome: string
          preco_final?: number | null
          user_id?: string | null
        }
        Update: {
          categoria?: string | null
          created_at?: string
          deleted_at?: string | null
          descricao?: string | null
          id?: string
          is_default?: boolean
          nome?: string
          preco_final?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      photos: {
        Row: {
          created_at: string
          filename: string | null
          height: number | null
          id: string
          image_url: string
          orientation: string | null
          project_id: string
          storage_path: string | null
          upload_order: number
          user_id: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          filename?: string | null
          height?: number | null
          id?: string
          image_url: string
          orientation?: string | null
          project_id: string
          storage_path?: string | null
          upload_order?: number
          user_id: string
          width?: number | null
        }
        Update: {
          created_at?: string
          filename?: string | null
          height?: number | null
          id?: string
          image_url?: string
          orientation?: string | null
          project_id?: string
          storage_path?: string | null
          upload_order?: number
          user_id?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "photos_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          color_key: string
          created_at: string
          id: string
          legacy_status: Database["public"]["Enums"]["lead_status"] | null
          name: string
          position: number
          stage_role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color_key: string
          created_at?: string
          id?: string
          legacy_status?: Database["public"]["Enums"]["lead_status"] | null
          name: string
          position: number
          stage_role: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color_key?: string
          created_at?: string
          id?: string
          legacy_status?: Database["public"]["Enums"]["lead_status"] | null
          name?: string
          position?: number
          stage_role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          asaas_api_key: string | null
          autentique_token: string | null
          avatar_url: string | null
          bloqueado: boolean
          bloqueado_at: string | null
          cpl_limite_alerta: number | null
          cpl_limite_bom: number | null
          created_at: string
          email: string | null
          id: string
          meta_ad_account_id: string | null
          nome: string
          plano_basico: boolean
          segmento: string | null
          senha: string | null
          storage_limit_bytes: number
          storage_used_bytes: number
          ultimo_acesso: string | null
          updated_at: string
          usa_entregas: boolean | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          asaas_api_key?: string | null
          autentique_token?: string | null
          avatar_url?: string | null
          bloqueado?: boolean
          bloqueado_at?: string | null
          cpl_limite_alerta?: number | null
          cpl_limite_bom?: number | null
          created_at?: string
          email?: string | null
          id?: string
          meta_ad_account_id?: string | null
          nome: string
          plano_basico?: boolean
          segmento?: string | null
          senha?: string | null
          storage_limit_bytes?: number
          storage_used_bytes?: number
          ultimo_acesso?: string | null
          updated_at?: string
          usa_entregas?: boolean | null
          user_id: string
        }
        Update: {
          asaas_api_key?: string | null
          autentique_token?: string | null
          avatar_url?: string | null
          bloqueado?: boolean
          bloqueado_at?: string | null
          cpl_limite_alerta?: number | null
          cpl_limite_bom?: number | null
          created_at?: string
          email?: string | null
          id?: string
          meta_ad_account_id?: string | null
          nome?: string
          plano_basico?: boolean
          segmento?: string | null
          senha?: string | null
          storage_limit_bytes?: number
          storage_used_bytes?: number
          ultimo_acesso?: string | null
          updated_at?: string
          usa_entregas?: boolean | null
          user_id?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          descricao: string | null
          id: string
          nome: string
          status: string
          tipo_ensaio: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          descricao?: string | null
          id?: string
          nome: string
          status?: string
          tipo_ensaio?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          descricao?: string | null
          id?: string
          nome?: string
          status?: string
          tipo_ensaio?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      scheduled_posts: {
        Row: {
          attempts: number
          carousel_id: string
          created_at: string
          id: string
          instagram_media_id: string | null
          instagram_permalink: string | null
          last_error: string | null
          published_at: string | null
          scheduled_at: string
          social_account_id: string | null
          status: string
          timezone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          carousel_id: string
          created_at?: string
          id?: string
          instagram_media_id?: string | null
          instagram_permalink?: string | null
          last_error?: string | null
          published_at?: string | null
          scheduled_at: string
          social_account_id?: string | null
          status?: string
          timezone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          carousel_id?: string
          created_at?: string
          id?: string
          instagram_media_id?: string | null
          instagram_permalink?: string | null
          last_error?: string | null
          published_at?: string | null
          scheduled_at?: string
          social_account_id?: string | null
          status?: string
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_posts_carousel_id_fkey"
            columns: ["carousel_id"]
            isOneToOne: false
            referencedRelation: "carousels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_posts_social_account_id_fkey"
            columns: ["social_account_id"]
            isOneToOne: false
            referencedRelation: "social_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          ativo: boolean
          categoria: string
          created_at: string
          custo_interno: number | null
          deleted_at: string | null
          descricao: string | null
          duracao_horas: number | null
          fotos: string[]
          id: string
          nome: string
          precos: NonNullable<Json>
          unidade_cobranca: string
          updated_at: string
          user_id: string
          valor_base: number
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          categoria?: string
          created_at?: string
          custo_interno?: number | null
          deleted_at?: string | null
          descricao?: string | null
          duracao_horas?: number | null
          fotos?: string[]
          id?: string
          nome: string
          precos?: NonNullable<Json>
          unidade_cobranca?: string
          updated_at?: string
          user_id: string
          valor_base?: number
        }
        Update: {
          ativo?: boolean
          categoria?: string
          created_at?: string
          custo_interno?: number | null
          deleted_at?: string | null
          descricao?: string | null
          duracao_horas?: number | null
          fotos?: string[]
          id?: string
          nome?: string
          precos?: NonNullable<Json>
          unidade_cobranca?: string
          updated_at?: string
          user_id?: string
          valor_base?: number
        }
        Relationships: []
      }
      slide_photos: {
        Row: {
          created_at: string
          focus_x: number
          focus_y: number
          id: string
          photo_id: string
          position: number
          slide_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          focus_x?: number
          focus_y?: number
          id?: string
          photo_id: string
          position?: number
          slide_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          focus_x?: number
          focus_y?: number
          id?: string
          photo_id?: string
          position?: number
          slide_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "slide_photos_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "photos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "slide_photos_slide_id_fkey"
            columns: ["slide_id"]
            isOneToOne: false
            referencedRelation: "carousel_slides"
            referencedColumns: ["id"]
          },
        ]
      }
      social_accounts: {
        Row: {
          access_token: string | null
          account_type: string | null
          created_at: string
          id: string
          instagram_user_id: string | null
          profile_picture_url: string | null
          provider: string
          status: string
          token_expires_at: string | null
          updated_at: string
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          account_type?: string | null
          created_at?: string
          id?: string
          instagram_user_id?: string | null
          profile_picture_url?: string | null
          provider?: string
          status?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
          username?: string | null
        }
        Update: {
          access_token?: string | null
          account_type?: string | null
          created_at?: string
          id?: string
          instagram_user_id?: string | null
          profile_picture_url?: string | null
          provider?: string
          status?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
      team_members: {
        Row: {
          ativo: boolean
          created_at: string
          deleted_at: string | null
          funcao: string | null
          id: string
          nome: string
          telefone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          deleted_at?: string | null
          funcao?: string | null
          id?: string
          nome: string
          telefone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          deleted_at?: string | null
          funcao?: string | null
          id?: string
          nome?: string
          telefone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_access_log: {
        Row: {
          created_at: string
          dia: string
          hits: number
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dia: string
          hits?: number
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dia?: string
          hits?: number
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      webhook_logs: {
        Row: {
          created_at: string | null
          event: string | null
          id: string
          instance_key: string | null
          payload: Json | null
          processed: boolean | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          event?: string | null
          id?: string
          instance_key?: string | null
          payload?: Json | null
          processed?: boolean | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          event?: string | null
          id?: string
          instance_key?: string | null
          payload?: Json | null
          processed?: boolean | null
          user_id?: string | null
        }
        Relationships: []
      }
      whatsapp_bio_links: {
        Row: {
          message: string
          phone: string
          slug: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          message: string
          phone: string
          slug: string
          user_id: string
        }
        Update: {
          message?: string
          phone?: string
          slug?: string
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_cloud_accounts: {
        Row: {
          access_token: string
          business_id: string | null
          created_at: string
          display_phone_number: string | null
          instance_id: string
          is_coexistence: boolean
          last_inbound_at: string | null
          phone_number_id: string
          token_expires_at: string | null
          updated_at: string
          user_id: string
          verified_name: string | null
          waba_id: string
          webhook_subscribed_at: string | null
        }
        ComputedFields: never
        Insert: {
          access_token: string
          business_id?: string | null
          created_at?: string
          display_phone_number?: string | null
          instance_id: string
          is_coexistence?: boolean
          last_inbound_at?: string | null
          phone_number_id: string
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
          verified_name?: string | null
          waba_id: string
          webhook_subscribed_at?: string | null
        }
        Update: {
          access_token?: string
          business_id?: string | null
          created_at?: string
          display_phone_number?: string | null
          instance_id?: string
          is_coexistence?: boolean
          last_inbound_at?: string | null
          phone_number_id?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
          verified_name?: string | null
          waba_id?: string
          webhook_subscribed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_cloud_accounts_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_instances: {
        Row: {
          api_key: string | null
          base_url: string | null
          created_at: string | null
          id: string
          instance_key: string | null
          name: string
          phone_number: string | null
          provider: string
          qr_code: string | null
          qr_code_updated_at: string | null
          status: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          api_key?: string | null
          base_url?: string | null
          created_at?: string | null
          id?: string
          instance_key?: string | null
          name: string
          phone_number?: string | null
          provider?: string
          qr_code?: string | null
          qr_code_updated_at?: string | null
          status?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          api_key?: string | null
          base_url?: string | null
          created_at?: string | null
          id?: string
          instance_key?: string | null
          name?: string
          phone_number?: string | null
          provider?: string
          qr_code?: string | null
          qr_code_updated_at?: string | null
          status?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      academy_modules: { Args: Record<PropertyKey, never>; Returns: string[] }
      admin_list_crm_access: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_manage_crm_access: {
        Args: {
          p_action: string
          p_days?: number
          p_note?: string
          p_user_id: string
        }
        Returns: Json
      }
      admin_usage_metrics: {
        Args: { month_start: string }
        Returns: {
          acessou_no_mes: boolean
          agenda: number
          clientes: number
          contratos: number
          dias_ativos: number
          email: string
          entregas: number
          estudio: number
          financeiro: number
          inbox: number
          leads: number
          nome: string
          pipeline: number
          tarefas: number
          ultimo_acesso: string
          user_id: string
        }[]
      }
      create_pipeline_stage: {
        Args: {
          _color_key: string
          _name: string
          _role?: string
          _user_id: string
        }
        Returns: {
          color_key: string
          created_at: string
          id: string
          legacy_status: Database["public"]["Enums"]["lead_status"] | null
          name: string
          position: number
          stage_role: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "pipeline_stages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_pipeline_stage: { Args: { _id: string }; Returns: undefined }
      ensure_default_delivery_stages: {
        Args: { _user_id: string }
        Returns: undefined
      }
      ensure_default_pipeline_stages: {
        Args: { _user_id: string }
        Returns: undefined
      }
      equipamentos_disponiveis: {
        Args: { _fim: string; _inicio: string; _user_id: string }
        Returns: {
          categoria: string
          disponivel: number
          em_uso: number
          equipamento_id: string
          nome: string
          quantidade: number
        }[]
      }
      finalize_gallery_selection: {
        Args: { _gallery_id: string }
        Returns: Json
      }
      get_crm_account_access: { Args: { p_user_id?: string }; Returns: Json }
      get_inbox_analysis_sample: {
        Args: { p_entry_message: string; p_user_id: string }
        Returns: Json
      }
      get_public_gallery: {
        Args: { _slug: string }
        Returns: {
          download_enabled: boolean
          event_date: string
          has_password: boolean
          media_count: number
          name: string
        }[]
      }
      has_active_crm_access: { Args: { p_user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      inbox_search_normalize: { Args: { p_text: string }; Returns: string }
      purge_old_webhook_logs: {
        Args: { p_batch?: number; p_keep_days?: number }
        Returns: number
      }
      reopen_gallery_selection: {
        Args: { _gallery_id: string }
        Returns: undefined
      }
      reorder_pipeline_stages: {
        Args: { _ids: string[]; _user_id: string }
        Returns: undefined
      }
      resolve_whatsapp_bio_link: {
        Args: { p_slug: string }
        Returns: {
          message: string
          phone: string
        }[]
      }
      search_inbox_messages: {
        Args: { p_term: string; p_user_id: string }
        Returns: {
          body: string
          conversation_id: string
          created_at: string
          timestamp: string
        }[]
      }
      set_gallery_password: {
        Args: { _gallery_id: string; _password: string }
        Returns: undefined
      }
      toggle_gallery_selection: {
        Args: { _gallery_id: string; _media_id: string; _selected: boolean }
        Returns: Json
      }
      update_pipeline_stage: {
        Args: { _color_key?: string; _id: string; _name?: string }
        Returns: {
          color_key: string
          created_at: string
          id: string
          legacy_status: Database["public"]["Enums"]["lead_status"] | null
          name: string
          position: number
          stage_role: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "pipeline_stages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      verify_gallery_password: {
        Args: { _gallery_id: string; _password: string }
        Returns: boolean
      }
      whatsapp_match_key: { Args: { raw: string }; Returns: string }
    }
    Enums: {
      app_role: "admin" | "user" | "tester" | "estudio"
      cobranca_status: "aguardando" | "paga" | "vencida"
      cobranca_tipo: "unica" | "parcela" | "recorrente"
      despesa_status: "paga" | "prevista"
      entrega_etapa:
        | "Ensaio Agendado"
        | "Ensaio Realizado"
        | "Prévia enviada"
        | "Em edição"
        | "Entregue"
        | "Pronto para entrega"
      gallery_media_status: "pending" | "processing" | "ready" | "failed"
      gallery_status: "draft" | "published" | "expired" | "archived"
      gallery_type: "delivery" | "selection"
      inbox_status: "pending_ai" | "open" | "closed"
      lead_status:
        | "Novo Lead"
        | "Contato Iniciado"
        | "Fechado Perdido"
        | "Triagem Feita"
        | "Proposta Enviada"
        | "Follow-up"
        | "Fechado Ganho"
        | "Contrato Enviado"
      payment_method: "pix" | "cartao" | "boleto" | "transferencia" | "dinheiro"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user", "tester", "estudio"],
      cobranca_status: ["aguardando", "paga", "vencida"],
      cobranca_tipo: ["unica", "parcela", "recorrente"],
      despesa_status: ["paga", "prevista"],
      entrega_etapa: [
        "Ensaio Agendado",
        "Ensaio Realizado",
        "Prévia enviada",
        "Em edição",
        "Entregue",
        "Pronto para entrega",
      ],
      gallery_media_status: ["pending", "processing", "ready", "failed"],
      gallery_status: ["draft", "published", "expired", "archived"],
      gallery_type: ["delivery", "selection"],
      inbox_status: ["pending_ai", "open", "closed"],
      lead_status: [
        "Novo Lead",
        "Contato Iniciado",
        "Fechado Perdido",
        "Triagem Feita",
        "Proposta Enviada",
        "Follow-up",
        "Fechado Ganho",
        "Contrato Enviado",
      ],
      payment_method: ["pix", "cartao", "boleto", "transferencia", "dinheiro"],
    },
  },
} as const
