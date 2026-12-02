import { describe, expect, it } from "vitest";
import { firstMissingSurveyAnswer, nextSurveyQuestionIndex } from "../src/lib/survey-answers";
import type { PesquisaPergunta } from "../src/lib/nps-types";

const questions: PesquisaPergunta[] = [
  { id: "source", ordem: 1, titulo_pergunta: "Origem", tipo_resposta: "selecao_lista", obrigatorio: true },
  { id: "rating", ordem: 2, titulo_pergunta: "Avaliação", tipo_resposta: "rating", obrigatorio: true },
  { id: "text", ordem: 3, titulo_pergunta: "Comentário", tipo_resposta: "text_open", obrigatorio: false },
  { id: "nps", ordem: 4, titulo_pergunta: "Recomendação", tipo_resposta: "nps_score", obrigatorio: true },
];

describe("envio completo de pesquisa e transições", () => {
  it("não pula uma pergunta por avanço duplicado da mesma resposta", () => {
    const once = nextSurveyQuestionIndex(0, 0, 4);
    expect(once).toBe(1);
    expect(nextSurveyQuestionIndex(once, 0, 4)).toBe(1);
  });
  it("não avança além da última pergunta", () => {
    expect(nextSurveyQuestionIndex(3, 3, 4)).toBe(3);
  });
  it("localiza uma obrigatória anterior em vez de validar só a última", () => {
    expect(firstMissingSurveyAnswer(questions, { source: { valor_texto: "Instagram" }, nps: { valor_nota: 10 } })).toBe(1);
  });
  it("aceita todas as obrigatórias preenchidas, NPS zero e opcional vazia", () => {
    expect(firstMissingSurveyAnswer(questions, { source: { valor_texto: '["Instagram","Google"]' }, rating: { valor_nota: 5 }, nps: { valor_nota: 0 } })).toBe(-1);
  });
  it("não considera espaços uma resposta obrigatória", () => {
    expect(firstMissingSurveyAnswer(questions, { source: { valor_texto: "   " }, rating: { valor_nota: 5 }, nps: { valor_nota: 10 } })).toBe(0);
  });
});