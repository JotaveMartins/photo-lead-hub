-- Equipamentos da conta e onde cada um está alocado (evento, pré-reserva ou manutenção).
-- Pensado para a IA de atendimento consultar disponibilidade depois.

CREATE TABLE IF NOT EXISTS public.equipamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 120),
  categoria text CHECK (categoria IS NULL OR length(categoria) <= 80),
  quantidade integer NOT NULL DEFAULT 1 CHECK (quantidade BETWEEN 1 AND 10000),
  montagem_min integer NOT NULL DEFAULT 0 CHECK (montagem_min BETWEEN 0 AND 2880),
  desmontagem_min integer NOT NULL DEFAULT 0 CHECK (desmontagem_min BETWEEN 0 AND 2880),
  observacoes text CHECK (observacoes IS NULL OR length(observacoes) <= 2000),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE INDEX IF NOT EXISTS equipamentos_user_idx ON public.equipamentos (user_id) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.equipamento_alocacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  equipamento_id uuid NOT NULL REFERENCES public.equipamentos(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.events(id) ON DELETE CASCADE,
  quantidade integer NOT NULL DEFAULT 1 CHECK (quantidade BETWEEN 1 AND 10000),
  inicio timestamptz NOT NULL,
  fim timestamptz NOT NULL,
  situacao text NOT NULL DEFAULT 'reservado' CHECK (situacao IN ('pre_reserva', 'reservado', 'manutencao')),
  observacoes text CHECK (observacoes IS NULL OR length(observacoes) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (fim > inicio),
  CHECK (situacao = 'manutencao' OR event_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS equipamento_alocacoes_periodo_idx ON public.equipamento_alocacoes (user_id, inicio, fim);
CREATE INDEX IF NOT EXISTS equipamento_alocacoes_event_idx ON public.equipamento_alocacoes (event_id);

ALTER TABLE public.equipamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipamento_alocacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.equipamentos, public.equipamento_alocacoes FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.equipamentos, public.equipamento_alocacoes TO authenticated;

DROP POLICY IF EXISTS equipamentos_account ON public.equipamentos;
CREATE POLICY equipamentos_account ON public.equipamentos
FOR ALL TO authenticated
USING ((user_id = auth.uid() AND public.has_active_crm_access(user_id)) OR public.has_role(auth.uid(), 'admin'))
WITH CHECK ((user_id = auth.uid() AND public.has_active_crm_access(user_id)) OR public.has_role(auth.uid(), 'admin'));

-- A alocação só vale se o equipamento e o evento forem da mesma conta da alocação.
DROP POLICY IF EXISTS equipamento_alocacoes_account ON public.equipamento_alocacoes;
CREATE POLICY equipamento_alocacoes_account ON public.equipamento_alocacoes
FOR ALL TO authenticated
USING ((user_id = auth.uid() AND public.has_active_crm_access(user_id)) OR public.has_role(auth.uid(), 'admin'))
WITH CHECK (
  ((user_id = auth.uid() AND public.has_active_crm_access(user_id)) OR public.has_role(auth.uid(), 'admin'))
  AND EXISTS (SELECT 1 FROM public.equipamentos e WHERE e.id = equipamento_id AND e.user_id = equipamento_alocacoes.user_id)
  AND (event_id IS NULL OR EXISTS (SELECT 1 FROM public.events ev WHERE ev.id = event_id AND ev.user_id = equipamento_alocacoes.user_id))
);

-- Quanto de cada equipamento está livre numa janela. Soma tudo que encosta na janela
-- (conservador: duas reservas em horários diferentes dentro da janela contam juntas).
-- SECURITY INVOKER: o RLS continua valendo para quem chama pelo frontend; o backend
-- (IA de atendimento) chama com a chave de serviço e passa o dono da conta.
CREATE OR REPLACE FUNCTION public.equipamentos_disponiveis(_user_id uuid, _inicio timestamptz, _fim timestamptz)
RETURNS TABLE (equipamento_id uuid, nome text, categoria text, quantidade integer, em_uso integer, disponivel integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
  SELECT e.id, e.nome, e.categoria, e.quantidade,
    COALESCE(SUM(a.quantidade), 0)::integer AS em_uso,
    GREATEST(e.quantidade - COALESCE(SUM(a.quantidade), 0), 0)::integer AS disponivel
  FROM public.equipamentos e
  LEFT JOIN public.equipamento_alocacoes a
    ON a.equipamento_id = e.id
   AND a.inicio < _fim + make_interval(mins => e.desmontagem_min)
   AND a.fim > _inicio - make_interval(mins => e.montagem_min)
  WHERE e.user_id = _user_id AND e.deleted_at IS NULL AND e.ativo AND _fim > _inicio
  GROUP BY e.id
  ORDER BY e.nome;
$$;
REVOKE ALL ON FUNCTION public.equipamentos_disponiveis(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.equipamentos_disponiveis(uuid, timestamptz, timestamptz) TO authenticated, service_role;

-- Mesmo bloqueio de conta inativa das outras tabelas do CRM.
DO $$ DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['equipamentos', 'equipamento_alocacoes'] LOOP
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'guard_crm_authenticated_write')
       AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'crm_active_write' AND tgrelid = format('public.%I', t)::regclass) THEN
      EXECUTE format('CREATE TRIGGER crm_active_write BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.guard_crm_authenticated_write()', t);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = 'crm_active_access') THEN
      EXECUTE format('CREATE POLICY crm_active_access ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.has_active_crm_access(auth.uid())) WITH CHECK (public.has_active_crm_access(auth.uid()))', t);
    END IF;
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
