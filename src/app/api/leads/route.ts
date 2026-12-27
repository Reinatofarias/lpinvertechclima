import { NextResponse, after } from "next/server";
import { banco } from "@/lib/sistema/db";
import { voltouPeloSite } from "@/lib/sistema/crmServidor";
import { origemDoLead } from "@/lib/sistema/clientes";
import { validarCelular, validarNome } from "@/lib/validacaoLead";
import { enviarAviso } from "@/lib/sistema/push";
import { enviarParaMake } from "@/lib/makeWebhook";

// Recebe o lead do pop-up do site: valida, repassa para o Make (planilha) e grava no CRM.
// Público, sem login: só cria/atualiza o lead e nunca devolve dados.
// O WhatsApp continua sendo aberto pelo navegador depois da resposta.

const txt = (x: unknown, max = 200) => {
  const s = typeof x === "string" ? x.trim().slice(0, max) : "";
  return s || null;
};

export async function POST(request: Request) {
  let b: Record<string, unknown> = {};
  try {
    const raw = await request.text();
    if (raw.length > 8000) return NextResponse.json({ ok: false }, { status: 413 });
    b = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  // mesma regra do pop-up: nome real e celular brasileiro válido (WhatsApp)
  const nomeOk = validarNome(txt(b.nome, 120) ?? "");
  const telOk = validarCelular(txt(b.telefone, 30) ?? "");
  if (!nomeOk.ok || !telOk.ok) return NextResponse.json({ ok: false }, { status: 400 });
  const nome = nomeOk.nome;
  const telefone = telOk.formatado;
  const digitos = telOk.digitos;

  const utm = {
    utm_source: txt(b.utm_source),
    utm_medium: txt(b.utm_medium),
    utm_campaign: txt(b.utm_campaign),
    utm_term: txt(b.utm_term),
    utm_content: txt(b.utm_content),
    gclid: txt(b.gclid) ?? txt(b.gbraid) ?? txt(b.wbraid),
  };
  // o Google Ads trata cada código de clique de um jeito: guarda qual deles veio
  const clique = txt(b.gclid) ? "gclid" : txt(b.gbraid) ? "gbraid" : txt(b.wbraid) ? "wbraid" : null;
  const origem = origemDoLead(utm);
  const pagina = txt(b.nome_pagina, 80);

  // 1. Make / planilha: mesmo payload de antes, com nome e telefone já corrigidos.
  // Vai antes do banco para a planilha não depender do sistema interno.
  const pmoc = (txt(b.pagina_origem, 300) ?? "").includes("pmoc-palmas") || pagina === "PMOC Palmas";
  const makeOk = await enviarParaMake(pmoc, { ...b, nome, telefone });

  // 2. CRM interno
  try {
    const db = await banco();
    // ignora envios repetidos do mesmo telefone em 2 minutos (clique duplo)
    const repetido = await db`
      select 1 from leads_site where telefone = ${digitos} and criado_em > now() - interval '2 minutes' limit 1`;
    if (repetido.length) return NextResponse.json({ ok: true, make: makeOk });

    let [cliente] = await db<{ id: number }[]>`
      select id from clientes where telefone_digitos = ${digitos} order by id limit 1`;
    const jaEraCliente = Boolean(cliente);
    if (!cliente) {
      [cliente] = await db<{ id: number }[]>`
        insert into clientes (nome, telefone, telefone_digitos, status, etapa, etapa_em, origem, origem_detalhe)
        values (${nome}, ${telefone}, ${digitos}, 'lead', 'novo', now(), ${origem},
          ${db.json({ ...utm, pagina, pagina_url: txt(b.pagina_origem, 300), campanha: txt(b.campanha) })})
        returning id`;
    }
    // histórico do CRM (quem já era cliente ou tinha sido descartado volta para "Novos")
    await db`insert into crm_atividades (cliente_id, tipo, texto, usuario)
      values (${cliente.id}, 'site', ${`${jaEraCliente ? "Chamou de novo" : "Chegou"} pelo site · ${origem}${pagina ? ` · ${pagina}` : ""}`}, 'Site')`;
    if (jaEraCliente) await voltouPeloSite(db, cliente.id);
    await db`
      insert into leads_site (cliente_id, nome, telefone, pagina, origem, campanha,
        utm_source, utm_medium, utm_campaign, utm_term, utm_content, gclid, dados)
      values (${cliente.id}, ${nome}, ${digitos}, ${pagina}, ${origem}, ${txt(b.campanha)},
        ${utm.utm_source}, ${utm.utm_medium}, ${utm.utm_campaign}, ${utm.utm_term}, ${utm.utm_content}, ${utm.gclid},
        ${db.json({ local: txt(b.origem), url: txt(b.pagina_origem, 300), clique })})`;
    // avisa no celular da equipe (depois de responder, sem atrasar o site)
    const clienteId = cliente.id;
    after(() =>
      enviarAviso(db, {
        titulo: jaEraCliente ? "Cliente voltou a chamar pelo site" : "Novo lead do site",
        corpo: `${nome} · ${origem}${pagina ? ` · ${pagina}` : ""}`,
        url: `/sistema/clientes/${clienteId}`,
        tag: `lead-${clienteId}`,
      }).catch(() => 0),
    );
    return NextResponse.json({ ok: true, make: makeOk });
  } catch (e) {
    console.error("[leads]", e);
    // se o Make recebeu, o lead não se perdeu: o site segue para o WhatsApp
    return NextResponse.json({ ok: makeOk, make: makeOk }, { status: makeOk ? 200 : 500 });
  }
}
