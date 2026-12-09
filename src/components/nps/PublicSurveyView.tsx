// src/components/nps/PublicSurveyView.tsx
// Componente Público e Anônimo para Resposta de Pesquisas NPS e eNPS (Estilo Typeform - One Question at a Time)

import { useState, useEffect, useMemo, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getPesquisaByHash, saveRespostaPublica } from "@/lib/nps-storage";
import { Pesquisa, PesquisaPergunta } from "@/lib/nps-types";
import { firstMissingSurveyAnswer, nextSurveyQuestionIndex } from "@/lib/survey-answers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  CheckSquare,
  Square,
  Heart,
  Send,
  Star,
  Building2,
  Lock,
} from "lucide-react";

function isOutrosOption(opcao: string): boolean {
  const norm = opcao
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return (
    norm === "outros" ||
    norm === "outro" ||
    norm.startsWith("outros ") ||
    norm.startsWith("outro ") ||
    norm.startsWith("outros(") ||
    norm.startsWith("outro(")
  );
}

export interface PublicSurveyViewProps {
  hash: string;
}

// Utilitário para parsear hex para RGB
function parseHexColor(hex: string): [number, number, number] | null {
  if (!hex || typeof hex !== "string") return null;
  let clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    clean = clean.split("").map((c) => c + c).join("");
  }
  if (clean.length !== 6) return null;
  const num = parseInt(clean, 16);
  if (isNaN(num)) return null;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

// Verifica se a cor é escura (luminância perceptual < 0.5)
function isColorDark(hexColor: string): boolean {
  const rgb = parseHexColor(hexColor);
  if (!rgb) return false;
  const luminance = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  return luminance < 0.5;
}

// Sanitiza hex color evitando NaN ou valores inválidos de CSS
function sanitizeHexColor(val: unknown, fallback: string): string {
  if (!val || typeof val !== "string") return fallback;
  const trimmed = val.trim();
  // Se contiver NaN, substitui pelo fallback (se parecia escuro, ou se o usuário tentou preto)
  if (trimmed.includes("NaN")) {
    return fallback;
  }
  const clean = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean;
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const r = clean[1], g = clean[2], b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

export function PublicSurveyView({ hash }: PublicSurveyViewProps) {
  const [pesquisa, setPesquisa] = useState<Pesquisa | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasStarted, setHasStarted] = useState(false);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, { valor_nota?: number; valor_texto?: string }>>({});
  const [selectedOptsByQ, setSelectedOptsByQ] = useState<Record<string, string[]>>({});
  const [outrosTexts, setOutrosTexts] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelAutoAdvance = () => {
    if (advanceTimer.current !== null) {
      clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (advanceTimer.current !== null) clearTimeout(advanceTimer.current);
    };
  }, [currentQuestionIndex, hash]);

  // Carrega a pesquisa pelo hash da URL
  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        // Verifica se já respondeu nesta sessão/navegador
        const alreadyAnswered = typeof window !== "undefined" ? localStorage.getItem(`maia_nps_answered_${hash}`) : null;
        if (alreadyAnswered) {
          setIsCompleted(true);
        }

        const data = await getPesquisaByHash(hash);
        if (data) {
          // Resolve o logo do cliente caso não esteja direto no config_visual
          const companyId = data.empresa_id || (data as any).company_id;
          let logo = data.config_visual?.logo_url;
          if (!logo && typeof window !== "undefined" && data.id) {
            logo = localStorage.getItem(`maia_nps_logo_${data.id}`) || "";
          }
          if (!logo && companyId) {
            try {
              const { data: comp } = await supabase
                .from("companies")
                .select("public_company_logo_url")
                .eq("id", companyId)
                .maybeSingle();
              if (comp?.public_company_logo_url) {
                logo = comp.public_company_logo_url;
              }
            } catch (e) {
              console.warn("Não foi possível carregar logo da empresa:", e);
            }
          }
          if (logo && (!data.config_visual?.logo_url)) {
            data.config_visual = {
              ...(data.config_visual || {}),
              logo_url: logo,
            };
          }
        }
        setPesquisa(data);
      } catch (err) {
        console.error("Erro ao carregar pesquisa:", err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [hash]);

  const perguntas = useMemo(() => {
    return pesquisa?.perguntas || [];
  }, [pesquisa]);

  const currentQuestion: PesquisaPergunta | undefined = perguntas[currentQuestionIndex];
  const totalQuestions = perguntas.length;
  const progressPct = totalQuestions > 0 ? Math.round(((currentQuestionIndex + 1) / totalQuestions) * 100) : 0;

  // Cores dinâmicas configuradas pelo usuário (com fallback seguro contra NaN e auto-ajuste de contraste)
  const cv = pesquisa?.config_visual as any;
  const visual = useMemo(() => {
    // Se o valor de fundo contiver NaN ou for inválido, usa #121212 se parecia escuro ou #FFF8F5
    const rawBg = cv?.bg_color || cv?.cor_fundo;
    const isProbablyDark = typeof rawBg === "string" && (rawBg.toLowerCase().includes("nan0f") || rawBg.toLowerCase().includes("000000") || rawBg.toLowerCase().includes("#3e"));
    const fallbackBg = isProbablyDark ? "#121212" : "#FFF8F5";

    const bgColor = sanitizeHexColor(rawBg, fallbackBg);
    const primaryColor = sanitizeHexColor(cv?.primary_color || cv?.cor_primaria, "#E05A10");
    const textColor = sanitizeHexColor(cv?.text_color || cv?.cor_texto, isColorDark(bgColor) ? "#F9FAFB" : "#2B1B17");

    // Determina a cor do card (se não definida, deriva do fundo com elevação adequada)
    let cardBgColor = sanitizeHexColor(cv?.card_bg_color || cv?.cor_card, "");
    if (!cardBgColor) {
      if (isColorDark(bgColor)) {
        // Se fundo é escuro, gera uma superfície escura ligeiramente mais clara com contraste elegante
        const rgb = parseHexColor(bgColor) || [18, 18, 18];
        const cardR = Math.min(255, rgb[0] + 16);
        const cardG = Math.min(255, rgb[1] + 14);
        const cardB = Math.min(255, rgb[2] + 14);
        cardBgColor = `#${((1 << 24) + (cardR << 16) + (cardG << 8) + cardB).toString(16).slice(1)}`;
      } else {
        cardBgColor = "#FFFFFF";
      }
    }

    const welcomeMsg = cv?.welcome_msg || cv?.mensagem_boas_vindas || "Bem-vindo(a) à nossa pesquisa de satisfação!";
    const thanksMsg = cv?.thanks_msg || cv?.mensagem_agradecimento || "Muito obrigado pelas suas respostas!";
    const logoUrl = cv?.logo_url || "";

    return {
      bg_color: bgColor,
      primary_color: primaryColor,
      text_color: textColor,
      card_bg_color: cardBgColor,
      welcome_msg: welcomeMsg,
      thanks_msg: thanksMsg,
      logo_url: logoUrl,
    };
  }, [cv]);

  const isDarkCard = useMemo(() => isColorDark(visual.card_bg_color), [visual.card_bg_color]);
  const isDarkBg = useMemo(() => isColorDark(visual.bg_color), [visual.bg_color]);

  const scheduleAutoAdvance = () => {
    cancelAutoAdvance();
    const answeredIndex = currentQuestionIndex;
    advanceTimer.current = setTimeout(() => {
      advanceTimer.current = null;
      setCurrentQuestionIndex((current) => nextSurveyQuestionIndex(current, answeredIndex, totalQuestions));
    }, 300);
  };

  // Seleciona a nota (NPS 0-10 ou Estrelas 1-5) sem avanço automático, exigindo clique em "Próxima".
  const handleSelectScore = (perguntaId: string, nota: number) => {
    setAnswers((prev) => ({
      ...prev,
      [perguntaId]: { valor_nota: nota },
    }));
  };

  const handleTextChange = (perguntaId: string, texto: string) => {
    setAnswers((prev) => ({
      ...prev,
      [perguntaId]: { valor_texto: texto },
    }));
  };

  const syncSelecaoAnswer = (
    question: PesquisaPergunta,
    selectedOpts: string[],
    outrosVal: string,
  ) => {
    if (selectedOpts.length === 0) {
      handleTextChange(question.id, "");
      return;
    }
    const formatted = selectedOpts.map((opt) =>
      isOutrosOption(opt) && outrosVal.trim() ? `${opt}: ${outrosVal.trim()}` : opt,
    );
    const finalVal = question.multipla_escolha ? JSON.stringify(formatted) : formatted[0];
    handleTextChange(question.id, finalVal ?? "");
  };

  const validateCurrentQuestion = (): boolean => {
    if (!currentQuestion) return true;
    const resp = answers[currentQuestion.id];
    if (currentQuestion.obrigatorio) {
      if (!resp || (resp.valor_nota === undefined && !resp.valor_texto?.trim())) {
        toast.error("Por favor, responda esta pergunta antes de prosseguir.");
        return false;
      }
      if (currentQuestion.tipo_resposta === "selecao_lista") {
        const selOpts = selectedOptsByQ[currentQuestion.id] || [];
        if (selOpts.some(isOutrosOption) && !(outrosTexts[currentQuestion.id] || "").trim()) {
          toast.error("Por favor, especifique a opção 'Outros' antes de prosseguir.");
          return false;
        }
      }
    }
    return true;
  };

  const handleNext = () => {
    cancelAutoAdvance();
    if (!validateCurrentQuestion()) return;

    if (currentQuestionIndex < totalQuestions - 1) {
      setCurrentQuestionIndex((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    cancelAutoAdvance();
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex((prev) => prev - 1);
    }
  };

  const handleSubmit = async () => {
    cancelAutoAdvance();
    if (!pesquisa || isSubmitting) return;

    const missingIndex = firstMissingSurveyAnswer(perguntas, answers);
    if (missingIndex !== -1) {
      setCurrentQuestionIndex(missingIndex);
      toast.error(`Responda a pergunta ${missingIndex + 1} antes de finalizar. Suas outras respostas foram mantidas.`);
      return;
    }

    if (!validateCurrentQuestion()) return;

    try {
      setIsSubmitting(true);
      const itens = Object.entries(answers)
        .filter(([, val]) => val.valor_nota !== undefined || (val.valor_texto !== undefined && val.valor_texto.trim() !== ""))
        .map(([pergunta_id, val]) => ({
          pergunta_id,
          valor_nota: val.valor_nota,
          valor_texto: val.valor_texto,
        }));

      await saveRespostaPublica(hash, itens);

      // Marca como respondido no navegador
      if (typeof window !== "undefined") {
        localStorage.setItem(`maia_nps_answered_${hash}`, "true");
      }
      setIsCompleted(true);
      toast.success("Respostas enviadas com sucesso!");
    } catch (err: any) {
      toast.error(err.message || "Erro ao enviar respostas.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#121212] text-white">
        <div className="text-center space-y-3">
          <div className="h-10 w-10 border-4 border-[#E05A10] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold">Carregando pesquisa...</p>
        </div>
      </div>
    );
  }

  if (!pesquisa) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#121212] p-6 text-white">
        <div className="max-w-md w-full bg-[#1e1e1e] p-8 rounded-2xl shadow-xl border border-white/10 text-center space-y-4">
          <div className="h-12 w-12 bg-white/10 text-white rounded-full flex items-center justify-center mx-auto">
            <Lock className="h-6 w-6 text-[#E05A10]" />
          </div>
          <h2 className="text-lg font-bold">Pesquisa Não Encontrada ou Inativa</h2>
          <p className="text-xs text-muted-foreground">
            O link acessado pode ter expirado ou a pesquisa foi temporariamente desativada pela coordenação.
          </p>
        </div>
      </div>
    );
  }

  // Estilos de borda e separadores dinâmicos baseados no brilho do card
  const cardBorderClass = isDarkCard ? "border border-white/10" : "border border-black/5";
  const innerBgClass = isDarkCard ? "bg-white/5 border border-white/10" : "bg-black/5 border border-black/5";
  const dividerClass = isDarkCard ? "border-white/10" : "border-black/10";

  // Tela de Agradecimento Final
  if (isCompleted) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-6 transition-colors duration-500"
        style={{ backgroundColor: visual.bg_color, color: visual.text_color }}
      >
        <div
          className={`max-w-lg w-full p-8 sm:p-10 rounded-3xl shadow-2xl text-center space-y-5 animate-in fade-in zoom-in-95 duration-500 ${cardBorderClass}`}
          style={{ backgroundColor: visual.card_bg_color }}
        >
          {visual.logo_url && (
            <div className="flex items-center justify-center pb-3">
              <img
                src={visual.logo_url}
                alt="Logo do Cliente"
                className="max-h-48 sm:max-h-64 max-w-[500px] sm:max-w-[720px] object-contain drop-shadow-lg"
              />
            </div>
          )}

          <div
            className="h-16 w-16 rounded-full flex items-center justify-center mx-auto shadow-md"
            style={{ backgroundColor: visual.primary_color, color: "#FFFFFF" }}
          >
            <CheckCircle2 className="h-9 w-9" />
          </div>

          <h2 className="text-2xl font-black tracking-tight" style={{ color: visual.primary_color }}>
            Muito Obrigado!
          </h2>

          <p className="text-sm leading-relaxed opacity-90">
            {visual.thanks_msg || "Agradecemos imensamente pela sua participação! Suas respostas nos ajudam a evoluir continuamente."}
          </p>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined") {
                  localStorage.removeItem(`maia_nps_answered_${hash}`);
                }
                setIsCompleted(false);
                setHasStarted(false);
                setCurrentQuestionIndex(0);
                setAnswers({});
                setSelectedOptsByQ({});
                setOutrosTexts({});
              }}
              className="text-[11px] underline opacity-70 hover:opacity-100 transition-opacity"
            >
              Enviar outra resposta
            </button>
          </div>
          <div className={`pt-4 border-t ${dividerClass} flex flex-col items-center justify-center gap-1.5 text-xs opacity-80 font-medium`}>
            <img
              src="/logo-consultoria-maia.png"
              alt="Maia Consultoria"
              className={`h-8 max-w-[150px] object-contain opacity-90 drop-shadow-sm ${isDarkCard ? "brightness-125" : ""}`}
            />
            <span className="text-[11px] opacity-60">Maia Consultoria Empresarial • Hub de Pessoas</span>
          </div>
        </div>
      </div>
    );
  }

  // Tela Inicial de Boas-Vindas
  if (!hasStarted) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-6 transition-colors duration-500"
        style={{ backgroundColor: visual.bg_color, color: visual.text_color }}
      >
        <div
          className={`max-w-xl w-full p-8 sm:p-12 rounded-3xl shadow-2xl space-y-6 text-center animate-in fade-in zoom-in-95 duration-500 ${cardBorderClass}`}
          style={{ backgroundColor: visual.card_bg_color }}
        >
          {visual.logo_url && (
            <div className="flex items-center justify-center pb-4">
              <img
                src={visual.logo_url}
                alt="Logo do Cliente"
                className="max-h-48 sm:max-h-64 max-w-[500px] sm:max-w-[720px] object-contain drop-shadow-lg"
              />
            </div>
          )}

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1">
              {pesquisa.titulo}
            </h1>
            {pesquisa.descricao && (
              <p className="text-xs sm:text-sm opacity-80 max-w-md mx-auto">
                {pesquisa.descricao}
              </p>
            )}
          </div>

          <div className={`p-4 rounded-xl text-xs leading-relaxed opacity-95 ${innerBgClass}`}>
            {visual.welcome_msg}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button
              size="lg"
              onClick={() => setHasStarted(true)}
              className="w-full sm:w-auto h-12 px-8 font-bold text-sm rounded-full shadow-lg transition-transform hover:scale-105 active:scale-95 text-white"
              style={{ backgroundColor: visual.primary_color }}
            >
              Iniciar Pesquisa
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          </div>

          <div className="text-[11px] opacity-60 flex items-center justify-center gap-1.5">
            <Lock className="h-3.5 w-3.5" />
            <span>Acesso anônimo • Respostas 100% confidenciais</span>
          </div>

          {/* Logo da Consultoria Maia */}
          <div className={`pt-3 border-t ${dividerClass} flex flex-col items-center justify-center gap-1.5`}>
            <span className="text-[10px] uppercase tracking-wider opacity-50 font-semibold">
              Realização & Metodologia
            </span>
            <img
              src="/logo-consultoria-maia.png"
              alt="Maia Consultoria"
              className={`h-10 sm:h-12 max-w-[190px] object-contain drop-shadow-sm opacity-90 hover:opacity-100 transition-opacity ${isDarkCard ? "brightness-125" : ""}`}
            />
          </div>
        </div>
      </div>
    );
  }

  // TELA DO RESPONDENTE (ESTILO TYPEFORM: ONE-AT-A-TIME)
  return (
    <div
      className="min-h-screen flex flex-col justify-between transition-colors duration-500"
      style={{ backgroundColor: visual.bg_color, color: visual.text_color }}
    >
      {/* Barra de Progresso Superior */}
      <div className={`w-full p-4 sm:px-8 border-b flex items-center justify-between gap-4 ${isDarkBg ? "bg-white/5 border-white/10" : "bg-black/5 border-black/5"}`}>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span style={{ color: visual.primary_color }}>Pergunta {currentQuestionIndex + 1}</span>
          <span className="opacity-40">/</span>
          <span className="opacity-60">{totalQuestions}</span>
        </div>

        <div className="w-48 sm:w-64">
          <Progress value={progressPct} className="h-2 rounded-full" />
        </div>

        <span className="text-xs font-mono font-bold opacity-80">{progressPct}%</span>
      </div>

      {/* Container Central com a Pergunta Única */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div
          className={`max-w-2xl w-full p-6 sm:p-10 rounded-3xl shadow-2xl space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-300 ${cardBorderClass}`}
          style={{ backgroundColor: visual.card_bg_color }}
        >
          {/* Logomarca da Empresa Centralizada e de Grande Destaque */}
          {visual.logo_url && (
            <div className={`flex items-center justify-center pb-4 border-b ${dividerClass}`}>
              <img
                src={visual.logo_url}
                alt="Logo do Cliente"
                className="max-h-28 sm:max-h-36 max-w-[320px] sm:max-w-[440px] object-contain drop-shadow-md"
              />
            </div>
          )}

          {/* Título da Questão Atual */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span
                className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full"
                style={{ backgroundColor: `${visual.primary_color}25`, color: visual.primary_color }}
              >
                {currentQuestionIndex + 1}
              </span>
              {currentQuestion?.obrigatorio && (
                <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider">
                  Obrigatória
                </span>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-bold leading-tight">
              {currentQuestion?.titulo_pergunta}
            </h2>
          </div>

          {/* Renderização Dinâmica do Tipo de Resposta */}
          <div className="py-2">
            {/* TIPO 1: NPS SCORE (0 a 10) */}
            {currentQuestion?.tipo_resposta === "nps_score" && (
              <div className="space-y-3">
                <div className="grid grid-cols-6 sm:grid-cols-11 gap-1.5 sm:gap-2">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
                    const isSelected = answers[currentQuestion.id]?.valor_nota === score;
                    return (
                      <button
                        key={score}
                        type="button"
                        onClick={() => handleSelectScore(currentQuestion.id, score)}
                        className={`h-11 sm:h-13 rounded-xl font-bold text-sm sm:text-base transition-all duration-200 border ${
                          isSelected
                            ? "text-white shadow-lg scale-105"
                            : isDarkCard
                            ? "bg-white/10 hover:bg-white/20 border-white/15 text-white"
                            : "bg-black/5 hover:bg-black/10 border-black/10"
                        }`}
                        style={{
                          backgroundColor: isSelected ? visual.primary_color : undefined,
                          borderColor: isSelected ? visual.primary_color : undefined,
                        }}
                      >
                        {score}
                      </button>
                    );
                  })}
                </div>

                <div className="flex justify-between items-center text-[11px] opacity-75 px-1 pt-1 font-medium">
                  <span className="text-rose-500 font-semibold">0 - Nada provável</span>
                  <span className="text-emerald-500 font-semibold">10 - Extremamente provável</span>
                </div>
              </div>
            )}

            {/* TIPO 2: AVALIAÇÃO DE ESTRELAS / NOTA 1 A 5 */}
            {currentQuestion?.tipo_resposta === "rating" && (
              <div className="flex items-center justify-center gap-3 sm:gap-4 py-4">
                {[1, 2, 3, 4, 5].map((star) => {
                  const currentNota = answers[currentQuestion.id]?.valor_nota || 0;
                  const isFilled = star <= currentNota;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => handleSelectScore(currentQuestion.id, star)}
                      className="p-2 sm:p-3 rounded-2xl hover:scale-125 transition-transform duration-200 focus:outline-none"
                    >
                      <Star
                        className={`h-9 w-9 sm:h-12 sm:w-12 transition-colors ${
                          isFilled
                            ? "fill-amber-400 text-amber-400 drop-shadow"
                            : isDarkCard
                            ? "text-white/20"
                            : "text-black/20"
                        }`}
                      />
                      <span className="block text-center text-xs font-bold mt-1 opacity-70">
                        {star}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* TIPO 3: TEXTO ABERTO */}
            {currentQuestion?.tipo_resposta === "text_open" && (
              <div className="space-y-2">
                <Textarea
                  rows={4}
                  value={answers[currentQuestion.id]?.valor_texto || ""}
                  onChange={(e) => handleTextChange(currentQuestion.id, e.target.value)}
                  placeholder={currentQuestion.placeholder || "Escreva sua resposta com sinceridade..."}
                  className={`w-full text-sm sm:text-base p-4 rounded-2xl border-2 focus:border-opacity-100 resize-none ${
                    isDarkCard
                      ? "bg-white/5 border-white/15 text-white placeholder:text-white/40"
                      : "bg-black/5 border-black/10"
                  }`}
                  style={{
                    borderColor: answers[currentQuestion.id]?.valor_texto ? visual.primary_color : undefined,
                  }}
                />
              </div>
            )}

            {/* TIPO 4: LISTA DE SELEÇÃO (ÚNICA OU MÚLTIPLA ESCOLHA + OUTROS) */}
            {((currentQuestion?.tipo_resposta as string) === "choice" || currentQuestion?.tipo_resposta === "selecao_lista") && (() => {
              const isMulti = Boolean(currentQuestion.multipla_escolha);
              const selectedOpts = selectedOptsByQ[currentQuestion.id] || [];
              const hasOutrosSelected = selectedOpts.some(isOutrosOption);
              const outrosVal = outrosTexts[currentQuestion.id] || "";

              return (
                <div className="space-y-3">
                  {isMulti && (
                    <p className="text-xs opacity-75 font-medium">
                      Você pode selecionar uma ou mais alternativas:
                    </p>
                  )}

                  <div className="space-y-2">
                    {(currentQuestion.opcoes_lista || []).map((opcao, optIdx) => {
                      const isSelected = selectedOpts.includes(opcao);
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => {
                            if (isMulti) {
                              const nextOpts = isSelected
                                ? selectedOpts.filter((o) => o !== opcao)
                                : [...selectedOpts, opcao];
                              setSelectedOptsByQ((prev) => ({ ...prev, [currentQuestion.id]: nextOpts }));
                              syncSelecaoAnswer(currentQuestion, nextOpts, outrosVal);
                            } else {
                              const nextOpts = [opcao];
                              setSelectedOptsByQ((prev) => ({ ...prev, [currentQuestion.id]: nextOpts }));
                              syncSelecaoAnswer(currentQuestion, nextOpts, outrosVal);
                              if (!isOutrosOption(opcao)) {
                                scheduleAutoAdvance();
                              } else {
                                cancelAutoAdvance();
                              }
                            }
                          }}
                          className={`w-full p-4 rounded-2xl text-left text-sm sm:text-base font-semibold border-2 transition-all flex items-center justify-between gap-3 ${
                            isSelected
                              ? "text-white shadow-md"
                              : isDarkCard
                              ? "bg-white/5 hover:bg-white/10 border-white/15 text-white"
                              : "bg-black/5 hover:bg-black/10 border-black/10"
                          }`}
                          style={{
                            backgroundColor: isSelected ? visual.primary_color : undefined,
                            borderColor: isSelected ? visual.primary_color : undefined,
                          }}
                        >
                          <span>{opcao}</span>
                          {isMulti ? (
                            isSelected ? (
                              <CheckSquare className="h-5 w-5 shrink-0" />
                            ) : (
                              <Square className="h-5 w-5 shrink-0 opacity-50" />
                            )
                          ) : (
                            isSelected && <CheckCircle2 className="h-5 w-5 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {hasOutrosSelected && (
                    <div className="pt-2 space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-200">
                      <label className="text-xs font-semibold opacity-85 block">
                        Especifique sua resposta (Outros){currentQuestion.obrigatorio ? " *" : ""}:
                      </label>
                      <Input
                        autoFocus
                        value={outrosVal}
                        onChange={(e) => {
                          const nextText = e.target.value;
                          setOutrosTexts((prev) => ({ ...prev, [currentQuestion.id]: nextText }));
                          syncSelecaoAnswer(currentQuestion, selectedOpts, nextText);
                        }}
                        placeholder="Digite aqui..."
                        className={`w-full text-sm sm:text-base h-12 px-4 rounded-xl border-2 ${
                          isDarkCard
                            ? "bg-white/5 border-white/20 text-white placeholder:text-white/40"
                            : "bg-black/5 border-black/15"
                        }`}
                        style={{
                          borderColor: outrosVal.trim() ? visual.primary_color : undefined,
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Navegação Inferior (Voltar / Avançar / Concluir) */}
          <div className={`flex items-center justify-between pt-6 border-t ${dividerClass}`}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={currentQuestionIndex === 0}
              onClick={handlePrev}
              className="text-xs font-semibold opacity-70 hover:opacity-100"
            >
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Anterior
            </Button>

            {currentQuestionIndex < totalQuestions - 1 ? (
              <Button
                type="button"
                onClick={handleNext}
                className="font-bold text-xs sm:text-sm px-6 rounded-full shadow-md text-white"
                style={{ backgroundColor: visual.primary_color }}
              >
                Próxima
                <ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>
            ) : (
              <Button
                type="button"
                disabled={isSubmitting}
                onClick={handleSubmit}
                className="font-bold text-xs sm:text-sm px-7 rounded-full shadow-lg text-white"
                style={{ backgroundColor: visual.primary_color }}
              >
                {isSubmitting ? (
                  "Enviando..."
                ) : (
                  <>
                    Finalizar Respostas
                    <Send className="h-4 w-4 ml-2" />
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Footer da Pesquisa Pública */}
      <footer className="w-full p-4 flex flex-col sm:flex-row items-center justify-center gap-2 text-center text-xs opacity-60">
        <img
          src="/logo-consultoria-maia.png"
          alt="Maia Consultoria"
          className={`h-6 max-w-[120px] object-contain opacity-80 ${isDarkBg ? "brightness-125" : ""}`}
        />
        <span>• Pesquisa gerenciada via Plataforma Maia Consultoria Empresarial • Resposta 100% segura e anônima</span>
      </footer>
    </div>
  );
}
