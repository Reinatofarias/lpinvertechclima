import "server-only";
import type postgres from "postgres";

// Bloqueio de login: depois de muitas senhas erradas, espera antes de aceitar outra.
type Sql = ReturnType<typeof postgres>;

const JANELA_MIN = 15;
const POR_LOGIN = 5; // erros do mesmo login no mesmo endereço
const POR_IP = 25; // erros do mesmo endereço, somando todos os logins

/** Conta a tentativa ANTES de conferir a senha (várias ao mesmo tempo não furam o limite). Devolve os minutos de espera, ou 0. */
export async function contarTentativa(db: Sql, login: string, ip: string): Promise<number> {
  let espera = 0;
  for (const [chave, max] of [[`${login.slice(0, 60)}|${ip}`, POR_LOGIN], [`ip|${ip}`, POR_IP]] as const) {
    const [t] = await db<{ falhas: number; faltam: number }[]>`
      insert into login_tentativas as t (chave, falhas, inicio) values (${chave}, 1, now())
      on conflict (chave) do update set
        falhas = case when t.inicio < now() - make_interval(mins => ${JANELA_MIN}) then 1 else t.falhas + 1 end,
        inicio = case when t.inicio < now() - make_interval(mins => ${JANELA_MIN}) then now() else t.inicio end
      returning falhas, ceil(extract(epoch from (inicio + make_interval(mins => ${JANELA_MIN}) - now())) / 60)::int as faltam`;
    if (t.falhas > max) espera = Math.max(espera, t.faltam, 1);
  }
  return espera;
}

/** Entrou: zera os erros deste login e desconta a tentativa do endereço. */
export async function limparTentativas(db: Sql, login: string, ip: string) {
  await db`delete from login_tentativas where chave = ${`${login.slice(0, 60)}|${ip}`} or inicio < now() - interval '1 day'`;
  await db`update login_tentativas set falhas = greatest(falhas - 1, 0) where chave = ${`ip|${ip}`}`;
}
