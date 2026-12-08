import { supabase } from "@/integrations/supabase/client";
import {
  Pesquisa,
  PesquisaPergunta,
  PesquisaResposta,
  PesquisaRespostaItem,
  NpsRelatorioConsolidado,
  ConfigVisualPesquisa,
} from "./nps-types";

// Survey links contain only a random invitation token, never definitions or responses.
export function compressSurveyToHash(survey: Partial<Pesquisa>): string { return survey.url_hash || ""; }
export function decompressSurveyFromHash(_hash: string): Pesquisa | null { return null; }
export function generatePublicSurveyLink(survey: Pesquisa, origin?: string): string {
  return `${origin || (typeof window !== "undefined" ? window.location.origin : "")}/p/${survey.url_hash}`;
}
export const NPS_REALTIME_CHANNEL = "maia_nps_sync_hub_v1";

export function parseSelecaoListaItems(
  valorTexto: string,
  opcoesLista: string[] = [],
): Array<{ option: string; customText?: string }> {
  const trimmed = valorTexto.trim();
  if (!trimmed) return [];

  let rawItems: string[] = [trimmed];
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        rawItems = parsed.map((x) => String(x).trim()).filter(Boolean);
      }
    } catch {
      rawItems = [trimmed];
    }
  }

  return rawItems.map((raw) => {
    const exact = opcoesLista.find((opt) => opt === raw);
    if (exact) return { option: exact };

    const prefixed = opcoesLista.find((opt) => raw.startsWith(`${opt}:`));
    if (prefixed) {
      return {
        option: prefixed,
        customText: raw.slice(prefixed.length + 1).trim(),
      };
    }

    const colonIdx = raw.indexOf(":");
    if (colonIdx > 0) {
      const prefix = raw.slice(0, colonIdx).trim();
      const normPrefix = prefix
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      if (normPrefix.startsWith("outro")) {
        return {
          option: prefix,
          customText: raw.slice(colonIdx + 1).trim(),
        };
      }
    }

    return { option: raw };
  });
}

export function computeBalancedPercentages(counts: number[]): number[] {
  const total = counts.reduce((acc, c) => acc + Math.max(0, c), 0);
  if (total <= 0) return counts.map(() => 0);

  const exact = counts.map((c, idx) => {
    const val = (Math.max(0, c) / total) * 100;
    const floored = Math.floor(val);
    return { idx, floored, remainder: val - floored };
  });

  let remaining = 100 - exact.reduce((acc, item) => acc + item.floored, 0);
  const byRemainder = [...exact].sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < byRemainder.length && remaining > 0; i++) {
    if (counts[byRemainder[i].idx] > 0) {
      exact[byRemainder[i].idx].floored += 1;
      remaining -= 1;
    }
  }

  return exact.map((item) => item.floored);
}

export function formatSelecaoListaForExport(valorTexto: string): string {
  const trimmed = valorTexto.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((x) => String(x).trim()).filter(Boolean).join(", ");
      }
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

// ---------------------------------------------------------------------------
// CÁLCULO DO SCORE NPS E DISTRIBUIÇÃO
// ---------------------------------------------------------------------------
export function calcularNpsScores(respostasNotas: number[]) {
  if (!respostasNotas || respostasNotas.length === 0) {
    return {
      scoreNps: 0,
      total: 0,
      promotores: 0,
      neutros: 0,
      detratores: 0,
      promotoresPct: 0,
      neutrosPct: 0,
      detratoresPct: 0,
      zona: "Crítico" as const,
    };
  }

  let promotores = 0;
  let neutros = 0;
  let detratores = 0;

  respostasNotas.forEach((n) => {
    if (n >= 9) promotores++;
    else if (n >= 7) neutros++;
    else detratores++;
  });

  const total = respostasNotas.length;
  const promotoresPct = Math.round((promotores / total) * 100);
  const neutrosPct = Math.round((neutros / total) * 100);
  const detratoresPct = Math.round((detratores / total) * 100);

  // Score NPS = % Promotores - % Detratores (escala de -100 a +100)
  const scoreNps = promotoresPct - detratoresPct;

  let zona: "Excelente" | "Muito Bom" | "Razoável" | "Crítico" = "Crítico";
  if (scoreNps >= 75) zona = "Excelente";
  else if (scoreNps >= 50) zona = "Muito Bom";
  else if (scoreNps >= 0) zona = "Razoável";
  else zona = "Crítico";

  return {
    scoreNps,
    total,
    promotores,
    neutros,
    detratores,
    promotoresPct,
    neutrosPct,
    detratoresPct,
    zona,
  };
}

// Higieniza configurações visuais para garantir integridade e retrocompatibilidade
function sanitizeSurveyConfigVisual(cv?: any): ConfigVisualPesquisa {
  if (!cv || typeof cv !== "object") return {};
  const clean = { ...cv };
  const sanitizeColor = (val: any, fallback: string) => {
    if (!val || typeof val !== "string") return fallback;
    const t = val.trim();
    if (t.includes("NaN") || !/^#[0-9a-fA-F]{3,8}$/.test(t.startsWith("#") ? t : `#${t}`)) {
      return fallback;
    }
    return t.startsWith("#") ? t : `#${t}`;
  };

  if (clean.cor_fundo || clean.bg_color) {
    const raw = clean.cor_fundo || clean.bg_color;
    const isDark = typeof raw === "string" && (raw.includes("NaN0f") || raw.includes("000000") || raw.toLowerCase().includes("#3e"));
    const fixed = sanitizeColor(raw, isDark ? "#121212" : "#FFF8F5");
    clean.cor_fundo = fixed;
    clean.bg_color = fixed;
  }
  if (clean.cor_primaria || clean.primary_color) {
    const fixed = sanitizeColor(clean.cor_primaria || clean.primary_color, "#E05A10");
    clean.cor_primaria = fixed;
    clean.primary_color = fixed;
  }
  if (clean.cor_texto || clean.text_color) {
    const fixed = sanitizeColor(clean.cor_texto || clean.text_color, "#1F2937");
    clean.cor_texto = fixed;
    clean.text_color = fixed;
  }
  if (clean.card_bg_color || clean.cor_card) {
    const fixed = sanitizeColor(clean.card_bg_color || clean.cor_card, "");
    if (fixed) {
      clean.card_bg_color = fixed;
      clean.cor_card = fixed;
    }
  }
  return clean;
}

export function sortPerguntasByOrdem(perguntas?: PesquisaPergunta[]): PesquisaPergunta[] {
  if (!Array.isArray(perguntas)) return [];
  return [...perguntas].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
}

export function normalizePesquisa(p: Pesquisa): Pesquisa {
  const cv = sanitizeSurveyConfigVisual(p.config_visual);
  const multiIds = new Set<string>(Array.isArray(cv.multipla_escolha_ids) ? cv.multipla_escolha_ids : []);
  const perguntas = sortPerguntasByOrdem(p.perguntas).map((q) => ({
    ...q,
    multipla_escolha: Boolean(q.multipla_escolha || multiIds.has(q.id)),
  }));
  return {
    ...p,
    config_visual: cv,
    perguntas,
  };
}

// ---------------------------------------------------------------------------
// OPERAÇÕES DE PESQUISA (CRUD)
// ---------------------------------------------------------------------------
export async function getPesquisasList(companyId?: string | null): Promise<Pesquisa[]> {
  let query = supabase.from("pesquisas").select("*, perguntas:pesquisa_perguntas(*)").order("created_at", { ascending: false });
  if (companyId) query = query.eq("empresa_id", companyId);
  const { data, error } = await query;
  if (error) throw new Error("Não foi possível carregar as pesquisas.");
  return enrichPesquisas((data || []).map((row: any) => normalizePesquisa(row as unknown as Pesquisa)));
}

export async function getPesquisaByHash(token: string): Promise<Pesquisa | null> {
  if (token.length < 20 || token.length > 200 || token.startsWith("s_")) return null;
  const { data, error } = await supabase.rpc("get_public_survey", { _token: token });
  if (error) throw new Error("Não foi possível carregar a pesquisa.");
  const p = data as unknown as Pesquisa | null;
  return p ? normalizePesquisa(p) : null;
}

export async function getPesquisaById(id: string): Promise<Pesquisa | null> {
  const { data, error } = await supabase.from("pesquisas").select("*, perguntas:pesquisa_perguntas(*)").eq("id", id).maybeSingle();
  if (error) throw new Error("Não foi possível carregar a pesquisa.");
  const p = data as unknown as Pesquisa | null;
  return p ? normalizePesquisa(p) : null;
}

export async function savePesquisa(payload: Partial<Pesquisa>): Promise<Pesquisa> {
  const empresaId = payload.empresa_id || payload.company_id;
  if (!empresaId) throw new Error("Selecione a empresa da pesquisa.");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const perguntas = (payload.perguntas || []).map((q, index) => ({
    ...q,
    id: uuid.test(q.id || "") ? q.id! : crypto.randomUUID(),
    ordem: index + 1,
    multipla_escolha: Boolean(q.multipla_escolha),
  }));
  const multiplaEscolhaIds = perguntas.filter((q) => q.multipla_escolha).map((q) => q.id);
  const sanitizedVisual: ConfigVisualPesquisa = {
    ...sanitizeSurveyConfigVisual(payload.config_visual),
    multipla_escolha_ids: multiplaEscolhaIds,
  };
  const definition = { id: payload.id || crypto.randomUUID(), empresa_id: empresaId, titulo: payload.titulo || "Nova pesquisa", descricao: payload.descricao || "", tipo: payload.tipo || "nps", status: payload.status || "ativa", config_visual: sanitizedVisual, perguntas };
  const { data: id, error } = await supabase.rpc("save_survey_definition", { _survey: definition as any });
  if (error) throw new Error("Não foi possível salvar a pesquisa e suas perguntas. Confira suas permissões.");
  const row = await getPesquisaById(id);
  if (!row) throw new Error("Pesquisa salva, mas indisponível para leitura.");
  return row;
}

export async function deletePesquisa(id: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("delete_survey", { _id: id });
  if (error || !data) throw new Error("Não foi possível excluir a pesquisa.");
  return true;
}

// Apaga somente as respostas coletadas desta pesquisa; as permissões do banco decidem quem pode apagar.
export async function resetRespostasPesquisa(pesquisaId: string): Promise<boolean> {
  const { error } = await supabase.from("pesquisa_respostas").delete().eq("pesquisa_id", pesquisaId);
  if (error) throw new Error("Não foi possível apagar os dados preenchidos desta pesquisa.");
  return true;
}

export async function getRespostasByPesquisa(id: string): Promise<PesquisaResposta[]> {
  const { data, error } = await supabase.from("pesquisa_respostas").select("*, itens:pesquisa_respostas_itens(*)").eq("pesquisa_id", id).order("created_at", { ascending: false });
  if (error) throw new Error("Não foi possível consultar as respostas.");
  return (data || []) as unknown as PesquisaResposta[];
}

export async function saveRespostaPublica(token: string, itens: Array<{ pergunta_id: string; valor_nota?: number | null; valor_texto?: string | null }>): Promise<boolean> {
  const key = `jarvis_survey_session_${token}`;
  let sessionId = localStorage.getItem(key);
  if (!sessionId) { sessionId = crypto.randomUUID(); localStorage.setItem(key, sessionId); }
  const { error } = await supabase.rpc("submit_public_survey", { _token: token, _session_id: sessionId, _items: itens as any });
  if (error) {
    if (error.message.includes("já registrada")) {
      throw new Error("Resposta já registrada neste navegador.");
    }
    if (error.message.includes("Responda todas as perguntas obrigatórias")) {
      throw new Error("Não foi possível enviar. Responda todas as perguntas obrigatórias e tente novamente.");
    }
    throw new Error(error.message || "Não foi possível enviar as respostas. Tente novamente.");
  }
  return true;
}

export function filterRespostasByDateRange(
  respostas: PesquisaResposta[],
  dateRange?: { startDate?: string; endDate?: string },
): PesquisaResposta[] {
  const startDate = dateRange?.startDate?.trim() || "";
  const endDate = dateRange?.endDate?.trim() || "";
  if (!startDate && !endDate) return respostas;

  const startMs = startDate ? new Date(`${startDate}T00:00:00`).getTime() : null;
  const endMs = endDate ? new Date(`${endDate}T23:59:59.999`).getTime() : null;

  return respostas.filter((r) => {
    const createdMs = new Date(r.created_at).getTime();
    if (Number.isNaN(createdMs)) return false;
    if (startMs !== null && !Number.isNaN(startMs) && createdMs < startMs) return false;
    if (endMs !== null && !Number.isNaN(endMs) && createdMs > endMs) return false;
    return true;
  });
}

export function buildRelatorioConsolidado(
  pesquisa: Pesquisa,
  todasRespostas: PesquisaResposta[],
  dateRange?: { startDate?: string; endDate?: string },
): NpsRelatorioConsolidado {
  const respostas = filterRespostasByDateRange(todasRespostas, dateRange);
  const perguntas = pesquisa.perguntas || [];

  // Localiza a pergunta principal de NPS (0 a 10)
  const perguntaNps = perguntas.find((p) => p.tipo_resposta === "nps_score") || perguntas[0];

  const notasNps: number[] = [];
  const distribuicaoNotas: Record<number, number> = {};
  for (let i = 0; i <= 10; i++) distribuicaoNotas[i] = 0;

  respostas.forEach((resp) => {
    const itemNps = resp.itens.find((it) => it.pergunta_id === perguntaNps?.id);
    if (itemNps && typeof itemNps.valor_nota === "number") {
      notasNps.push(itemNps.valor_nota);
      distribuicaoNotas[itemNps.valor_nota] = (distribuicaoNotas[itemNps.valor_nota] || 0) + 1;
    }
  });

  const scores = calcularNpsScores(notasNps);

  // Análise detalhada de cada pergunta
  const perguntasResultados = perguntas.map((perg) => {
    if (perg.tipo_resposta === "nps_score") {
      return {
        pergunta: perg,
        distribuicao: distribuicaoNotas,
      };
    } else if (perg.tipo_resposta === "rating") {
      const distRating: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      let soma = 0;
      let count = 0;

      respostas.forEach((r) => {
        const it = r.itens.find((i) => i.pergunta_id === perg.id);
        if (it && typeof it.valor_nota === "number" && it.valor_nota >= 1 && it.valor_nota <= 5) {
          distRating[it.valor_nota] = (distRating[it.valor_nota] || 0) + 1;
          soma += it.valor_nota;
          count++;
        }
      });

      return {
        pergunta: perg,
        distribuicao: distRating,
        mediaRating: count > 0 ? Math.round((soma / count) * 10) / 10 : 0,
      };
    } else if (perg.tipo_resposta === "selecao_lista") {
      // Lista de seleção / múltipla escolha + "Outros: texto"
      const distOpcoes: Record<string, number> = {};
      (perg.opcoes_lista || []).forEach((opc) => {
        distOpcoes[opc] = 0;
      });
      const outrosComentarios: Array<{ texto: string; data: string }> = [];

      respostas.forEach((r) => {
        const it = r.itens.find((i) => i.pergunta_id === perg.id);
        if (it && it.valor_texto && it.valor_texto.trim()) {
          const parsed = parseSelecaoListaItems(it.valor_texto, perg.opcoes_lista || []);
          parsed.forEach(({ option, customText }) => {
            distOpcoes[option] = (distOpcoes[option] || 0) + 1;
            if (customText) {
              outrosComentarios.push({
                texto: customText,
                data: r.created_at,
              });
            }
          });
        }
      });

      return {
        pergunta: perg,
        distribuicao: distOpcoes,
        outrosComentarios,
      };
    } else {
      // Texto aberto
      const comentariosTexto: Array<{ texto: string; data: string }> = [];
      respostas.forEach((r) => {
        const it = r.itens.find((i) => i.pergunta_id === perg.id);
        if (it && it.valor_texto && it.valor_texto.trim()) {
          comentariosTexto.push({
            texto: it.valor_texto.trim(),
            data: r.created_at,
          });
        }
      });

      return {
        pergunta: perg,
        comentariosTexto,
      };
    }
  });

  // Tabela bruta para Excel
  const respostasBrutas = respostas.map((r) => {
    const mapValores: Record<string, string | number> = {};
    perguntas.forEach((p) => {
      const it = r.itens.find((item) => item.pergunta_id === p.id);
      if (it) {
        if (p.tipo_resposta === "selecao_lista" && it.valor_texto) {
          mapValores[p.titulo_pergunta] = formatSelecaoListaForExport(it.valor_texto);
        } else {
          mapValores[p.titulo_pergunta] = it.valor_nota ?? it.valor_texto ?? "";
        }
      } else {
        mapValores[p.titulo_pergunta] = "";
      }
    });

    return {
      id: r.id,
      data: new Date(r.created_at).toLocaleString("pt-BR"),
      respostas: mapValores,
    };
  });

  // Mapeamento de feedbacks abertos para PesquisaRelatorioModal
  const feedbacksAbertos: Array<{ perguntaTexto: string; comentario: string; respondente?: string; data: string }> = [];
  perguntasResultados.forEach((pr: any) => {
    if (pr.comentariosTexto) {
      pr.comentariosTexto.forEach((c: { texto: string; data: string }) => {
        feedbacksAbertos.push({
          perguntaTexto: pr.pergunta.titulo_pergunta,
          comentario: c.texto,
          data: c.data,
        });
      });
    }
    if (pr.outrosComentarios) {
      pr.outrosComentarios.forEach((c: { texto: string; data: string }) => {
        feedbacksAbertos.push({
          perguntaTexto: pr.pergunta.titulo_pergunta,
          comentario: `[Outros] ${c.texto}`,
          data: c.data,
        });
      });
    }
  });

  // Mapeamento de questoesStats
  const questoesStats = perguntasResultados.map((pr: any) => {
    let tipoFormatado = "texto_aberto";
    if (pr.pergunta.tipo_resposta === "nps_score") tipoFormatado = "nps_0_10";
    else if (pr.pergunta.tipo_resposta === "rating") tipoFormatado = "escala_1_5";
    else if (pr.pergunta.tipo_resposta === "selecao_lista") tipoFormatado = "selecao_lista";

    return {
      perguntaTexto: pr.pergunta.titulo_pergunta,
      tipo: tipoFormatado,
      multiplaEscolha: Boolean(pr.pergunta.multipla_escolha),
      totalRespostas: respostas.length,
      media: pr.mediaRating ?? null,
      distribuicao: pr.distribuicao || {},
      outrosComentarios: pr.outrosComentarios || [],
    };
  });

  return {
    pesquisa,
    zona: scores.zona,
    totalRespostas: respostas.length,
    totalRespondentes: respostas.length,
    scoreNps: scores.scoreNps,
    promotores: scores.promotores,
    promotoresCount: scores.promotores,
    neutros: scores.neutros,
    neutrosCount: scores.neutros,
    detratores: scores.detratores,
    detratoresCount: scores.detratores,
    pctPromotores: scores.promotoresPct,
    promotoresPct: scores.promotoresPct,
    pctNeutros: scores.neutrosPct,
    neutrosPct: scores.neutrosPct,
    pctDetratores: scores.detratoresPct,
    detratoresPct: scores.detratoresPct,
    distribuicaoNotas,
    perguntas,
    perguntasResultados,
    questoesStats,
    feedbacksAbertos,
    respostasBrutas,
    respostasOriginais: todasRespostas,
  };
}

export async function getRelatorioConsolidado(pesquisaId: string): Promise<NpsRelatorioConsolidado | null> {
  const pesquisa = await getPesquisaById(pesquisaId);
  if (!pesquisa) return null;

  const respostas = await getRespostasByPesquisa(pesquisaId);
  return buildRelatorioConsolidado(pesquisa, respostas);
}

async function enrichPesquisas(pesquisas: Pesquisa[]): Promise<Pesquisa[]> {
  return Promise.all(pesquisas.map(async (p) => {
    const respostas = await getRespostasByPesquisa(p.id);
    const question = p.perguntas?.find((q) => q.tipo_resposta === "nps_score");
    const notes = respostas.flatMap((r) => r.itens.filter((i) => i.pergunta_id === question?.id && typeof i.valor_nota === "number").map((i) => Number(i.valor_nota)));
    const scores = calcularNpsScores(notes);
    return { ...p, company_id: p.empresa_id, hash_publico: p.url_hash, totalRespostas: respostas.length, total_respostas: respostas.length, scoreNps: notes.length ? scores.scoreNps : undefined, score_nps: notes.length ? scores.scoreNps : undefined, promotoresPct: scores.promotoresPct, neutrosPct: scores.neutrosPct, detratoresPct: scores.detratoresPct, zonaClassificacao: notes.length ? scores.zona : undefined };
  }));
}

// ---------------------------------------------------------------------------
// ALIASES PARA COMPATIBILIDADE COM A INTERFACE ADMINISTRATIVA
// ---------------------------------------------------------------------------
export const getPesquisas = getPesquisasList;

export async function getPerguntasByPesquisaId(pesquisaId: string): Promise<PesquisaPergunta[]> {
  const p = await getPesquisaById(pesquisaId);
  return p?.perguntas || [];
}

export async function toggleStatusPesquisa(id: string, status: "ativa" | "inativa"): Promise<boolean> {
  const p = await getPesquisaById(id);
  if (!p) return false;
  await savePesquisa({ ...p, status });
  return true;
}

export async function savePesquisaCompleta(
  pesquisaData: Partial<Pesquisa>,
  perguntasData: Array<Partial<PesquisaPergunta>>,
): Promise<Pesquisa> {
  const payload: Partial<Pesquisa> = {
    ...pesquisaData,
    perguntas: perguntasData.map((p, idx) => {
      let tipoResposta: any = p.tipo_resposta;
      const t = (p as any).tipo;
      if (!tipoResposta) {
        if (t === "escala_1_5") tipoResposta = "rating";
        else if (t === "texto_aberto") tipoResposta = "text_open";
        else if (t === "selecao_lista") tipoResposta = "selecao_lista";
        else tipoResposta = "nps_score";
      }

      return {
        id: p.id || `perg-${Date.now()}-${idx + 1}`,
        pesquisa_id: pesquisaData.id,
        ordem: idx + 1,
        titulo_pergunta: p.titulo_pergunta || (p as any).texto_pergunta || "Pergunta",
        tipo_resposta: tipoResposta,
        obrigatorio: p.obrigatorio ?? (p as any).obrigatoria ?? true,
        multipla_escolha: Boolean(p.multipla_escolha),
        placeholder: p.placeholder || (p as any).texto_ajuda || "",
        opcoes_lista: p.opcoes_lista || (p as any).opcoes_lista || [],
      };
    }),
  };
  return savePesquisa(payload);
}

export const calcularRelatorioPesquisa = getRelatorioConsolidado;
