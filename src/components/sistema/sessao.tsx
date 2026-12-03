"use client";

import { createContext, useContext } from "react";

// Quem está logado, disponível para qualquer tela do sistema.
export interface SessaoCliente {
  nome: string;
  login: string;
  papel: "admin" | "tecnico";
  pessoaId: number | null;
  admin: boolean;
}

export const SessaoContexto = createContext<SessaoCliente>({ nome: "", login: "", papel: "admin", pessoaId: null, admin: true });

export const useSessao = () => useContext(SessaoContexto);
