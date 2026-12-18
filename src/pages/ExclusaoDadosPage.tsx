import { Link } from "react-router-dom";
import { LGPD_CONTACT } from "@/lib/lgpdTerms";
import logo from "@/assets/logo.png";

const Step = ({ n, title, children }: { n: number; title: string; children: React.ReactNode }) => (
  <li className="flex gap-4 rounded-xl border border-border bg-card p-5">
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">{n}</span>
    <div className="space-y-1.5 text-sm text-muted-foreground">
      <h2 className="font-display text-base font-semibold text-foreground">{title}</h2>
      {children}
    </div>
  </li>
);

/** Página pública com as instruções de exclusão de dados (exigida pela Meta para o app do WhatsApp). */
const ExclusaoDadosPage = () => (
  <div className="min-h-screen bg-background px-4 py-10 sm:py-16">
    <main className="mx-auto max-w-3xl space-y-8">
      <header className="space-y-3 text-center">
        <img src={logo} alt="CRM" className="mx-auto h-14 w-14 object-contain" />
        <h1 className="font-display text-3xl font-semibold text-foreground">Exclusão de dados</h1>
        <p className="mx-auto max-w-xl text-sm text-muted-foreground">
          Como remover a conexão do CRM Avanzo com o WhatsApp, Facebook e Instagram e pedir a exclusão dos seus dados.
        </p>
      </header>

      <ol className="space-y-3">
        <Step n={1} title="Desconectar o WhatsApp e as redes no CRM">
          <p>
            Entre no CRM, abra <strong>WhatsApp</strong> ou <strong>Integrações</strong> no menu e use Desconectar ou Excluir na conexão.
            O CRM para de receber e enviar mensagens por ela na mesma hora.
          </p>
        </Step>
        <Step n={2} title="Remover o acesso do app na Meta">
          <p>
            No Facebook, acesse Configurações e privacidade, Configurações, <strong>Integrações comerciais</strong> (ou Apps e sites),
            selecione <strong>Api Oficial Avanzo</strong> e clique em Remover. No Meta Business Suite, também é possível remover o app em
            Configurações, Integrações, Apps conectados.
          </p>
        </Step>
        <Step n={3} title="Pedir a exclusão dos dados">
          <p>
            Para apagar conversas, contatos e demais dados ligados à sua conta, faça o pedido {LGPD_CONTACT}, informando o e-mail de
            acesso ao CRM e o número de WhatsApp conectado.
          </p>
          <p>
            Confirmamos o pedido e concluímos a exclusão em até 15 dias, salvo dados que a lei nos obriga a guardar
            (por exemplo, registros fiscais), que ficam apenas pelo prazo legal.
          </p>
        </Step>
      </ol>

      <p className="text-center text-xs text-muted-foreground">
        Veja também os <Link to="/termos" className="text-primary hover:underline">Termos de Uso e Política de Privacidade</Link>.
      </p>
    </main>
  </div>
);

export default ExclusaoDadosPage;
