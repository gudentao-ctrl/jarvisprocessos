import type { PesquisaPergunta } from "./nps-types";

export type SurveyAnswer = { valor_nota?: number; valor_texto?: string };

export function nextSurveyQuestionIndex(current: number, answered: number, total: number): number {
  return current === answered && current < total - 1 ? current + 1 : current;
}

export function isSurveyAnswerComplete(question: PesquisaPergunta, answer?: SurveyAnswer): boolean {
  if (!question.obrigatorio) return true;
  if (!answer) return false;
  if (question.tipo_resposta === "rating" || question.tipo_resposta === "nps_score") {
    const min = question.tipo_resposta === "rating" ? 1 : 0;
    const max = question.tipo_resposta === "rating" ? 5 : 10;
    return answer.valor_nota !== undefined && Number.isInteger(answer.valor_nota)
      && answer.valor_nota >= min && answer.valor_nota <= max;
  }
  return Boolean(answer.valor_texto?.trim());
}

export function firstMissingSurveyAnswer(questions: PesquisaPergunta[], answers: Record<string, SurveyAnswer>): number {
  return questions.findIndex((question) => !isSurveyAnswerComplete(question, answers[question.id]));
}