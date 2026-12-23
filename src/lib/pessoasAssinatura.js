// Rayane e Tamires não assinam envelopes: não podem ser gestor (signatário)
// nem destinatário de um envelope novo.
const BLOQUEADOS_NOMES = ["RAYANE", "TAMIRES"];
const BLOQUEADOS_EMAILS = ["nf@logmam.com.br", "faturas@logmam.com.br"];

const norm = (s) => (s || "").trim().toLowerCase();

export const naoPodeAssinar = (pessoa = {}) =>
  BLOQUEADOS_NOMES.includes((pessoa.nome || "").trim().toUpperCase()) ||
  BLOQUEADOS_EMAILS.includes(norm(pessoa.email));

// Pessoas que podem assinar como gestor ou receber como destinatário.
export const pessoasAssinaveis = (cadastros) =>
  (cadastros || []).filter(
    (c) => ["signatario", "destinatario", "ambos"].includes(c.tipo) && !naoPodeAssinar(c)
  );