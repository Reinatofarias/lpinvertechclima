"use client";

import { useEffect, useState } from "react";
import type { Pessoa } from "@/lib/sistema/tipos";
import { api } from "./financeiro/comum";

/** Equipe (pessoas do sistema): técnicos e quem lança. */
export function usePessoas() {
  const [pessoas, setPessoas] = useState<Array<Pessoa & { tecnico?: boolean; comissao_pct?: number }>>([]);
  useEffect(() => {
    api<{ pessoas: Array<Pessoa & { tecnico?: boolean; comissao_pct?: number }> }>("/api/fin/cadastros")
      .then((j) => setPessoas(j.pessoas))
      .catch(() => {});
  }, []);
  return pessoas;
}
