// Validação de nome e WhatsApp dos leads do site.
// Usada no pop-up (navegador) e na rota /api/leads (servidor): mesma regra nos dois lados.

// DDDs que existem no Brasil (Anatel)
const DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19,
  21, 22, 24, 27, 28,
  31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49,
  51, 53, 54, 55,
  61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79,
  81, 82, 83, 84, 85, 86, 87, 88, 89,
  91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

export type ResultadoTelefone =
  | { ok: true; digitos: string; formatado: string }
  | { ok: false; erro: string };

/**
 * Normaliza e valida um celular brasileiro (WhatsApp).
 * Aceita com ou sem +55 e com ou sem máscara. Um celular antigo de 8 dígitos
 * (que começa com 6, 7, 8 ou 9) ganha o 9 na frente; fixo é recusado.
 */
export function validarCelular(entrada: string): ResultadoTelefone {
  let d = (entrada ?? "").replace(/\D/g, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) d = d.slice(2);
  if (d.startsWith("0") && d.length === 12) d = d.slice(1); // 0 de discagem antes do DDD

  const erroGeral = "Digite um WhatsApp válido com DDD, ex.: (63) 99999-9999.";
  if (d.length === 10) {
    if (!/[6-9]/.test(d[2])) return { ok: false, erro: "Esse parece um telefone fixo. Digite seu celular com WhatsApp." };
    d = d.slice(0, 2) + "9" + d.slice(2);
  }
  if (d.length !== 11) return { ok: false, erro: erroGeral };
  if (!DDDS.has(Number(d.slice(0, 2)))) return { ok: false, erro: "DDD inválido. Confira o código da sua cidade." };
  if (d[2] !== "9") return { ok: false, erro: "Celular precisa começar com 9 depois do DDD, ex.: (63) 99999-9999." };

  const local = d.slice(3); // 8 dígitos depois do 9
  const sequencias = "0123456789012345678909876543210987654321";
  if (/^(\d)\1+$/.test(local) || sequencias.includes(local)) return { ok: false, erro: erroGeral };

  return { ok: true, digitos: d, formatado: `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` };
}

export type ResultadoNome = { ok: true; nome: string } | { ok: false; erro: string };

const PALAVRAS_TESTE = new Set([
  "teste", "testes", "test", "testando", "asdf", "asd", "qwe", "qwerty", "abc", "xxx",
  "fulano", "ciclano", "beltrano", "nome", "nada", "ninguem", "ninguém", "sim", "nao", "não",
]);
const LIGACOES = new Set(["e", "d", "de", "da", "do", "das", "dos", "di", "du", "del", "van", "von"]);

/**
 * Nome real: só letras (com acento), espaço, hífen, apóstrofo ou ponto;
 * primeiro nome com pelo menos 2 letras e vogal; sem letra repetida 3 vezes seguidas;
 * sem palavras sem vogal ("vdd", "rtgf") nem textos de teste.
 */
export function validarNome(entrada: string): ResultadoNome {
  const nome = (entrada ?? "").replace(/\s+/g, " ").trim();
  const erro = "Digite seu nome de verdade, ex.: Carlos Silva.";
  if (nome.length < 2 || nome.length > 80) return { ok: false, erro };
  if (!/^[\p{L}][\p{L}\s'’.-]*$/u.test(nome)) return { ok: false, erro: "O nome deve ter só letras, sem números ou símbolos." };

  const palavras = nome
    .toLowerCase()
    .split(" ")
    .map((p) => p.replace(/[.'’-]/g, ""))
    .filter(Boolean);
  if (!palavras.length || palavras[0].length < 2) return { ok: false, erro };

  const temVogal = (p: string) => /[aeiouyáàâãéêíóôõúü]/.test(p);
  for (const p of palavras) {
    if (/(\p{L})\1\1/u.test(p)) return { ok: false, erro };
    if (p.length >= 2 && !LIGACOES.has(p) && !temVogal(p)) return { ok: false, erro };
    if (/[^aeiouyáàâãéêíóôõúü]{5,}/.test(p)) return { ok: false, erro };
  }
  if (palavras.every((p) => PALAVRAS_TESTE.has(p))) return { ok: false, erro };

  return { ok: true, nome };
}
