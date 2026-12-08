// src/components/nps/PesquisaRelatorioModal.tsx
// Modal Analítico de Resultados NPS / eNPS com Big Numbers, Zonas, Distribuição, Feedbacks e Exportação Excel

import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import {
  Download,
  Users,
  Smile,
  Meh,
  Frown,
  MessageSquare,
  TrendingUp,
  Award,
  AlertTriangle,
  Calendar,
  ExternalLink,
  RotateCcw,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Pesquisa, NpsRelatorioConsolidado } from "@/lib/nps-types";
import {
  buildRelatorioConsolidado,
  computeBalancedPercentages,
  resetRespostasPesquisa,
} from "@/lib/nps-storage";

interface PesquisaRelatorioModalProps {
  isOpen: boolean;
  onClose: () => void;
  pesquisa: Pesquisa;
  relatorio: NpsRelatorioConsolidado;
  onResetSuccess?: () => void;
}

export function PesquisaRelatorioModal({
  isOpen,
  onClose,
  pesquisa,
  relatorio,
  onResetSuccess,
}: PesquisaRelatorioModalProps) {
  const [activeTab, setActiveTab] = useState<"visao_geral" | "questoes" | "feedbacks">("visao_geral");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [confirmInput, setConfirmInput] = useState("");
  const [isResetting, setIsResetting] = useState(false);

  const hasDateFilter = Boolean(startDate || endDate);

  const filteredRelatorio = useMemo(() => {
    if (!hasDateFilter || !relatorio.respostasOriginais) return relatorio;
    return buildRelatorioConsolidado(relatorio.pesquisa, relatorio.respostasOriginais, {
      startDate,
      endDate,
    });
  }, [relatorio, startDate, endDate, hasDateFilter]);

  const zonaColor = useMemo(() => {
    switch (filteredRelatorio.zona) {
      case "Excelente":
        return "text-emerald-700 bg-emerald-50 border-emerald-300";
      case "Muito Bom":
        return "text-sky-700 bg-sky-50 border-sky-300";
      case "Razoável":
        return "text-amber-700 bg-amber-50 border-amber-300";
      case "Crítico":
        return "text-rose-700 bg-rose-50 border-rose-300";
      default:
        return "text-muted-foreground bg-muted";
    }
  }, [filteredRelatorio.zona]);

  // Exportar para Excel usando XLSX
  const handleExportExcel = async () => {
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();

      const periodoTexto = hasDateFilter
        ? `${startDate ? new Date(`${startDate}T00:00:00`).toLocaleDateString("pt-BR") : "Início"} até ${endDate ? new Date(`${endDate}T00:00:00`).toLocaleDateString("pt-BR") : "Hoje"}`
        : "Todo o período";

      // Aba 1: Resumo Executivo
      const resumoData = [
        ["RELATÓRIO DE PESQUISA NPS / eNPS - MAIA CONSULTORIA"],
        [""],
        ["Pesquisa:", pesquisa.titulo],
        ["Tipo:", pesquisa.tipo.toUpperCase()],
        ["Hash de Acesso:", pesquisa.hash_publico],
        ["Período Filtrado:", periodoTexto],
        ["Total de Respostas:", filteredRelatorio.totalRespostas],
        ["Score NPS / eNPS:", filteredRelatorio.scoreNps],
        ["Zona de Classificação:", filteredRelatorio.zona],
        ["Promotores (9-10):", `${filteredRelatorio.promotores} (${filteredRelatorio.pctPromotores}%)`],
        ["Neutros (7-8):", `${filteredRelatorio.neutros} (${filteredRelatorio.pctNeutros}%)`],
        ["Detratores (0-6):", `${filteredRelatorio.detratores} (${filteredRelatorio.pctDetratores}%)`],
        ["Data da Exportação:", new Date().toLocaleString("pt-BR")],
      ];
      const wsResumo = XLSX.utils.aoa_to_sheet(resumoData);
      XLSX.utils.book_append_sheet(wb, wsResumo, "Resumo");

      // Aba 2: Respostas Brutas
      const respostasRows = filteredRelatorio.respostasBrutas.map((r) => {
        const row: Record<string, string | number> = {
          "ID Resposta": r.id,
          "Data Envio": r.data,
          ...r.respostas,
        };

        return row;
      });

      if (respostasRows.length > 0) {
        const wsRespostas = XLSX.utils.json_to_sheet(respostasRows);
        XLSX.utils.book_append_sheet(wb, wsRespostas, "Respostas Brutas");
      }

      // Aba 3: Comentários e Feedbacks Abertos
      const feedbacksRows = filteredRelatorio.feedbacksAbertos.map((f, i) => ({
        "#": i + 1,
        "Pergunta": f.perguntaTexto,
        "Comentário": f.comentario,
        "Respondente": f.respondente || "Anônimo",
        "Data": new Date(f.data).toLocaleDateString("pt-BR"),
      }));

      if (feedbacksRows.length > 0) {
        const wsFeedbacks = XLSX.utils.json_to_sheet(feedbacksRows);
        XLSX.utils.book_append_sheet(wb, wsFeedbacks, "Comentários");
      }

      const fileName = `Relatorio_${pesquisa.tipo.toUpperCase()}_${pesquisa.hash_publico}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success("Relatório Excel exportado com sucesso!");
    } catch (err: any) {
      console.error(err);
      toast.error("Erro ao gerar arquivo Excel: " + (err.message || "Tente novamente."));
    }
  };

  // Reiniciar Pesquisa (apaga apenas os dados preenchidos desta pesquisa)
  const handleResetSurvey = async () => {
    if (confirmInput.trim().toUpperCase() !== "CONFIRMAR") {
      toast.error("Digite exatamente CONFIRMAR para autorizar a reinicialização.");
      return;
    }

    try {
      setIsResetting(true);
      await resetRespostasPesquisa(pesquisa.id);
      toast.success("Pesquisa reiniciada com sucesso! Todos os dados coletados foram apagados.");
      setIsResetConfirmOpen(false);
      setConfirmInput("");
      if (onResetSuccess) {
        onResetSuccess();
      }
      onClose();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Erro ao reiniciar pesquisa.");
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="w-[calc(100%-1rem)] sm:w-[calc(100%-2rem)] max-w-5xl h-[92dvh] max-h-[92dvh] min-h-0 flex flex-col gap-0 p-0 overflow-hidden">
          {/* Header com Identidade Visual Maia */}
          <DialogHeader className="shrink-0 p-4 sm:p-6 pb-4 border-b text-left bg-muted/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 pr-10">
                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2">
                  <Badge
                    className={
                      pesquisa.tipo === "enps"
                        ? "bg-purple-100 text-purple-800 border-purple-200"
                        : "bg-orange-100 text-[#E05A10] border-orange-200"
                    }
                  >
                    {pesquisa.tipo.toUpperCase()}
                  </Badge>
                  <DialogTitle className="min-w-0 break-words text-base sm:text-xl leading-snug font-bold text-foreground">
                    {pesquisa.titulo}
                  </DialogTitle>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Análise de satisfação consolidada •{" "}
                  {hasDateFilter
                    ? `${filteredRelatorio.totalRespostas} de ${relatorio.totalRespostas} resposta(s) no período`
                    : `${relatorio.totalRespostas} resposta(s) coletada(s)`}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:flex shrink-0 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setConfirmInput("");
                    setIsResetConfirmOpen(true);
                  }}
                  className="min-w-0 px-2 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive text-xs font-semibold"
                  title="Apaga as respostas coletadas para começar uma nova coleta nesta mesma pesquisa"
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                  Reiniciar Pesquisa
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportExcel}
                  className="min-w-0 px-2 text-xs font-semibold"
                >
                  <Download className="h-4 w-4 mr-1.5 shrink-0" />
                  <span className="sm:hidden">Exportar Excel</span>
                  <span className="hidden sm:inline">Exportar para Excel (.xlsx)</span>
                </Button>
              </div>
            </div>
          </DialogHeader>

        {/* Abas e Conteúdo */}
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as any)}
          className="min-h-0 min-w-0 flex-1 flex flex-col overflow-hidden"
        >
          <div className="shrink-0 min-w-0 px-2 sm:px-6 border-b bg-muted/20">
            <TabsList className="grid grid-cols-3 w-full bg-transparent h-auto p-0 border-b-0">
              <TabsTrigger
                value="visao_geral"
                className="min-w-0 min-h-12 whitespace-normal data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary rounded-none px-1 sm:px-2 py-3 font-medium text-xs flex items-center gap-1.5"
              >
                <TrendingUp className="h-4 w-4 shrink-0" />
                <span className="sm:hidden">Resumo</span>
                <span className="hidden sm:inline">Visão Geral & Score NPS</span>
              </TabsTrigger>
              <TabsTrigger
                value="questoes"
                className="min-w-0 min-h-12 whitespace-normal data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary rounded-none px-1 sm:px-2 py-3 font-medium text-xs flex items-center gap-1.5"
              >
                <Award className="h-4 w-4 shrink-0" />
                <span className="sm:hidden">Questões ({filteredRelatorio.perguntas.length})</span>
                <span className="hidden sm:inline">Métricas por Questão ({filteredRelatorio.perguntas.length})</span>
              </TabsTrigger>
              <TabsTrigger
                value="feedbacks"
                className="min-w-0 min-h-12 whitespace-normal data-[state=active]:border-b-2 data-[state=active]:border-primary data-[state=active]:text-primary rounded-none px-1 sm:px-2 py-3 font-medium text-xs flex items-center gap-1.5"
              >
                <MessageSquare className="h-4 w-4 shrink-0" />
                <span className="sm:hidden">Feedbacks ({filteredRelatorio.feedbacksAbertos.length})</span>
                <span className="hidden sm:inline">Feedbacks & Comentários ({filteredRelatorio.feedbacksAbertos.length})</span>
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Barra de Filtro por Data */}
          <div className="shrink-0 px-3 sm:px-6 py-2.5 border-b bg-background flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <Calendar className="h-3.5 w-3.5 text-[#E05A10]" />
                <span>Filtrar por data:</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-8 w-[132px] text-xs"
                  aria-label="Data inicial"
                  title="Data inicial"
                />
                <span className="text-xs text-muted-foreground">até</span>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-8 w-[132px] text-xs"
                  aria-label="Data final"
                  title="Data final"
                />
              </div>
              {hasDateFilter && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setStartDate("");
                    setEndDate("");
                  }}
                  className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
                  title="Limpar filtro de data"
                >
                  <X className="h-3.5 w-3.5" />
                  Limpar
                </Button>
              )}
            </div>

            {hasDateFilter && (
              <Badge variant="outline" className="text-[11px] font-medium border-[#E05A10]/30 text-[#E05A10] bg-[#FFF8F5]">
                Exibindo {filteredRelatorio.totalRespostas} de {relatorio.totalRespostas} resposta(s)
              </Badge>
            )}
          </div>

          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-6 space-y-6 [overflow-wrap:anywhere]">
            {/* ABA 1: VISÃO GERAL */}
            <TabsContent value="visao_geral" className="m-0 space-y-6">
              {/* Big Numbers Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Card Score NPS */}
                <Card className="border-2 border-[#E05A10]/20 bg-gradient-to-br from-[#FFF8F5] to-white shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-semibold text-muted-foreground flex items-center justify-between">
                      SCORE {pesquisa.tipo.toUpperCase()}
                      <Badge variant="outline" className={zonaColor}>
                        Zona {filteredRelatorio.zona}
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-4xl font-extrabold text-[#3E100C]">
                      {filteredRelatorio.scoreNps > 0 ? `+${filteredRelatorio.scoreNps}` : filteredRelatorio.scoreNps}
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Escala oficial de -100 a +100
                    </p>
                  </CardContent>
                </Card>

                {/* Card Promotores */}
                <Card className="border-emerald-200 bg-emerald-50/30 shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-semibold text-emerald-800 flex items-center justify-between">
                      <span>Promotores (9 a 10)</span>
                      <Smile className="h-4 w-4 text-emerald-600" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold text-emerald-700">
                      {filteredRelatorio.pctPromotores}%
                    </div>
                    <p className="text-[11px] text-emerald-800/80 mt-1">
                      {filteredRelatorio.promotores} respondente(s) fiéis e entusiastas
                    </p>
                  </CardContent>
                </Card>

                {/* Card Neutros */}
                <Card className="border-amber-200 bg-amber-50/30 shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-semibold text-amber-800 flex items-center justify-between">
                      <span>Neutros (7 a 8)</span>
                      <Meh className="h-4 w-4 text-amber-600" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold text-amber-700">
                      {filteredRelatorio.pctNeutros}%
                    </div>
                    <p className="text-[11px] text-amber-800/80 mt-1">
                      {filteredRelatorio.neutros} respondente(s) passivos
                    </p>
                  </CardContent>
                </Card>

                {/* Card Detratores */}
                <Card className="border-rose-200 bg-rose-50/30 shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-semibold text-rose-800 flex items-center justify-between">
                      <span>Detratores (0 a 6)</span>
                      <Frown className="h-4 w-4 text-rose-600" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold text-rose-700">
                      {filteredRelatorio.pctDetratores}%
                    </div>
                    <p className="text-[11px] text-rose-800/80 mt-1">
                      {filteredRelatorio.detratores} respondente(s) insatisfeitos
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* Barra Segmentada de Distribuição */}
              <div className="p-5 rounded-2xl border bg-card shadow-sm space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#3E100C]">
                      Distribuição Percentual de Satisfação
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Cálculo: % Promotores ({filteredRelatorio.pctPromotores}%) - % Detratores ({filteredRelatorio.pctDetratores}%) = Score {filteredRelatorio.scoreNps}
                    </p>
                  </div>
                  <div className="text-xs font-medium text-muted-foreground">
                    Total: {filteredRelatorio.totalRespostas} respostas
                  </div>
                </div>

                {/* Barra tricolor */}
                <div className="h-5 w-full rounded-full overflow-hidden flex bg-muted shadow-inner">
                  <div
                    style={{ width: `${filteredRelatorio.pctPromotores}%` }}
                    className="bg-emerald-500 transition-all duration-500"
                    title={`Promotores: ${filteredRelatorio.pctPromotores}%`}
                  />
                  <div
                    style={{ width: `${filteredRelatorio.pctNeutros}%` }}
                    className="bg-amber-400 transition-all duration-500"
                    title={`Neutros: ${filteredRelatorio.pctNeutros}%`}
                  />
                  <div
                    style={{ width: `${filteredRelatorio.pctDetratores}%` }}
                    className="bg-rose-500 transition-all duration-500"
                    title={`Detratores: ${filteredRelatorio.pctDetratores}%`}
                  />
                </div>

                {/* Legenda com Zonas */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 text-xs">
                  <div className="p-2.5 rounded-lg border bg-muted/20">
                    <span className="font-semibold text-emerald-700">Zona de Excelência:</span>
                    <p className="text-muted-foreground text-[11px]">Score entre 75 e 100</p>
                  </div>
                  <div className="p-2.5 rounded-lg border bg-muted/20">
                    <span className="font-semibold text-sky-700">Zona de Qualidade:</span>
                    <p className="text-muted-foreground text-[11px]">Score entre 50 e 74</p>
                  </div>
                  <div className="p-2.5 rounded-lg border bg-muted/20">
                    <span className="font-semibold text-amber-700">Zona de Aperfeiçoamento:</span>
                    <p className="text-muted-foreground text-[11px]">Score entre 0 e 49</p>
                  </div>
                  <div className="p-2.5 rounded-lg border bg-muted/20">
                    <span className="font-semibold text-rose-700">Zona Crítica:</span>
                    <p className="text-muted-foreground text-[11px]">Score menor que 0</p>
                  </div>
                </div>
              </div>

              {/* Feed rápido com os últimos comentários */}
              <div className="p-5 rounded-2xl border bg-card shadow-sm space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <h3 className="min-w-0 text-sm font-bold text-[#3E100C] flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 shrink-0 text-[#E05A10]" />
                    Últimos Feedbacks e Comentários Abertos
                  </h3>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs text-[#E05A10]"
                    onClick={() => setActiveTab("feedbacks")}
                  >
                    Ver todos ({filteredRelatorio.feedbacksAbertos.length})
                  </Button>
                </div>

                {filteredRelatorio.feedbacksAbertos.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic py-3 text-center">
                    Nenhum feedback aberto registrado {hasDateFilter ? "no período selecionado" : "nesta pesquisa até o momento"}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {filteredRelatorio.feedbacksAbertos.slice(0, 3).map((f, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-muted/30 border text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between text-muted-foreground text-[10px]">
                          <span className="font-semibold text-[#3E100C]">
                            {f.respondente || "Anônimo"}
                          </span>
                          <span>{new Date(f.data).toLocaleDateString("pt-BR")}</span>
                        </div>
                        <p className="text-foreground italic">"{f.comentario}"</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </TabsContent>

            {/* ABA 2: MÉTRICAS POR QUESTÃO */}
            <TabsContent value="questoes" className="m-0 space-y-4">
              {filteredRelatorio.questoesStats.map((q, idx) => (
                <div
                  key={idx}
                  className="p-5 rounded-2xl border bg-card shadow-sm space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                    <div className="min-w-0">
                      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2">
                        <span className="h-6 w-6 shrink-0 rounded-full bg-[#3E100C] text-white text-xs font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <h4 className="min-w-0 break-words text-sm font-bold text-[#3E100C]">{q.perguntaTexto}</h4>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 ml-8">
                        Tipo:{" "}
                        {q.tipo === "nps_0_10"
                          ? "NPS (0 a 10)"
                          : q.tipo === "escala_1_5"
                          ? "Escala (1 a 5)"
                          : q.tipo === "selecao_lista"
                          ? q.multiplaEscolha
                            ? "Lista de Seleção (Múltipla Escolha)"
                            : "Lista de Seleção"
                          : "Texto Aberto"}{" "}
                        • {q.totalRespostas} respostas computadas
                      </p>
                    </div>

                    {q.media !== null && (
                      <div className="shrink-0 text-left sm:text-right ml-8 sm:ml-0">
                        <span className="text-xs text-muted-foreground block">Média Geral</span>
                        <span className="text-xl font-extrabold text-[#E05A10]">
                          {q.media.toFixed(1)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Distribuição por nota ou opção selecionada */}
                  {q.distribuicao && Object.keys(q.distribuicao).length > 0 && (() => {
                    const entries = Object.entries(q.distribuicao);
                    const totalMarcacoes = entries.reduce((acc, [, count]) => acc + count, 0);
                    const balancedPcts = computeBalancedPercentages(entries.map(([, count]) => count));

                    return (
                    <div className="space-y-2 pt-2 border-t">
                      <p className="text-[11px] font-semibold text-muted-foreground">
                        {q.tipo === "selecao_lista"
                          ? q.multiplaEscolha
                            ? `Distribuição das Alternativas (${totalMarcacoes} marcações • total 100%):`
                            : `Distribuição das Alternativas (${totalMarcacoes} respostas):`
                          : `Frequência de Notas (${totalMarcacoes} respostas):`}
                      </p>
                      <div className={q.tipo === "selecao_lista" ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2" : "grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2"}>
                        {entries.map(([nota, count], entryIdx) => {
                          const pct = balancedPcts[entryIdx] ?? 0;
                          return (
                            <div
                              key={nota}
                              className="min-w-0 break-words p-2 rounded-lg bg-muted/30 border text-center space-y-1"
                            >
                              <span className="text-xs font-bold block">{nota}</span>
                              <span className="text-[11px] text-muted-foreground block font-medium">
                                {count} ({pct}%)
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {q.outrosComentarios && q.outrosComentarios.length > 0 && (
                        <div className="pt-3 mt-2 border-t space-y-2">
                          <p className="text-[11px] font-semibold text-muted-foreground">
                            Respostas especificadas em "Outros" ({q.outrosComentarios.length}):
                          </p>
                          <div className="space-y-1.5 sm:max-h-48 sm:overflow-y-auto sm:pr-1">
                            {q.outrosComentarios.map((oc, ocIdx) => (
                              <div
                                key={ocIdx}
                                className="p-2.5 rounded-lg bg-muted/20 border text-xs flex items-start justify-between gap-3"
                              >
                                <span className="min-w-0 break-words text-foreground">"{oc.texto}"</span>
                                <span className="text-[10px] text-muted-foreground shrink-0">
                                  {new Date(oc.data).toLocaleDateString("pt-BR")}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                    );
                  })()}
                </div>
              ))}
            </TabsContent>

            {/* ABA 3: FEEDBACKS COMPLETOS */}
            <TabsContent value="feedbacks" className="m-0 space-y-3">
              {filteredRelatorio.feedbacksAbertos.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground space-y-2">
                  <MessageSquare className="h-8 w-8 mx-auto opacity-40" />
                  <p className="text-sm">
                    Nenhum comentário aberto registrado {hasDateFilter ? "no período selecionado." : "nesta pesquisa."}
                  </p>
                </div>
              ) : (
                filteredRelatorio.feedbacksAbertos.map((f, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border bg-card shadow-sm space-y-2 hover:border-[#E05A10]/30 transition-all"
                  >
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-xs">
                      <span className="font-semibold text-[#3E100C]">
                        {f.respondente || "Anônimo"}
                      </span>
                      <span className="text-muted-foreground">
                        {new Date(f.data).toLocaleString("pt-BR")}
                      </span>
                    </div>
                    <Badge variant="outline" className="max-w-full whitespace-normal break-words text-[10px] text-muted-foreground">
                      {f.perguntaTexto}
                    </Badge>
                    <p className="text-sm text-foreground bg-muted/20 p-3 rounded-lg border">
                      "{f.comentario}"
                    </p>
                  </div>
                ))
              )}
            </TabsContent>
          </div>

          <DialogFooter className="shrink-0 p-3 sm:p-4 border-t bg-muted/10 grid grid-cols-2 gap-2 sm:space-x-0 items-center w-full">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setConfirmInput("");
                setIsResetConfirmOpen(true);
              }}
              className="min-w-0 px-2 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              Reiniciar Pesquisa
            </Button>

            <Button variant="outline" size="sm" className="min-w-0 px-2 text-xs" onClick={onClose}>
              Fechar Relatório
            </Button>
          </DialogFooter>
        </Tabs>
      </DialogContent>
    </Dialog>

    {/* Diálogo de Confirmação Crítica para Reiniciar Pesquisa */}
    <AlertDialog open={isResetConfirmOpen} onOpenChange={setIsResetConfirmOpen}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <div className="flex items-center gap-2 text-rose-600 mb-1">
            <div className="h-9 w-9 rounded-full bg-rose-100 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5 text-rose-600" />
            </div>
            <AlertDialogTitle className="text-lg font-bold text-rose-700">
              Tem certeza que deseja reiniciar a pesquisa?
            </AlertDialogTitle>
          </div>
          <AlertDialogDescription className="space-y-3 pt-2 text-sm text-foreground">
            <p>
              Esta ação <strong>apagará permanentemente todas as {relatorio.totalRespostas} resposta(s) preenchidas</strong> desta pesquisa (<span className="font-semibold text-rose-700">{pesquisa.titulo}</span>).
            </p>
            <p className="text-xs text-muted-foreground bg-rose-50 border border-rose-200 p-2.5 rounded-lg text-rose-900">
              ⚠️ <strong>Atenção:</strong> A estrutura das perguntas, link público e logotipo serão mantidos intactos, permitindo iniciar uma nova coleta do zero. Essa operação não pode ser desfeita.
            </p>
            <div className="space-y-1.5 pt-2">
              <label className="text-xs font-medium text-foreground block">
                Para autorizar, digite <strong className="text-rose-700 uppercase font-mono">CONFIRMAR</strong> abaixo:
              </label>
              <Input
                value={confirmInput}
                onChange={(e) => setConfirmInput(e.target.value)}
                placeholder="Digite CONFIRMAR"
                className="font-mono text-sm border-rose-300 focus-visible:ring-rose-500 uppercase"
                autoFocus
              />
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-4 gap-2">
          <AlertDialogCancel
            disabled={isResetting}
            onClick={() => {
              setConfirmInput("");
              setIsResetConfirmOpen(false);
            }}
          >
            Cancelar
          </AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={confirmInput.trim().toUpperCase() !== "CONFIRMAR" || isResetting}
            onClick={handleResetSurvey}
            className="bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs"
          >
            {isResetting ? (
              "Apagando dados..."
            ) : (
              <>
                <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                Sim, Apagar Dados e Reiniciar
              </>
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
