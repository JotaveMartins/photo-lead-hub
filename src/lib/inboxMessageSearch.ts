export interface InboxMessageMatch {
  body: string;
  sentAt: string;
}

interface SearchMessage {
  conversation_id: string | null;
  body: string | null;
  timestamp: string | null;
  created_at: string;
}

export const buildInboxMessageMatches = (messages: SearchMessage[]) => {
  const matches = new Map<string, InboxMessageMatch>();
  for (const message of messages) {
    if (!message.conversation_id || !message.body) continue;
    // Synced history may be inserted much later than the message was sent.
    const sentAt = message.timestamp ?? message.created_at;
    const previous = matches.get(message.conversation_id);
    if (!previous || new Date(sentAt).getTime() > new Date(previous.sentAt).getTime()) {
      matches.set(message.conversation_id, { body: message.body, sentAt });
    }
  }
  return matches;
};

const ACCENTED = "áàâãäåéèêëíìîïóòôõöúùûüçñ";
const PLAIN = "aaaaaaeeeeiiiiooooouuuucn";

/** Minúsculas e sem acento, igual à busca do banco ("ola" acha "Olá"). Mantém o tamanho do texto. */
export const normalizeSearchText = (text: string) => {
  let out = "";
  for (const ch of text) {
    const lower = ch.toLowerCase();
    const single = lower.length === ch.length ? lower : ch;
    const i = ACCENTED.indexOf(single);
    out += i === -1 ? single : PLAIN[i];
  }
  return out;
};

/** Posições do termo no texto, ignorando maiúsculas e acentos. */
export const findSearchMatches = (text: string, term: string) => {
  const t = normalizeSearchText(term.trim());
  if (!t) return [] as Array<[number, number]>;
  const haystack = normalizeSearchText(text);
  const found: Array<[number, number]> = [];
  let from = 0;
  while (from <= haystack.length) {
    const idx = haystack.indexOf(t, from);
    if (idx === -1) break;
    found.push([idx, idx + t.length]);
    from = idx + t.length;
  }
  return found;
};
