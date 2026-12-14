/**
 * Termos de Uso, Política de Privacidade e autorização de uso em cases e anúncios.
 * Ao mudar qualquer texto com impacto jurídico, troque TERMS_VERSION: todo mundo aceita de novo.
 */
export const TERMS_VERSION = "2026-12-14";

export const LGPD_CONTACT = "pelos canais oficiais de atendimento da Avanzo Digital";

export type TermsSection = { title: string; paragraphs: string[] };

export const TERMS_SECTIONS: TermsSection[] = [
  {
    title: "1. Quem somos",
    paragraphs: [
      "O CRM Avanzo é oferecido pela Avanzo Digital. Estes termos valem para todas as pessoas que usam o CRM, o Avanzo Academy e os serviços ligados a eles.",
    ],
  },
  {
    title: "2. Dados que tratamos",
    paragraphs: [
      "Dados da sua conta: nome, e-mail, telefone, dados da empresa e informações de pagamento e contrato.",
      "Dados de uso: páginas acessadas, recursos usados, progresso nas aulas, registros de acesso e informações técnicas do navegador.",
      "Dados que você cadastra no CRM: leads, clientes, agenda, mensagens, contratos, cobranças e arquivos. Sobre esses dados você é o controlador e a Avanzo Digital atua como operadora, tratando as informações só para prestar o serviço.",
    ],
  },
  {
    title: "3. Para que usamos os dados",
    paragraphs: [
      "Prestar o serviço contratado, manter sua conta segura, dar suporte e cumprir obrigações legais e contratuais.",
      "Melhorar o nosso trabalho: analisar como o CRM e a assessoria são usados, medir resultados das estratégias aplicadas e desenvolver novos recursos. Sempre que possível usamos dados agregados ou anonimizados.",
      "Comunicar novidades, conteúdos do Academy e avisos importantes sobre a sua conta.",
    ],
  },
  {
    title: "4. Compartilhamento",
    paragraphs: [
      "Compartilhamos dados apenas com fornecedores necessários para o funcionamento do serviço (hospedagem, banco de dados, envio de mensagens, pagamentos e integrações que você conectar, como WhatsApp, Instagram e Google Agenda), sempre com obrigação de confidencialidade e segurança.",
      "Não vendemos dados pessoais.",
    ],
  },
  {
    title: "5. Suas responsabilidades",
    paragraphs: [
      "Você garante que tem base legal para cadastrar e tratar no CRM os dados dos seus leads e clientes, incluindo o consentimento para contato quando ele for exigido.",
      "Você é responsável por manter sua senha em sigilo e pelas ações feitas na sua conta.",
    ],
  },
  {
    title: "6. Segurança e retenção",
    paragraphs: [
      "Usamos controles de acesso, criptografia em trânsito e registros de auditoria para proteger os dados.",
      "Mantemos os dados enquanto a conta estiver ativa e pelo prazo necessário para cumprir obrigações legais. Depois disso, os dados são excluídos ou anonimizados.",
    ],
  },
  {
    title: "7. Seus direitos",
    paragraphs: [
      `Você pode pedir a qualquer momento confirmação, acesso, correção, portabilidade ou exclusão dos seus dados e revogar autorizações dadas, ${LGPD_CONTACT}.`,
    ],
  },
  {
    title: "8. Uso em cases, conteúdos e anúncios",
    paragraphs: [
      "Se você marcar a autorização específica, a Avanzo Digital poderá usar o nome e a marca da sua empresa, logotipo, depoimentos, imagens de trabalhos já publicados e resultados obtidos com a assessoria (como números de leads, vendas e crescimento) em cases de sucesso, apresentações, redes sociais, site e anúncios pagos.",
      "Não divulgamos dados financeiros detalhados, dados dos seus clientes nem informações sigilosas do contrato. A autorização é gratuita, vale enquanto você não revogar e pode ser retirada a qualquer momento para usos futuros.",
    ],
  },
];

export const CONSENT_TERMS_LABEL =
  "Li e aceito os Termos de Uso e a Política de Privacidade, incluindo o uso dos meus dados para prestar e melhorar o trabalho da Avanzo Digital.";

export const CONSENT_MARKETING_LABEL =
  "Autorizo a Avanzo Digital a usar o nome e a marca da minha empresa, depoimentos e resultados obtidos em cases, conteúdos e anúncios.";
