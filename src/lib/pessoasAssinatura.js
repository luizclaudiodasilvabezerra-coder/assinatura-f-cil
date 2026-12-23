// Rayane e Tamires continuam assinando como signatárias, mas não podem ser
// escolhidas como destinatárias de um envelope novo.
const BLOQUEADOS_DESTINATARIO_NOMES = ["RAYANE", "TAMIRES"];
const BLOQUEADOS_DESTINATARIO_EMAILS = ["nf@logmam.com.br", "faturas@logmam.com.br"];

const norm = (s) => (s || "").trim().toLowerCase();

// Pessoas que não podem ser destinatárias do envelope.
export const naoPodeSerDestinatario = (pessoa = {}) =>
  BLOQUEADOS_DESTINATARIO_NOMES.includes((pessoa.nome || "").trim().toUpperCase()) ||
  BLOQUEADOS_DESTINATARIO_EMAILS.includes(norm(pessoa.email));

// Todos que podem assinar como signatário (gestor).
export const pessoasSignatarios = (cadastros) =>
  (cadastros || []).filter((c) => ["signatario", "destinatario", "ambos"].includes(c.tipo));

// Quem pode ser escolhido como destinatário.
export const pessoasDestinatarios = (cadastros) =>
  pessoasSignatarios(cadastros).filter((c) => !naoPodeSerDestinatario(c));