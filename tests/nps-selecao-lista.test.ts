import { describe, expect, it } from "vitest";
import {
  computeBalancedPercentages,
  formatSelecaoListaForExport,
  normalizePesquisa,
  parseSelecaoListaItems,
  sortPerguntasByOrdem,
} from "../src/lib/nps-storage";
import type { Pesquisa } from "../src/lib/nps-types";

describe("NPS/eNPS seleção em lista, múltipla escolha, Outros e ordenação", () => {
  it("preserva múltipla escolha salva diretamente na pergunta sem configuração legada", () => {
    const normalized = normalizePesquisa({
      id: "p1", titulo: "Pesquisa", tipo: "nps", status: "ativa",
      url_hash: "abc12345678901234567890", created_at: "2026-12-02T00:00:00Z",
      perguntas: [{ id: "q1", ordem: 1, titulo_pergunta: "Motivos", tipo_resposta: "selecao_lista", obrigatorio: true, multipla_escolha: true, opcoes_lista: ["Preço", "Qualidade"] }],
    });
    expect(normalized.perguntas?.[0]?.multipla_escolha).toBe(true);
  });

  it("ordena perguntas por ordem crescente mesmo quando retornam fora de ordem do banco", () => {
    const sorted = sortPerguntasByOrdem([
      { id: "q3", ordem: 3, titulo_pergunta: "Terceira", tipo_resposta: "text_open", obrigatorio: false },
      { id: "q1", ordem: 1, titulo_pergunta: "Primeira", tipo_resposta: "nps_score", obrigatorio: true },
      { id: "q2", ordem: 2, titulo_pergunta: "Segunda", tipo_resposta: "selecao_lista", obrigatorio: true },
    ]);

    expect(sorted.map((q) => q.id)).toEqual(["q1", "q2", "q3"]);
  });

  it("preserva flag multipla_escolha a partir de config_visual.multipla_escolha_ids e ordena perguntas", () => {
    const pesquisa: Pesquisa = {
      id: "p1",
      titulo: "Pesquisa Teste",
      tipo: "nps",
      status: "ativa",
      url_hash: "abc12345678901234567890",
      created_at: new Date().toISOString(),
      config_visual: {
        multipla_escolha_ids: ["q2"],
      },
      perguntas: [
        {
          id: "q2",
          ordem: 2,
          titulo_pergunta: "Quais motivos?",
          tipo_resposta: "selecao_lista",
          obrigatorio: true,
          opcoes_lista: ["Preço", "Atendimento", "Outros"],
        },
        {
          id: "q1",
          ordem: 1,
          titulo_pergunta: "Nota NPS",
          tipo_resposta: "nps_score",
          obrigatorio: true,
        },
      ],
    };

    const normalized = normalizePesquisa(pesquisa);
    expect(normalized.perguntas?.map((q) => q.id)).toEqual(["q1", "q2"]);
    expect(normalized.perguntas?.[1]?.multipla_escolha).toBe(true);
    expect(normalized.perguntas?.[0]?.multipla_escolha).toBe(false);
  });

  it("interpreta seleção única, múltipla escolha e texto personalizado em Outros", () => {
    const opcoes = ["Atendimento", "Qualidade", "Outros"];

    expect(parseSelecaoListaItems("Qualidade", opcoes)).toEqual([{ option: "Qualidade" }]);

    expect(parseSelecaoListaItems("Outros: Prazo de entrega", opcoes)).toEqual([
      { option: "Outros", customText: "Prazo de entrega" },
    ]);

    expect(
      parseSelecaoListaItems(JSON.stringify(["Atendimento", "Outros: Suporte técnico"]), opcoes),
    ).toEqual([
      { option: "Atendimento" },
      { option: "Outros", customText: "Suporte técnico" },
    ]);

    expect(
      formatSelecaoListaForExport(JSON.stringify(["Atendimento", "Outros: Suporte técnico"])),
    ).toBe("Atendimento, Outros: Suporte técnico");
  });

  it("calcula percentuais balanceados fechando em exatamente 100% para múltipla escolha", () => {
    const p1 = computeBalancedPercentages([1, 1, 1]);
    expect(p1.reduce((a, b) => a + b, 0)).toBe(100);

    const p2 = computeBalancedPercentages([8, 7, 5, 0]);
    expect(p2).toEqual([40, 35, 25, 0]);
    expect(p2.reduce((a, b) => a + b, 0)).toBe(100);

    expect(computeBalancedPercentages([0, 0])).toEqual([0, 0]);
  });
});
