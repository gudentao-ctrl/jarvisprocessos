import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getMapaData,
  saveMapaItem,
  deleteMapaItem,
  renameMapaOption,
  deleteMapaOption,
  DEFAULT_ORIGINS,
  parseMultiSelect,
  formatMultiSelect,
  type PillarMeta,
  type MapaItem,
  type MapaCompanyInfo,
} from "@/lib/mapa.functions";
import { listCompanies } from "@/lib/interviews.functions";
import { CreatableMultiSelect } from "@/components/mapa/CreatableMultiSelect";
import { OFFICIAL_DIRETRIZES } from "@/lib/mapa-diretrizes";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useActiveCompany } from "@/lib/active-company";
import { usePermissions } from "@/hooks/usePermissions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Map,
  Building2,
  Plus,
  Minus,
  Trash2,
  Pencil,
  Search,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CheckCircle2,
  Clock,
  Circle,
  Calendar,
  User,
  Layers,
  ArrowRight,
  CornerDownRight,
  TrendingUp,
  Flame,
  AlertCircle,
  FolderTree,
  Download,
  FileSpreadsheet,
  Eye,
  EyeOff,
  Tag,
  Filter,
  Users,
  BarChart3,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

// Scroll fix: native overflow-y-auto wrapper added
export const Route = createFileRoute("/_authenticated/mapa/")({
  component: MapaPage,
  head: () => ({
    meta: [
      { title: "Mapa Estratégico | JARVIS" },
      {
        name: "description",
        content:
          "Mapa estratégico da consultoria por pilares: Pessoas, Processos e Negócios com diretrizes e desdobramentos.",
      },
      { property: "og:title", content: "Mapa Estratégico | JARVIS" },
      { property: "og:description", content: "Pilares, diretrizes e ações estratégicas da empresa no JARVIS." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type ItemModalMode = "diretriz" | "desdobramento" | "edit";

type ItemFormState = {
  id?: string;
  title: string;
  problem: string;
  cause: string;
  expected_result: string;
  responsible: string;
  sector: string;
  origin: string;
  status: "aberto" | "em_andamento" | "concluido" | "nao_sera_feito";
  demand_type: string;
  parent_id: string | null;
  item_type: "diretriz" | "acao" | "desdobramento";
  progress_pct: number;
  due_date: string;
  observations: string;
  custom_pillar: string;
  order_index: number;
  gravity: number;
  urgency: number;
  trend: number;
};

const INITIAL_FORM: ItemFormState = {
  title: "",
  problem: "",
  cause: "",
  expected_result: "",
  responsible: "",
  sector: "",
  origin: "",
  status: "aberto",
  demand_type: "processo",
  parent_id: null,
  item_type: "diretriz",
  progress_pct: 0,
  due_date: "",
  observations: "",
  custom_pillar: "",
  order_index: 1,
  gravity: 3,
  urgency: 3,
  trend: 3,
};

function statusInfo(status: string) {
  if (status === "concluido") {
    return {
      label: "Concluído",
      badgeClass:
        "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
      icon: CheckCircle2,
      dotClass: "bg-emerald-500",
    };
  }
  if (status === "em_andamento") {
    return {
      label: "Em andamento",
      badgeClass:
        "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800",
      icon: Clock,
      dotClass: "bg-blue-500",
    };
  }
  if (status === "nao_sera_feito") {
    return {
      label: "Não será feito",
      badgeClass:
        "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800",
      icon: AlertCircle,
      dotClass: "bg-rose-500",
    };
  }
  return {
    label: "A iniciar",
    badgeClass:
      "bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300 border-slate-200 dark:border-slate-700",
    icon: Circle,
    dotClass: "bg-slate-400",
  };
}

function tierOf(score: number) {
  if (score >= 75)
    return {
      label: "Crítico",
      chip: "bg-rose-500/10 text-rose-600 border-rose-500/30 dark:text-rose-400",
    };
  if (score >= 40)
    return {
      label: "Alto",
      chip: "bg-amber-500/10 text-amber-600 border-amber-500/30 dark:text-amber-400",
    };
  if (score >= 15)
    return {
      label: "Médio",
      chip: "bg-blue-500/10 text-blue-600 border-blue-500/30 dark:text-blue-400",
    };
  return { label: "Baixo", chip: "bg-muted text-muted-foreground border-border" };
}

function GutStepper({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  const set = (v: number) => onChange(Math.min(5, Math.max(1, v)));
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <div className="flex items-stretch gap-1 mt-1">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-9 w-9 sm:h-8 sm:w-8 touch-manipulation active:scale-95 shrink-0"
          onClick={() => set(value - 1)}
          disabled={value <= 1}
          aria-label={`Diminuir ${label}`}
        >
          <Minus className="h-4 w-4" />
        </Button>
        <Input
          type="number"
          min={1}
          max={5}
          value={value}
          onChange={(e) => set(Number(e.target.value) || 1)}
          className="w-full text-center tabular-nums h-9 sm:h-8 text-xs font-semibold"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-9 w-9 sm:h-8 sm:w-8 touch-manipulation active:scale-95 shrink-0"
          onClick={() => set(value + 1)}
          disabled={value >= 5}
          aria-label={`Aumentar ${label}`}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function MapaPage() {
  const { hasAccess } = usePermissions();
  const qc = useQueryClient();
  const { companyId, setCompanyId } = useActiveCompany();
  const canCreate = hasAccess("mapa_estrategico", "create", companyId);
  const canEdit = hasAccess("mapa_estrategico", "update", companyId);
  const canDelete = hasAccess("mapa_estrategico", "delete", companyId);

  // Server functions
  const getMapaFn = useServerFn(getMapaData);
  const saveItemFn = useServerFn(saveMapaItem);
  const deleteItemFn = useServerFn(deleteMapaItem);
  const listCompaniesFn = useServerFn(listCompanies);

  // Queries
  const { data: companies = [], isLoading: loadingCompanies } = useQuery({
    queryKey: ["companies"],
    queryFn: () => listCompaniesFn(),
  });

  const {
    data: mapaData,
    isLoading: loadingMapa,
    isFetching,
  } = useQuery({
    queryKey: ["mapa", companyId],
    queryFn: () => (companyId ? getMapaFn({ data: { company_id: companyId } }) : null),
    enabled: !!companyId,
  });

  // Navigation & Search State
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [originFilter, setOriginFilter] = useState<string>("all");
  const [responsibleFilter, setResponsibleFilter] = useState<string>("all");
  const [diretrizFilter, setDiretrizFilter] = useState<string>("all");
  const [distribTab, setDistribTab] = useState<"origem" | "responsavel">("origem");
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});

  // Modals state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [itemModalMode, setItemModalMode] = useState<ItemModalMode>("diretriz");
  const [parentItemForSub, setParentItemForSub] = useState<MapaItem | null>(null);
  const [itemForm, setItemForm] = useState<ItemFormState>(INITIAL_FORM);

  const [pilarModalOpen, setPilarModalOpen] = useState(false);
  const [newPilarName, setNewPilarName] = useState("");

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<MapaItem | null>(null);

  // Detail expansion for action rows
  const [expandedActionDetails, setExpandedActionDetails] = useState<Record<string, boolean>>({});
  function toggleActionDetail(id: string) {
    setExpandedActionDetails((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  // Export state
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  async function handleExportPdf() {
    if (!mapaData?.company || !mapaData.pillars) return;
    setExportingPdf(true);
    try {
      const { exportMapaPdf } = await import("@/lib/mapa-pdf");
      const filterParts: string[] = [];
      if (originFilter !== "all") filterParts.push(`Origem: ${originFilter}`);
      if (responsibleFilter !== "all") filterParts.push(`Responsável: ${responsibleFilter}`);
      if (statusFilter !== "all") filterParts.push(`Status: ${statusFilter.replace(/_/g, " ")}`);
      if (diretrizFilter !== "all") filterParts.push(`Diretriz: Diretriz ${diretrizFilter}`);
      if (searchQuery.trim()) filterParts.push(`Busca: "${searchQuery.trim()}"`);
      const isFiltered = filterParts.length > 0;
      const pdfItems = isFiltered
        ? Object.values(treeByPillar).flatMap((roots) =>
            roots.flatMap((r) => [r, ...(r.children ?? [])]),
          )
        : mapaData.items;
      await exportMapaPdf({
        company: mapaData.company,
        pillars: mapaData.pillars,
        treeByPillar: isFiltered ? treeByPillar : mapaData.treeByPillar,
        items: pdfItems,
        filterLabel: isFiltered ? filterParts.join("  ·  ") : undefined,
      });
      toast.success("PDF exportado com sucesso!");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao exportar PDF");
    } finally {
      setExportingPdf(false);
    }
  }

  async function handleExportExcel() {
    if (!mapaData?.company || !mapaData.pillars) return;
    setExportingExcel(true);
    try {
      const { exportMapaExcel } = await import("@/lib/mapa-excel");
      exportMapaExcel({
        company: mapaData.company,
        pillars: mapaData.pillars,
        treeByPillar: mapaData.treeByPillar,
        items: mapaData.items,
      });
      toast.success("Excel exportado com sucesso!");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao exportar Excel");
    } finally {
      setExportingExcel(false);
    }
  }

  // Auto-expand all directives on first load
  useEffect(() => {
    if (mapaData?.items) {
      const initExp: Record<string, boolean> = {};
      mapaData.items.forEach((item) => {
        initExp[item.id] = true;
      });
      // also expand pillars
      mapaData.pillars.forEach((p) => {
        initExp[`pilar_${p.key}`] = true;
      });
      setExpandedNodes((prev) => (Object.keys(prev).length === 0 ? initExp : prev));
    }
  }, [mapaData]);

  // Expand / Collapse all
  function handleExpandAll() {
    if (!mapaData) return;
    const exp: Record<string, boolean> = {};
    mapaData.items?.forEach((item) => {
      exp[item.id] = true;
    });
    mapaData.pillars?.forEach((p) => {
      exp[`pilar_${p.key}`] = true;
    });
    setExpandedNodes(exp);
  }

  function handleCollapseAll() {
    if (!mapaData) return;
    const col: Record<string, boolean> = {};
    mapaData.items?.forEach((item) => {
      col[item.id] = false;
    });
    mapaData.pillars?.forEach((p) => {
      col[`pilar_${p.key}`] = false;
    });
    Object.keys(expandedNodes).forEach((k) => {
      col[k] = false;
    });
    setExpandedNodes(col);
  }

  function toggleNode(key: string) {
    setExpandedNodes((prev) => {
      const current = prev[key] !== false;
      return { ...prev, [key]: !current };
    });
  }

  // Mutations
  const saveMutation = useMutation({
    mutationFn: (payload: any) => saveItemFn({ data: payload }),
    onSuccess: () => {
      toast.success("Item salvo com sucesso!");
      setItemModalOpen(false);
      setPilarModalOpen(false);
      qc.invalidateQueries({ queryKey: ["mapa", companyId] });
      qc.invalidateQueries({ queryKey: ["action_plans", companyId] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Erro ao salvar item");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteItemFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Item excluído com sucesso!");
      setDeleteConfirmOpen(false);
      setItemToDelete(null);
      qc.invalidateQueries({ queryKey: ["mapa", companyId] });
      qc.invalidateQueries({ queryKey: ["action_plans", companyId] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Erro ao excluir item");
    },
  });

  // Modal Handlers
  function handleOpenNewDiretriz(pillarKey?: string) {
    if (!canCreate) return;
    setItemModalMode("diretriz");
    setParentItemForSub(null);
    const standardKeys = ["pessoas", "processo", "negocio"];
    const targetPillar = pillarKey || "processo";
    const isCustom = targetPillar && !standardKeys.includes(targetPillar.toLowerCase());

    const currentPillarRoots = mapaData?.treeByPillar?.[targetPillar.toLowerCase()] || [];
    const usedNums = new Set(currentPillarRoots.map((r) => r.diretriz_number || r.order_index));
    const firstAvailable = OFFICIAL_DIRETRIZES.find((d) => !usedNums.has(d.number));
    const suggestedNum = firstAvailable ? firstAvailable.number : 1;
    const suggestedTitle = firstAvailable ? firstAvailable.title : "";

    setItemForm({
      ...INITIAL_FORM,
      demand_type: targetPillar,
      custom_pillar: isCustom ? targetPillar.toUpperCase() : "",
      item_type: "diretriz",
      order_index: suggestedNum,
      title: suggestedTitle,
    });
    setItemModalOpen(true);
  }

  function handleOpenNewSubAction(parent: MapaItem) {
    if (!canCreate) return;
    setItemModalMode("desdobramento");
    setParentItemForSub(parent);
    const standardKeys = ["pessoas", "processo", "negocio"];
    const isCustom = parent.demand_type && !standardKeys.includes(parent.demand_type.toLowerCase());
    setItemForm({
      ...INITIAL_FORM,
      demand_type: parent.demand_type,
      parent_id: parent.id,
      item_type: "desdobramento",
      custom_pillar: parent.custom_pillar || (isCustom ? parent.demand_type.toUpperCase() : ""),
      sector: parent.sector || "",
      responsible: parent.responsible || "",
    });
    setItemModalOpen(true);
  }

  function handleOpenEdit(item: MapaItem) {
    if (!canEdit) return;
    setItemModalMode("edit");
    setParentItemForSub(null);
    const standardKeys = ["pessoas", "processo", "negocio"];
    const isCustom = item.demand_type && !standardKeys.includes(item.demand_type.toLowerCase());
    setItemForm({
      id: item.id,
      title: item.title,
      problem: item.problem || "",
      cause: item.cause || "",
      expected_result: item.expected_result || "",
      responsible: item.responsible || "",
      sector: item.sector || "",
      origin: item.origin || "",
      status: item.status,
      demand_type: item.demand_type,
      parent_id: item.parent_id || null,
      item_type: item.item_type,
      progress_pct: item.progress_pct,
      due_date: item.due_date || "",
      observations: item.observations || "",
      custom_pillar: item.custom_pillar || (isCustom ? item.demand_type.toUpperCase() : ""),
      order_index: item.diretriz_number || item.order_index || 1,
      gravity: item.gravity ?? 3,
      urgency: item.urgency ?? 3,
      trend: item.trend ?? 3,
    });
    setItemModalOpen(true);
  }

  function handleOpenDelete(item: MapaItem) {
    if (!canDelete) return;
    setItemToDelete(item);
    setDeleteConfirmOpen(true);
  }

  function handleSaveItem() {
    if (!companyId) {
      toast.error("Selecione uma empresa primeiro");
      return;
    }
    if (!itemForm.title.trim()) {
      toast.error("Informe o título do item");
      return;
    }

    saveMutation.mutate({
      id: itemForm.id,
      company_id: companyId,
      title: itemForm.title.trim(),
      problem: itemForm.problem.trim() || null,
      cause: itemForm.cause.trim() || null,
      expected_result: itemForm.expected_result.trim() || null,
      responsible: itemForm.responsible.trim() || null,
      sector: itemForm.sector.trim() || null,
      origin: itemForm.origin.trim() || null,
      status: itemForm.status,
      demand_type: itemForm.demand_type,
      parent_id: itemForm.parent_id,
      item_type: itemForm.item_type,
      progress_pct: itemForm.progress_pct,
      due_date: itemForm.due_date || null,
      observations: itemForm.observations.trim() || null,
      custom_pillar: itemForm.custom_pillar.trim() || null,
      order_index: itemForm.order_index || 1,
      diretriz_number: itemForm.order_index || 1,
      gravity: itemForm.gravity,
      urgency: itemForm.urgency,
      trend: itemForm.trend,
    });
  }

  function handleCreatePilar() {
    if (!companyId) return;
    const pName = newPilarName.trim();
    if (!pName) {
      toast.error("Informe o nome do pilar");
      return;
    }
    const pKey = pName.toLowerCase().replace(/\s+/g, "_");

    // Create initial guideline in this pillar
    saveMutation.mutate({
      company_id: companyId,
      title: `Diretriz Inicial: ${pName}`,
      demand_type: pKey,
      custom_pillar: pName.toUpperCase(),
      item_type: "diretriz",
      status: "aberto",
      progress_pct: 0,
    });
  }

  // Filter items
  const filteredPillars = useMemo(() => {
    if (!mapaData) return [];
    return mapaData.pillars;
  }, [mapaData]);

  const renameOptionFn = useServerFn(renameMapaOption);
  const deleteOptionFn = useServerFn(deleteMapaOption);

  // Custom & Deleted options local state (synced with localStorage)
  const [extraOrigins, setExtraOrigins] = useState<string[]>(() => {
    if (typeof window === "undefined" || !companyId) return [];
    try {
      const stored = localStorage.getItem(`mapa_custom_origins_${companyId}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [deletedOrigins, setDeletedOrigins] = useState<string[]>(() => {
    if (typeof window === "undefined" || !companyId) return [];
    try {
      const stored = localStorage.getItem(`mapa_deleted_origins_${companyId}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [extraResponsibles, setExtraResponsibles] = useState<string[]>(() => {
    if (typeof window === "undefined" || !companyId) return [];
    try {
      const stored = localStorage.getItem(`mapa_custom_responsibles_${companyId}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [deletedResponsibles, setDeletedResponsibles] = useState<string[]>(() => {
    if (typeof window === "undefined" || !companyId) return [];
    try {
      const stored = localStorage.getItem(`mapa_deleted_responsibles_${companyId}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (typeof window === "undefined" || !companyId) return;
    try {
      const o = localStorage.getItem(`mapa_custom_origins_${companyId}`);
      setExtraOrigins(o ? JSON.parse(o) : []);
      const dO = localStorage.getItem(`mapa_deleted_origins_${companyId}`);
      setDeletedOrigins(dO ? JSON.parse(dO) : []);
      const r = localStorage.getItem(`mapa_custom_responsibles_${companyId}`);
      setExtraResponsibles(r ? JSON.parse(r) : []);
      const dR = localStorage.getItem(`mapa_deleted_responsibles_${companyId}`);
      setDeletedResponsibles(dR ? JSON.parse(dR) : []);
    } catch {
      // ignore
    }
  }, [companyId]);

  // Listas distintas de origens e responsáveis para seleção e filtros (considerando edição/exclusão)
  const availableOrigins = useMemo(() => {
    const set = new Set<string>();
    DEFAULT_ORIGINS.forEach((o) => {
      if (!deletedOrigins.some((d) => d.toLowerCase() === o.toLowerCase())) {
        set.add(o);
      }
    });
    extraOrigins.forEach((o) => {
      if (!deletedOrigins.some((d) => d.toLowerCase() === o.toLowerCase())) {
        set.add(o);
      }
    });
    (mapaData?.items ?? []).forEach((item) => {
      parseMultiSelect(item.origin).forEach((o) => {
        if (!deletedOrigins.some((d) => d.toLowerCase() === o.toLowerCase())) {
          set.add(o);
        }
      });
    });
    return Array.from(set).sort();
  }, [mapaData?.items, extraOrigins, deletedOrigins]);

  const availableResponsibles = useMemo(() => {
    const set = new Set<string>();
    extraResponsibles.forEach((r) => {
      if (!deletedResponsibles.some((d) => d.toLowerCase() === r.toLowerCase())) {
        set.add(r);
      }
    });
    (mapaData?.items ?? []).forEach((item) => {
      parseMultiSelect(item.responsible).forEach((r) => {
        if (!deletedResponsibles.some((d) => d.toLowerCase() === r.toLowerCase())) {
          set.add(r);
        }
      });
    });
    return Array.from(set).sort();
  }, [mapaData?.items, extraResponsibles, deletedResponsibles]);

  const handleEditOrigin = async (oldVal: string, newVal: string) => {
    if (!companyId) return;
    try {
      const updatedExtra = extraOrigins.map((o) =>
        o.toLowerCase() === oldVal.toLowerCase() ? newVal : o
      );
      if (!updatedExtra.includes(newVal)) updatedExtra.push(newVal);
      setExtraOrigins(updatedExtra);
      localStorage.setItem(`mapa_custom_origins_${companyId}`, JSON.stringify(updatedExtra));

      await renameOptionFn({
        data: {
          company_id: companyId,
          field: "origin",
          old_value: oldVal,
          new_value: newVal,
        },
      });

      qc.invalidateQueries({ queryKey: ["mapa", companyId] });
      toast.success(`Origem "${oldVal}" renomeada para "${newVal}"!`);
    } catch (err: any) {
      toast.error(`Erro ao renomear origem: ${err?.message || "falha ao salvar"}`);
    }
  };

  const handleDeleteOrigin = async (valToDelete: string) => {
    if (!companyId) return;
    try {
      const updatedExtra = extraOrigins.filter(
        (o) => o.toLowerCase() !== valToDelete.toLowerCase()
      );
      setExtraOrigins(updatedExtra);
      localStorage.setItem(`mapa_custom_origins_${companyId}`, JSON.stringify(updatedExtra));

      const updatedDeleted = Array.from(new Set([...deletedOrigins, valToDelete]));
      setDeletedOrigins(updatedDeleted);
      localStorage.setItem(`mapa_deleted_origins_${companyId}`, JSON.stringify(updatedDeleted));

      await deleteOptionFn({
        data: {
          company_id: companyId,
          field: "origin",
          value_to_delete: valToDelete,
        },
      });

      qc.invalidateQueries({ queryKey: ["mapa", companyId] });
      toast.success(`Origem "${valToDelete}" excluída com sucesso!`);
    } catch (err: any) {
      toast.error(`Erro ao excluir origem: ${err?.message || "falha ao excluir"}`);
    }
  };

  const handleEditResponsible = async (oldVal: string, newVal: string) => {
    if (!companyId) return;
    try {
      const updatedExtra = extraResponsibles.map((r) =>
        r.toLowerCase() === oldVal.toLowerCase() ? newVal : r
      );
      if (!updatedExtra.includes(newVal)) updatedExtra.push(newVal);
      setExtraResponsibles(updatedExtra);
      localStorage.setItem(`mapa_custom_responsibles_${companyId}`, JSON.stringify(updatedExtra));

      await renameOptionFn({
        data: {
          company_id: companyId,
          field: "responsible",
          old_value: oldVal,
          new_value: newVal,
        },
      });

      qc.invalidateQueries({ queryKey: ["mapa", companyId] });
      toast.success(`Responsável "${oldVal}" renomeado para "${newVal}"!`);
    } catch (err: any) {
      toast.error(`Erro ao renomear responsável: ${err?.message || "falha ao salvar"}`);
    }
  };

  const handleDeleteResponsible = async (valToDelete: string) => {
    if (!companyId) return;
    try {
      const updatedExtra = extraResponsibles.filter(
        (r) => r.toLowerCase() !== valToDelete.toLowerCase()
      );
      setExtraResponsibles(updatedExtra);
      localStorage.setItem(`mapa_custom_responsibles_${companyId}`, JSON.stringify(updatedExtra));

      const updatedDeleted = Array.from(new Set([...deletedResponsibles, valToDelete]));
      setDeletedResponsibles(updatedDeleted);
      localStorage.setItem(`mapa_deleted_responsibles_${companyId}`, JSON.stringify(updatedDeleted));

      await deleteOptionFn({
        data: {
          company_id: companyId,
          field: "responsible",
          value_to_delete: valToDelete,
        },
      });

      qc.invalidateQueries({ queryKey: ["mapa", companyId] });
      toast.success(`Responsável "${valToDelete}" excluído com sucesso!`);
    } catch (err: any) {
      toast.error(`Erro ao excluir responsável: ${err?.message || "falha ao excluir"}`);
    }
  };

  // Indicador visual: % de ações por frente estratégica por origem e por responsável
  const frenteDistribution = useMemo(() => {
    if (!mapaData?.pillars || !mapaData?.items) return [];

    return mapaData.pillars.map((pillar) => {
      const pKey = pillar.key.toLowerCase();
      const pAcoes = (mapaData.items ?? []).filter(
        (i) => i.item_type !== "diretriz" && i.demand_type.toLowerCase() === pKey
      );
      const totalAcoes = pAcoes.length;

      // Distribuição por Origem
      const originCountMap: Record<string, number> = {};
      pAcoes.forEach((a) => {
        const origins = parseMultiSelect(a.origin);
        if (origins.length === 0) {
          originCountMap["Não definida"] = (originCountMap["Não definida"] || 0) + 1;
        } else {
          origins.forEach((o) => {
            originCountMap[o] = (originCountMap[o] || 0) + 1;
          });
        }
      });

      const originBreakdown = Object.entries(originCountMap)
        .map(([name, count]) => ({
          name,
          count,
          pct: totalAcoes > 0 ? Math.round((count / totalAcoes) * 100) : 0,
        }))
        .sort((a, b) => b.count - a.count);

      // Distribuição por Responsável
      const respCountMap: Record<string, number> = {};
      pAcoes.forEach((a) => {
        const resps = parseMultiSelect(a.responsible);
        if (resps.length === 0) {
          respCountMap["Não atribuído"] = (respCountMap["Não atribuído"] || 0) + 1;
        } else {
          resps.forEach((r) => {
            respCountMap[r] = (respCountMap[r] || 0) + 1;
          });
        }
      });

      const respBreakdown = Object.entries(respCountMap)
        .map(([name, count]) => ({
          name,
          count,
          pct: totalAcoes > 0 ? Math.round((count / totalAcoes) * 100) : 0,
        }))
        .sort((a, b) => b.count - a.count);

      return {
        pillar,
        totalAcoes,
        originBreakdown,
        respBreakdown,
      };
    });
  }, [mapaData?.pillars, mapaData?.items]);

  // Opções para o filtro de diretrizes (baseado nas 16 diretrizes oficiais + personalizadas)
  const allDiretrizFilterOptions = useMemo(() => {
    const list: { number: number; title: string; label: string }[] = OFFICIAL_DIRETRIZES.map((d) => ({
      number: d.number,
      title: d.title,
      label: `Diretriz ${d.number} - ${d.title}`,
    }));

    if (mapaData?.treeByPillar) {
      const known = new Set(list.map((o) => o.number));
      Object.values(mapaData.treeByPillar).forEach((roots) => {
        roots.forEach((root) => {
          const num = root.diretriz_number || root.order_index;
          if (num && num > 0 && !known.has(num)) {
            known.add(num);
            list.push({
              number: num,
              title: root.title,
              label: `Diretriz ${num} - ${root.title}`,
            });
          }
        });
      });
    }

    return list.sort((a, b) => a.number - b.number);
  }, [mapaData?.treeByPillar]);

  const treeByPillar = useMemo(() => {
    if (!mapaData) return {};
    const q = searchQuery.toLowerCase().trim();
    const hasFilter =
      Boolean(q) ||
      statusFilter !== "all" ||
      originFilter !== "all" ||
      responsibleFilter !== "all" ||
      diretrizFilter !== "all";

    if (!hasFilter) {
      return mapaData.treeByPillar;
    }

    // Filter tree nodes
    const filtered: Record<string, MapaItem[]> = {};

    for (const [pKey, roots] of Object.entries(mapaData.treeByPillar)) {
      const matchedRoots = roots
        .filter((root) => {
          if (diretrizFilter !== "all") {
            const dirNum = root.diretriz_number || root.order_index;
            if (dirNum !== Number(diretrizFilter)) {
              return false;
            }
          }
          return true;
        })
        .map((root) => {
          const rootOrigins = parseMultiSelect(root.origin);
          const rootResps = parseMultiSelect(root.responsible);

          const matchOriginSelf =
            originFilter === "all" ||
            rootOrigins.some((o) => o.toLowerCase() === originFilter.toLowerCase());
          const matchRespSelf =
            responsibleFilter === "all" ||
            rootResps.some((r) => r.toLowerCase() === responsibleFilter.toLowerCase());

          const matchSelf =
            (!q ||
              root.title.toLowerCase().includes(q) ||
              rootResps.some((r) => r.toLowerCase().includes(q)) ||
              rootOrigins.some((o) => o.toLowerCase().includes(q)) ||
              (root.observations && root.observations.toLowerCase().includes(q))) &&
            (statusFilter === "all" || root.status === statusFilter) &&
            matchOriginSelf &&
            matchRespSelf;

          const matchedChildren = (root.children ?? []).filter((child) => {
            const childOrigins = parseMultiSelect(child.origin);
            const childResps = parseMultiSelect(child.responsible);

            const matchOriginChild =
              originFilter === "all" ||
              childOrigins.some((o) => o.toLowerCase() === originFilter.toLowerCase());
            const matchRespChild =
              responsibleFilter === "all" ||
              childResps.some((r) => r.toLowerCase() === responsibleFilter.toLowerCase());

            const matchChild =
              (!q ||
                child.title.toLowerCase().includes(q) ||
                childResps.some((r) => r.toLowerCase().includes(q)) ||
                childOrigins.some((o) => o.toLowerCase().includes(q)) ||
                (child.observations && child.observations.toLowerCase().includes(q))) &&
              (statusFilter === "all" || child.status === statusFilter) &&
              matchOriginChild &&
              matchRespChild;

            return matchChild;
          });

          const hasInnerFilters =
            Boolean(q) ||
            statusFilter !== "all" ||
            originFilter !== "all" ||
            responsibleFilter !== "all";

          if (!hasInnerFilters) {
            return root;
          }

          if (matchSelf || matchedChildren.length > 0) {
            return {
              ...root,
              children: matchSelf ? (root.children ?? []) : matchedChildren,
            };
          }
          return null;
        })
        .filter(Boolean) as MapaItem[];

      filtered[pKey] = matchedRoots;
    }

    return filtered;
  }, [mapaData, searchQuery, statusFilter, originFilter, responsibleFilter, diretrizFilter]);

  const totalAcoes = useMemo(() => {
    if (!mapaData?.items) return 0;
    return mapaData.items.filter((i) => i.item_type !== "diretriz").length;
  }, [mapaData]);

  const totalDiretrizes = useMemo(() => {
    if (!mapaData?.items) return 0;
    return mapaData.items.filter((i) => i.item_type === "diretriz").length;
  }, [mapaData]);

  const currentCompany = companies.find((c: any) => c.id === companyId);

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col gap-4 border-b pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Map className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-foreground">
                Mapa Estratégico
              </h1>
              <p className="text-xs text-muted-foreground">
                Pilares operacionais, diretrizes em cascata e desdobramentos de ação sincronizados.
              </p>
            </div>
          </div>
        </div>

        {/* Company Picker & Global Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
            <Select
              value={companyId ?? ""}
              onValueChange={(val) => {
                setCompanyId(val || null);
              }}
            >
              <SelectTrigger className="h-9 w-60 text-xs font-semibold bg-background shadow-sm border-border/70">
                <SelectValue placeholder="Selecione a empresa..." />
              </SelectTrigger>
              <SelectContent>
                {companies.map((c: any) => (
                  <SelectItem key={c.id} value={c.id} className="text-xs font-medium">
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {companyId && canCreate && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="h-9 text-xs gap-1.5 shadow-sm"
                onClick={() => setPilarModalOpen(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                Novo Pilar
              </Button>
              <Button
                size="sm"
                className="h-9 text-xs gap-1.5 shadow-sm"
                onClick={() => handleOpenNewDiretriz()}
              >
                <Plus className="h-3.5 w-3.5" />
                Nova Diretriz
              </Button>
            </>
          )}
          {companyId && (
            <Button
              variant="outline"
              size="sm"
              className="h-9 text-xs gap-1.5 shadow-sm border-primary/40 text-primary sm:hidden"
              onClick={() =>
                document.getElementById("mapa-controles")?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
            >
              <Download className="h-3.5 w-3.5" />
              Filtrar / PDF
            </Button>
          )}
        </div>
      </div>

      {/* When no company selected */}
      {!companyId ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center border-dashed border-2 border-border/80 bg-muted/10">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-4 shadow-inner">
            <Building2 className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Selecione uma Empresa para Carregar o Mapa
          </h2>
          <p className="mt-2 text-sm text-muted-foreground max-w-md">
            O Mapa Estratégico é individualizado por cliente e conectado diretamente aos planos de
            ação e painel do cliente da empresa.
          </p>
          <div className="mt-6 w-full max-w-xs">
            <Select
              onValueChange={(val) => {
                setCompanyId(val);
              }}
            >
              <SelectTrigger className="h-10 text-sm font-semibold">
                <SelectValue placeholder="Escolha uma empresa..." />
              </SelectTrigger>
              <SelectContent>
                {companies.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </Card>
      ) : loadingMapa ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="h-40 animate-pulse bg-muted/40 p-5" />
            ))}
          </div>
          <Card className="h-64 animate-pulse bg-muted/40 p-6" />
        </div>
      ) : (
        <>
          {/* 1. CARDS DE RESUMO PARA OS PILARES PRINCIPAIS */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-primary" /> Pilares Estratégicos —{" "}
                {currentCompany?.name}
              </h2>
              <span className="text-xs text-muted-foreground">
                {totalAcoes} {totalAcoes === 1 ? "ação de desdobramento" : "ações de desdobramento"}
                {totalDiretrizes > 0 &&
                  ` em ${totalDiretrizes} ${totalDiretrizes === 1 ? "diretriz" : "diretrizes"}`}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredPillars.map((p) => (
                <Card
                  key={p.key}
                  className={cn(
                    "relative overflow-hidden p-5 transition-all duration-200 hover:shadow-md border",
                    p.border,
                    "bg-gradient-to-br",
                    p.gradient,
                    "bg-card",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span
                        className={cn(
                          "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-extrabold uppercase tracking-wider",
                          p.badge,
                        )}
                      >
                        {p.name}
                      </span>
                      {p.description && (
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-1">
                          {p.description}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-black tabular-nums tracking-tight text-foreground">
                        {p.progress_pct}%
                      </span>
                      <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
                        Avanço
                      </p>
                    </div>
                  </div>

                  {/* Barra de Progresso Visual */}
                  <div className="mt-4 space-y-1.5">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted/60 dark:bg-muted/30">
                      <div
                        className={cn(
                          "h-full transition-all duration-500 rounded-full",
                          p.progressColor,
                        )}
                        style={{ width: `${Math.min(100, Math.max(0, p.progress_pct))}%` }}
                      />
                    </div>
                  </div>

                  {/* Métricas Detalhadas: Concluídas, Em Andamento, A Iniciar, Não será feito */}
                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-1.5 border-t pt-3 text-center">
                    <div className="rounded-md bg-emerald-50/60 dark:bg-emerald-950/20 p-1 border border-emerald-200/50 dark:border-emerald-800/40">
                      <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        <span className="tabular-nums">{p.concluidas}</span>
                      </div>
                      <span className="text-[9px] text-muted-foreground font-medium">
                        Concluídas
                      </span>
                    </div>

                    <div className="rounded-md bg-blue-50/60 dark:bg-blue-950/20 p-1 border border-blue-200/50 dark:border-blue-800/40">
                      <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-blue-700 dark:text-blue-400">
                        <Clock className="h-3 w-3" />
                        <span className="tabular-nums">{p.em_andamento}</span>
                      </div>
                      <span className="text-[9px] text-muted-foreground font-medium">Em curso</span>
                    </div>

                    <div className="rounded-md bg-slate-50/60 dark:bg-slate-900/30 p-1 border border-slate-200/50 dark:border-slate-700/40">
                      <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        <Circle className="h-3 w-3" />
                        <span className="tabular-nums">{p.a_iniciar}</span>
                      </div>
                      <span className="text-[9px] text-muted-foreground font-medium">
                        A iniciar
                      </span>
                    </div>

                    <div className="rounded-md bg-rose-50/60 dark:bg-rose-950/20 p-1 border border-rose-200/50 dark:border-rose-800/40">
                      <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-rose-700 dark:text-rose-400">
                        <AlertCircle className="h-3 w-3" />
                        <span className="tabular-nums">{p.nao_sera_feito}</span>
                      </div>
                      <span className="text-[9px] text-muted-foreground font-medium">Não fará</span>
                    </div>
                  </div>

                  {/* Quick Action */}
                  <div className={cn("mt-3 flex justify-end", !canCreate && "hidden")}>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-[11px] px-2 text-muted-foreground hover:text-foreground gap-1"
                      onClick={() => handleOpenNewDiretriz(p.key)}
                    >
                      <Plus className="h-3 w-3" />
                      Adicionar diretriz
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </div>

          {/* 1.5. INDICADOR VISUAL: % DE AÇÕES POR FRENTE (ORIGEM & RESPONSÁVEL) */}
          <Card className="p-4 shadow-sm border-border/70 bg-card">
            <div className="flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/60">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                    <BarChart3 className="h-4 w-4 text-primary" />
                    Distribuição Estratégica das Frentes (% de Ações)
                  </h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Representatividade percentual das ações de desdobramento mapeadas por frente estratégica, por origem e por responsável.
                  </p>
                </div>

                <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-lg self-start sm:self-auto">
                  <Button
                    type="button"
                    size="sm"
                    variant={distribTab === "origem" ? "default" : "ghost"}
                    className={cn(
                      "h-7 text-xs font-semibold px-2.5 gap-1.5",
                      distribTab === "origem" ? "shadow-sm" : "text-muted-foreground"
                    )}
                    onClick={() => setDistribTab("origem")}
                  >
                    <Tag className="h-3 w-3" />
                    Por Origem
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={distribTab === "responsavel" ? "default" : "ghost"}
                    className={cn(
                      "h-7 text-xs font-semibold px-2.5 gap-1.5",
                      distribTab === "responsavel" ? "shadow-sm" : "text-muted-foreground"
                    )}
                    onClick={() => setDistribTab("responsavel")}
                  >
                    <Users className="h-3 w-3" />
                    Por Resp. pela Execução
                  </Button>
                </div>
              </div>

              {/* Grid de Frentes */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                {frenteDistribution.map(({ pillar, totalAcoes: fTotal, originBreakdown, respBreakdown }) => {
                  const breakdown = distribTab === "origem" ? originBreakdown : respBreakdown;
                  const PALETTE = [
                    "bg-blue-600",
                    "bg-emerald-600",
                    "bg-violet-600",
                    "bg-amber-600",
                    "bg-rose-600",
                    "bg-teal-600",
                    "bg-indigo-600",
                    "bg-slate-500",
                  ];

                  return (
                    <div
                      key={pillar.key}
                      className="rounded-xl border border-border/70 p-3 bg-muted/20 flex flex-col justify-between space-y-3"
                    >
                      {/* Header do Pilar */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className={cn("px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider", pillar.badge)}>
                            {pillar.name}
                          </span>
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {fTotal} {fTotal === 1 ? "ação" : "ações"}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-foreground">
                          {pillar.progress_pct}% avanço
                        </span>
                      </div>

                      {/* Segmented Progress Bar */}
                      {fTotal === 0 ? (
                        <div className="text-[11px] text-muted-foreground italic py-3 text-center">
                          Nenhuma ação cadastrada nesta frente.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="h-3 w-full rounded-full overflow-hidden bg-muted/60 flex shadow-inner">
                            {breakdown.map((item, bIdx) => {
                              const colorClass = PALETTE[bIdx % PALETTE.length];
                              const isFiltered =
                                distribTab === "origem"
                                  ? originFilter.toLowerCase() === item.name.toLowerCase()
                                  : responsibleFilter.toLowerCase() === item.name.toLowerCase();

                              return (
                                <div
                                  key={item.name}
                                  style={{ width: `${Math.max(item.pct, 3)}%` }}
                                  className={cn(
                                    colorClass,
                                    "h-full transition-all duration-300 relative group cursor-pointer",
                                    isFiltered && "ring-2 ring-primary ring-offset-1 z-10"
                                  )}
                                  title={`${item.name}: ${item.pct}% (${item.count} ${item.count === 1 ? "ação" : "ações"})`}
                                  onClick={() => {
                                    if (distribTab === "origem") {
                                      setOriginFilter(originFilter === item.name ? "all" : item.name);
                                    } else {
                                      setResponsibleFilter(responsibleFilter === item.name ? "all" : item.name);
                                    }
                                  }}
                                />
                              );
                            })}
                          </div>

                          {/* Lista de itens com % */}
                          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-1">
                            {breakdown.map((item, bIdx) => {
                              const colorClass = PALETTE[bIdx % PALETTE.length];
                              const isFiltered =
                                distribTab === "origem"
                                  ? originFilter.toLowerCase() === item.name.toLowerCase()
                                  : responsibleFilter.toLowerCase() === item.name.toLowerCase();

                              return (
                                <button
                                  key={item.name}
                                  type="button"
                                  onClick={() => {
                                    if (distribTab === "origem") {
                                      setOriginFilter(originFilter === item.name ? "all" : item.name);
                                    } else {
                                      setResponsibleFilter(responsibleFilter === item.name ? "all" : item.name);
                                    }
                                  }}
                                  className={cn(
                                    "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors border select-none text-left",
                                    isFiltered
                                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                                      : "bg-background hover:bg-muted text-foreground/80 border-border/60"
                                  )}
                                  title="Clique para filtrar por este item"
                                >
                                  <span className={cn("w-2 h-2 rounded-full shrink-0", colorClass)} />
                                  <span className="truncate max-w-[110px]">{item.name}</span>
                                  <span className="font-bold tabular-nums ml-0.5">
                                    {item.pct}%
                                  </span>
                                  <span className="text-[9px] text-muted-foreground tabular-nums">
                                    ({item.count})
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </Card>

          {/* 2. CONTROLES DE BUSCA E NAVEGAÇÃO */}
          <Card id="mapa-controles" className="scroll-mt-20 p-3.5 shadow-sm border-border/70">
            <p className="mb-2 text-xs font-semibold text-muted-foreground sm:hidden">Filtros e relatórios — o PDF segue os filtros escolhidos</p>
            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-1 sm:flex-wrap sm:items-center">
                  <div className="relative col-span-2 sm:flex-1 sm:min-w-[200px] sm:max-w-sm">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Buscar ação, responsável ou observação..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-8 h-9 text-xs"
                    />
                  </div>

                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="h-9 w-full min-w-0 text-xs sm:w-36">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os status</SelectItem>
                      <SelectItem value="aberto">A iniciar</SelectItem>
                      <SelectItem value="em_andamento">Em andamento</SelectItem>
                      <SelectItem value="concluido">Concluídos</SelectItem>
                      <SelectItem value="nao_sera_feito">Não será feito</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={originFilter} onValueChange={setOriginFilter}>
                    <SelectTrigger className="h-9 w-full min-w-0 text-xs sm:w-40">
                      <div className="flex items-center gap-1.5 truncate">
                        <Tag className="h-3 w-3 text-muted-foreground shrink-0" />
                        <SelectValue placeholder="Origem" />
                      </div>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as origens</SelectItem>
                      {availableOrigins.map((orig) => (
                        <SelectItem key={orig} value={orig} className="text-xs">
                          {orig}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="col-span-2 min-w-0 sm:col-span-1">
                  <Select value={responsibleFilter} onValueChange={setResponsibleFilter}>
                    <SelectTrigger className="h-9 w-full min-w-0 text-xs sm:w-44">
                      <div className="flex items-center gap-1.5 truncate">
                        <Users className="h-3 w-3 text-muted-foreground shrink-0" />
                        <SelectValue placeholder="Responsável pela Execução" />
                      </div>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os responsáveis pela execução</SelectItem>
                      {availableResponsibles.map((resp) => (
                        <SelectItem key={resp} value={resp} className="text-xs">
                          {resp}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  </div>

                  <Select value={diretrizFilter} onValueChange={setDiretrizFilter}>
                    <SelectTrigger className="h-9 w-full min-w-0 text-xs sm:w-44">
                      <div className="flex items-center gap-1.5 truncate">
                        <Filter className="h-3 w-3 text-muted-foreground shrink-0" />
                        <SelectValue placeholder="Diretriz">
                          {diretrizFilter === "all"
                            ? "Todas as diretrizes"
                            : `Diretriz ${diretrizFilter}`}
                        </SelectValue>
                      </div>
                    </SelectTrigger>
                    <SelectContent className="max-h-80 w-[340px] sm:w-[420px]">
                      <SelectItem value="all" className="text-xs font-semibold">
                        Todas as diretrizes (1 a 16)
                      </SelectItem>
                      {allDiretrizFilterOptions.map((opt) => (
                        <SelectItem key={opt.number} value={String(opt.number)} className="text-xs py-2">
                          <div className="flex items-start gap-1.5">
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 font-black shrink-0 bg-primary/10 text-primary border-primary/20">
                              D{opt.number}
                            </Badge>
                            <span className="line-clamp-2 text-[11px] leading-tight text-foreground/90">
                              {opt.title}
                            </span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {(originFilter !== "all" || responsibleFilter !== "all" || statusFilter !== "all" || diretrizFilter !== "all" || Boolean(searchQuery)) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="col-span-2 h-9 w-full sm:w-auto text-xs text-muted-foreground hover:text-foreground gap-1 px-2.5"
                      onClick={() => {
                        setSearchQuery("");
                        setStatusFilter("all");
                        setOriginFilter("all");
                        setResponsibleFilter("all");
                        setDiretrizFilter("all");
                      }}
                    >
                      <X className="h-3.5 w-3.5" />
                      Limpar filtros
                    </Button>
                  )}
                </div>

              <div className="grid grid-cols-4 gap-1.5 border-t border-border/60 pt-2.5 sm:flex sm:items-center sm:border-0 sm:pt-0">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 min-w-0 text-xs gap-1.5 px-2"
                  onClick={handleExpandAll}
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span className="truncate"><span className="sm:hidden">Abrir</span><span className="hidden sm:inline">Expandir tudo</span></span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 min-w-0 text-xs gap-1.5 px-2"
                  onClick={handleCollapseAll}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                  <span className="truncate"><span className="sm:hidden">Fechar</span><span className="hidden sm:inline">Recolher tudo</span></span>
                </Button>

                <div className="hidden sm:block w-px h-6 bg-border mx-1" />

                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 min-w-0 text-xs gap-1.5 px-2 border-primary/40 text-primary"
                  onClick={handleExportPdf}
                  disabled={exportingPdf || !mapaData}
                >
                  <Download className="h-3.5 w-3.5" />
                  {exportingPdf ? "Gerando..." : "PDF"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 min-w-0 text-xs gap-1.5 px-2"
                  onClick={handleExportExcel}
                  disabled={exportingExcel || !mapaData}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  {exportingExcel ? "Gerando..." : "Excel"}
                </Button>
              </div>
            </div>
          </Card>

          {/* 3. HIERARQUIA INTERCONECTADA (ÁRVORE EXPANSÍVEL / ACORDEÃO) */}
          <div className="space-y-4">
            {filteredPillars.map((pilar) => {
              const pilarKey = `pilar_${pilar.key}`;
              const isPilarOpen = expandedNodes[pilarKey] !== false;
              const roots = treeByPillar[pilar.key] || [];

              return (
                <div
                  key={pilar.key}
                  className="rounded-xl border border-border/80 bg-card shadow-sm overflow-hidden"
                >
                  {/* Nível 1: Cabeçalho do Pilar */}
                  <div
                    className={cn(
                      "flex items-center justify-between p-3.5 sm:px-4 cursor-pointer select-none transition-colors border-b",
                      "bg-muted/40 hover:bg-muted/60",
                    )}
                    onClick={() => toggleNode(pilarKey)}
                  >
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        aria-label="Expandir pilar"
                        className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-foreground transition-transform duration-200"
                      >
                        <ChevronDown
                          className={cn(
                            "h-4 w-4 transition-transform duration-200",
                            !isPilarOpen && "-rotate-90",
                          )}
                        />
                      </button>

                      <div className="flex items-center gap-2.5">
                        <span
                          className={cn(
                            "px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-wider",
                            pilar.badge,
                          )}
                        >
                          {pilar.name}
                        </span>
                        <span className="text-xs text-muted-foreground font-medium">
                          ({pilar.total_diretrizes}{" "}
                          {pilar.total_diretrizes === 1 ? "diretriz" : "diretrizes"},{" "}
                          {pilar.total_desdobramentos}{" "}
                          {pilar.total_desdobramentos === 1 ? "ação" : "ações"})
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-2">
                        <div className="hidden sm:block w-24 h-2 rounded-full bg-muted overflow-hidden">
                          <div
                            className={cn("h-full rounded-full", pilar.progressColor)}
                            style={{ width: `${pilar.progress_pct}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold tabular-nums text-foreground">
                          {pilar.progress_pct}%
                        </span>
                      </div>

                      <Button
                        size="sm"
                        variant="ghost"
                        hidden={!canCreate}
                        className="h-8 text-xs gap-1 text-primary hover:text-primary hover:bg-primary/10"
                        onClick={() => handleOpenNewDiretriz(pilar.key)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Nova Diretriz</span>
                      </Button>
                    </div>
                  </div>

                  {/* Conteúdo do Pilar: Diretrizes e Desdobramentos */}
                  {isPilarOpen && (
                    <div className="divide-y divide-border/60">
                      {roots.length === 0 ? (
                        <div className="p-6 text-center text-xs text-muted-foreground">
                          Nenhuma diretriz cadastrada para este pilar. Clique em "Nova Diretriz"
                          para começar.
                        </div>
                      ) : (
                        roots.map((diretriz, dirIdx) => {
                          const isDirOpen = expandedNodes[diretriz.id] !== false;
                          const children = diretriz.children || [];
                          const completedChildren = children.filter(
                            (c) => c.status === "concluido",
                          ).length;
                          const dirStatus = statusInfo(diretriz.status);
                          const dirNumber = diretriz.diretriz_number || diretriz.order_index || (dirIdx + 1);

                          return (
                            <div key={diretriz.id} className="bg-background/50 transition-colors">
                              {/* Nível 2: Diretriz (Ação Mãe) */}
                              <div
                                className={cn(
                                  "flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:px-4 hover:bg-muted/30 transition-colors cursor-pointer",
                                  isDirOpen && children.length > 0 && "bg-muted/15",
                                )}
                                onClick={() => toggleNode(diretriz.id)}
                              >
                                <div className="flex items-start gap-3 min-w-0 flex-1">
                                  {/* Expand toggle */}
                                  <button
                                    type="button"
                                    aria-label="Expandir diretriz"
                                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground mt-0.5 transition-transform duration-200"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleNode(diretriz.id);
                                    }}
                                  >
                                    <ChevronDown
                                      className={cn(
                                        "h-4 w-4 transition-transform duration-200",
                                        !isDirOpen && "-rotate-90",
                                      )}
                                    />
                                  </button>

                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-xs font-black text-primary tabular-nums shrink-0">
                                        {dirNumber}.
                                      </span>
                                      <h3 className="text-sm font-bold text-foreground hover:text-primary transition-colors">
                                        {diretriz.title}
                                      </h3>
                                      <Badge
                                        variant="outline"
                                        className={cn(
                                          "text-[10px] px-1.5 py-0 h-4.5 gap-1 font-medium",
                                          dirStatus.badgeClass,
                                        )}
                                      >
                                        <dirStatus.icon className="h-2.5 w-2.5" />
                                        {dirStatus.label}
                                      </Badge>
                                      {children.length > 0 ? (
                                        <Badge
                                          variant="secondary"
                                          className="text-[10px] px-1.5 py-0 h-4.5 font-bold tabular-nums"
                                        >
                                          {completedChildren}/{children.length}{" "}
                                          {children.length === 1 ? "ação" : "ações"}
                                        </Badge>
                                      ) : (
                                        <Badge
                                          variant="outline"
                                          className="text-[10px] px-1.5 py-0 h-4.5 text-muted-foreground"
                                        >
                                          0 ações
                                        </Badge>
                                      )}
                                    </div>

                                    {/* Sub-info: Prazo, Observação */}
                                    <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                                      {diretriz.due_date && (
                                        <span className="inline-flex items-center gap-1 text-[11px]">
                                          <Calendar className="h-3 w-3 text-muted-foreground" />
                                          {new Date(diretriz.due_date).toLocaleDateString("pt-BR")}
                                        </span>
                                      )}
                                      {diretriz.observations && (
                                        <span className="text-[11px] text-muted-foreground italic truncate max-w-sm">
                                          "{diretriz.observations}"
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Barra de progresso e botões de ação */}
                                <div
                                  className="flex items-center gap-3 shrink-0 self-end sm:self-center pl-8 sm:pl-0"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {/* Progresso visual da Diretriz */}
                                  <div className="flex items-center gap-2">
                                    <div className="w-16 sm:w-20 h-2 rounded-full bg-muted overflow-hidden">
                                      <div
                                        className="h-full bg-primary transition-all duration-300 rounded-full"
                                        style={{ width: `${diretriz.progress_pct}%` }}
                                      />
                                    </div>
                                    <span className="text-[11px] font-bold tabular-nums text-foreground w-8 text-right">
                                      {diretriz.progress_pct}%
                                    </span>
                                  </div>

                                  {/* Botão para adicionar desdobramento */}
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    hidden={!canCreate}
                                    className="h-7 text-[11px] px-2 gap-1"
                                    onClick={() => handleOpenNewSubAction(diretriz)}
                                    title="Adicionar Desdobramento / Ação prática"
                                  >
                                    <CornerDownRight className="h-3 w-3" />
                                    <span className="hidden md:inline">+ Desdobramento</span>
                                  </Button>

                                  {/* Editar */}
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 sm:h-7 sm:w-7 touch-manipulation active:scale-95 text-muted-foreground hover:text-foreground shrink-0"
                                    onClick={() => handleOpenEdit(diretriz)}
                                    hidden={!canEdit}
                                    title="Editar Diretriz"
                                  >
                                    <Pencil className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                  </Button>

                                  {/* Excluir */}
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 sm:h-7 sm:w-7 touch-manipulation active:scale-95 text-muted-foreground hover:text-destructive shrink-0"
                                    onClick={() => handleOpenDelete(diretriz)}
                                    hidden={!canDelete}
                                    title="Excluir Diretriz"
                                  >
                                    <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                  </Button>
                                </div>
                              </div>

                              {/* Nível 3: Ações Estratégicas e Desdobramentos (Filhos) */}
                              {isDirOpen && children.length > 0 && (
                                <div className="bg-muted/10 pl-8 sm:pl-12 pr-3.5 sm:pr-4 py-2 space-y-1.5 border-t border-border/40">
                                  {children.map((sub, subIdx) => {
                                    const subStatus = statusInfo(sub.status);

                                    return (
                                      <div
                                        key={sub.id}
                                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-lg border border-border/50 bg-background/80 hover:bg-background transition-shadow hover:shadow-xs"
                                      >
                                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5 shrink-0">
                                            <CornerDownRight className="h-3.5 w-3.5 text-muted-foreground/70" />
                                            <span className="font-bold tabular-nums text-foreground/70">
                                              {dirNumber}.{subIdx + 1}
                                            </span>
                                          </div>

                                          <div className="min-w-0 flex-1 space-y-0.5">
                                            <div className="flex items-center gap-2 flex-wrap">
                                              <p className="text-xs font-semibold text-foreground">
                                                {sub.title}
                                              </p>
                                              <Badge
                                                variant="outline"
                                                className={cn(
                                                  "text-[9px] px-1.5 py-0 h-4 gap-1 font-medium",
                                                  subStatus.badgeClass,
                                                )}
                                              >
                                                <subStatus.icon className="h-2.5 w-2.5" />
                                                {subStatus.label}
                                              </Badge>
                                            </div>

                                            <div className="flex items-center gap-2.5 text-[11px] text-muted-foreground flex-wrap">
                                              {sub.responsible && (
                                                <div className="inline-flex items-center gap-1 flex-wrap">
                                                  <User className="h-3 w-3 text-muted-foreground shrink-0" />
                                                  {parseMultiSelect(sub.responsible).map((r) => (
                                                    <span
                                                      key={r}
                                                      className="inline-flex items-center px-1.5 py-0 rounded bg-muted/60 text-foreground/80 text-[10px] font-medium border border-border/40"
                                                    >
                                                      {r}
                                                    </span>
                                                  ))}
                                                </div>
                                              )}
                                              {sub.origin && (
                                                <div className="inline-flex items-center gap-1 flex-wrap">
                                                  <Tag className="h-3 w-3 text-muted-foreground shrink-0" />
                                                  {parseMultiSelect(sub.origin).map((o) => (
                                                    <span
                                                      key={o}
                                                      className="inline-flex items-center px-1.5 py-0 rounded bg-primary/10 text-primary text-[10px] font-medium border border-primary/20"
                                                    >
                                                      {o}
                                                    </span>
                                                  ))}
                                                </div>
                                              )}
                                              {sub.sector && (
                                                <span className="inline-flex items-center gap-1 text-foreground/70">
                                                  <FolderTree className="h-3 w-3 text-muted-foreground" />
                                                  {sub.sector}
                                                </span>
                                              )}
                                              {sub.due_date && (
                                                <span className="inline-flex items-center gap-1">
                                                  <Calendar className="h-3 w-3 text-muted-foreground" />
                                                  {new Date(sub.due_date).toLocaleDateString(
                                                    "pt-BR",
                                                  )}
                                                </span>
                                              )}
                                              {sub.gut_score ? (
                                                <span
                                                  className={cn(
                                                    "inline-flex items-center gap-1 px-1.5 py-0 rounded text-[9px] font-bold border",
                                                    tierOf(sub.gut_score).chip,
                                                  )}
                                                >
                                                  {sub.gut_score >= 75 && (
                                                    <Flame className="h-2.5 w-2.5" />
                                                  )}
                                                  GUT {sub.gut_score}
                                                </span>
                                              ) : null}
                                              {sub.observations && (
                                                <span className="italic text-muted-foreground truncate max-w-xs">
                                                  "{sub.observations}"
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        </div>

                                        {/* Barra de Progresso do Desdobramento + Ações */}
                                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center pl-6 sm:pl-0">
                                          <div className="flex items-center gap-1.5">
                                            <div className="w-14 h-1.5 rounded-full bg-muted overflow-hidden">
                                              <div
                                                className={cn(
                                                  "h-full rounded-full transition-all duration-300",
                                                  subStatus.dotClass,
                                                )}
                                                style={{ width: `${sub.progress_pct}%` }}
                                              />
                                            </div>
                                            <span className="text-[10px] font-bold tabular-nums text-muted-foreground w-7 text-right">
                                              {sub.progress_pct}%
                                            </span>
                                          </div>

                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 sm:h-6 sm:w-6 touch-manipulation active:scale-95 text-muted-foreground hover:text-foreground shrink-0"
                                            onClick={() => handleOpenEdit(sub)}
                                            hidden={!canEdit}
                                            title="Editar desdobramento"
                                          >
                                            <Pencil className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                          </Button>

                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 sm:h-6 sm:w-6 touch-manipulation active:scale-95 text-muted-foreground hover:text-destructive shrink-0"
                                            onClick={() => handleOpenDelete(sub)}
                                            hidden={!canDelete}
                                            title="Excluir desdobramento"
                                          >
                                            <Trash2 className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                          </Button>

                                          {(sub.description ||
                                            sub.problem ||
                                            sub.cause ||
                                            sub.expected_result ||
                                            sub.observations) && (
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className={cn(
                                                "h-8 w-8 sm:h-6 sm:w-6 touch-manipulation active:scale-95 text-muted-foreground hover:text-primary shrink-0",
                                                expandedActionDetails[sub.id] && "text-primary",
                                              )}
                                              onClick={() => toggleActionDetail(sub.id)}
                                              title={
                                                expandedActionDetails[sub.id]
                                                  ? "Ocultar detalhes"
                                                  : "Ver detalhes"
                                              }
                                            >
                                              {expandedActionDetails[sub.id] ? (
                                                <EyeOff className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                              ) : (
                                                <Eye className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                              )}
                                            </Button>
                                          )}
                                        </div>

                                        {/* Painel de detalhes expandível */}
                                        {expandedActionDetails[sub.id] && (
                                          <div className="mt-2 p-3 rounded-lg border border-border/40 bg-muted/20 space-y-2 text-xs">
                                            {sub.problem && (
                                              <div>
                                                <span className="font-semibold text-foreground">
                                                  Problema:{" "}
                                                </span>
                                                <span className="text-muted-foreground">
                                                  {sub.problem}
                                                </span>
                                              </div>
                                            )}
                                            {sub.cause && (
                                              <div>
                                                <span className="font-semibold text-foreground">
                                                  Causa:{" "}
                                                </span>
                                                <span className="text-muted-foreground">
                                                  {sub.cause}
                                                </span>
                                              </div>
                                            )}
                                            {(sub.description || sub.observations) && (
                                              <div>
                                                <span className="font-semibold text-foreground">
                                                  Descrição:{" "}
                                                </span>
                                                <span className="text-muted-foreground">
                                                  {sub.description || sub.observations}
                                                </span>
                                              </div>
                                            )}
                                            {sub.expected_result && (
                                              <div>
                                                <span className="font-semibold text-foreground">
                                                  Resultado Esperado:{" "}
                                                </span>
                                                <span className="text-muted-foreground">
                                                  {sub.expected_result}
                                                </span>
                                              </div>
                                            )}
                                            {sub.origin && (
                                              <div>
                                                <span className="font-semibold text-foreground">
                                                  Origem:{" "}
                                                </span>
                                                <span className="text-muted-foreground">
                                                  {sub.origin}
                                                </span>
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modal de Diretriz (simplificado) */}
      <Dialog
        open={
          itemModalOpen &&
          (itemModalMode === "diretriz" ||
            (itemModalMode === "edit" && itemForm.item_type === "diretriz"))
        }
        onOpenChange={setItemModalOpen}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              {itemModalMode === "diretriz" ? (
                <Plus className="h-4 w-4 text-primary" />
              ) : (
                <Pencil className="h-4 w-4 text-primary" />
              )}
              {itemModalMode === "diretriz" ? "Nova Diretriz Estratégica" : "Editar Diretriz"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3.5 py-1">
            {/* Escolha da Diretriz Oficial */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold flex items-center justify-between">
                <span>Diretriz Estratégica Oficial *</span>
                <span className="text-[10px] text-muted-foreground font-normal">
                  Selecione de 1 a 16
                </span>
              </Label>
              <Select
                value={String(itemForm.order_index || 1)}
                onValueChange={(val) => {
                  const num = parseInt(val, 10);
                  const off = OFFICIAL_DIRETRIZES.find((d) => d.number === num);
                  setItemForm({
                    ...itemForm,
                    order_index: num,
                    title: off ? off.title : itemForm.title,
                  });
                }}
              >
                <SelectTrigger className="text-xs h-10 text-left">
                  <SelectValue placeholder="Selecione a diretriz...">
                    {(() => {
                      const curNum = itemForm.order_index || 1;
                      const off = OFFICIAL_DIRETRIZES.find((d) => d.number === curNum);
                      return (
                        <div className="flex items-center gap-1.5 truncate">
                          <span className="font-bold text-primary shrink-0">#{curNum}</span>
                          <span className="truncate">{off ? off.title : itemForm.title || `Diretriz ${curNum}`}</span>
                        </div>
                      );
                    })()}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="max-h-72 w-[340px] sm:w-[460px]">
                  {OFFICIAL_DIRETRIZES.map((d) => (
                    <SelectItem key={d.number} value={String(d.number)} className="text-xs py-2">
                      <div className="flex items-start gap-1.5">
                        <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 font-black shrink-0 bg-primary/10 text-primary border-primary/20">
                          #{d.number}
                        </Badge>
                        <span className="line-clamp-2 text-[11px] leading-tight text-foreground/90">
                          {d.title}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {/* Número da Diretriz */}
              <div className="col-span-1 space-y-1">
                <Label className="text-xs font-semibold">Nº Diretriz *</Label>
                <Input
                  type="number"
                  min={1}
                  value={itemForm.order_index || 1}
                  onChange={(e) => {
                    const num = Math.max(1, parseInt(e.target.value) || 1);
                    const off = OFFICIAL_DIRETRIZES.find((d) => d.number === num);
                    setItemForm({
                      ...itemForm,
                      order_index: num,
                      ...(off && !itemForm.title.trim() ? { title: off.title } : {}),
                    });
                  }}
                  className="text-xs h-9 font-bold text-primary"
                />
              </div>

              {/* Pilar Estratégico */}
              <div className="col-span-2 space-y-1">
                <Label className="text-xs font-semibold">Pilar Estratégico *</Label>
                <Select
                  value={itemForm.demand_type}
                  onValueChange={(val) => {
                    const standardKeys = ["pessoas", "processo", "negocio"];
                    const isCustom = val && !standardKeys.includes(val.toLowerCase());
                    setItemForm({
                      ...itemForm,
                      demand_type: val,
                      custom_pillar: isCustom ? val.toUpperCase() : "",
                    });
                  }}
                >
                  <SelectTrigger className="text-xs h-9">
                    <SelectValue placeholder="Selecione o pilar" />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredPillars.map((p) => (
                      <SelectItem key={p.key} value={p.key} className="text-xs">
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Título da Diretriz */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Título da Diretriz *</Label>
              <Textarea
                rows={3}
                placeholder="Título oficial da diretriz..."
                value={itemForm.title}
                onChange={(e) => setItemForm({ ...itemForm, title: e.target.value })}
                className="text-xs resize-none"
              />
            </div>

            {/* Descrição Breve */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Observações / Contexto no Pilar</Label>
              <Textarea
                rows={2}
                placeholder="Observações específicas desta diretriz neste pilar..."
                value={itemForm.observations}
                onChange={(e) => setItemForm({ ...itemForm, observations: e.target.value })}
                className="text-xs resize-none"
              />
            </div>

            <p className="text-[10px] text-muted-foreground italic">
              Uma mesma diretriz oficial (1 a 16) pode existir em múltiplos pilares (Pessoas, Processos e Negócios) com desdobramentos de ações específicos para cada pilar.
            </p>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setItemModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSaveItem}
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? "Salvando..." : "Salvar Diretriz"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de Desdobramento (completo = igual Plano de Ação) */}
      <Dialog
        open={
          itemModalOpen &&
          (itemModalMode === "desdobramento" ||
            (itemModalMode === "edit" && itemForm.item_type !== "diretriz"))
        }
        onOpenChange={setItemModalOpen}
      >
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              {itemModalMode === "desdobramento" ? (
                <CornerDownRight className="h-4 w-4 text-primary" />
              ) : (
                <Pencil className="h-4 w-4 text-primary" />
              )}
              {itemModalMode === "desdobramento"
                ? `Novo Desdobramento${parentItemForSub ? ` · ${parentItemForSub.title}` : ""}`
                : "Editar Desdobramento"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3.5 py-1">
            {/* Título da Ação */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Ação / Desdobramento *</Label>
              <Input
                placeholder="Ex: Implementar reunião semanal de alinhamento com ata"
                value={itemForm.title}
                onChange={(e) => setItemForm({ ...itemForm, title: e.target.value })}
                className="text-sm"
              />
            </div>

            {/* Origem & Setor */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs font-semibold flex items-center justify-between">
                  <span>Origem</span>
                  <span className="text-[10px] text-muted-foreground font-normal">Múltipla seleção</span>
                </Label>
                <CreatableMultiSelect
                  values={parseMultiSelect(itemForm.origin)}
                  onChange={(newVals) =>
                    setItemForm({ ...itemForm, origin: formatMultiSelect(newVals) })
                  }
                  options={availableOrigins}
                  onEditOption={handleEditOrigin}
                  onDeleteOption={handleDeleteOrigin}
                  placeholder="Escolha ou digite uma origem..."
                  searchPlaceholder="Buscar ou adicionar origem..."
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Setor</Label>
                <Input
                  placeholder="Ex: Comercial, Operações, RH..."
                  value={itemForm.sector}
                  onChange={(e) => setItemForm({ ...itemForm, sector: e.target.value })}
                  className="text-xs h-9"
                />
              </div>
            </div>

            {/* Pilar / Tipo de Demanda */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Pilar Estratégico</Label>
              <Select
                value={itemForm.demand_type}
                onValueChange={(val) => {
                  const standardKeys = ["pessoas", "processo", "negocio"];
                  const isCustom = val && !standardKeys.includes(val.toLowerCase());
                  setItemForm({
                    ...itemForm,
                    demand_type: val,
                    custom_pillar: isCustom ? val.toUpperCase() : "",
                  });
                }}
              >
                <SelectTrigger className="text-xs h-9">
                  <SelectValue placeholder="Selecione o pilar" />
                </SelectTrigger>
                <SelectContent>
                  {filteredPillars.map((p) => (
                    <SelectItem key={p.key} value={p.key} className="text-xs">
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Problema & Causa */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Problema Detectado</Label>
                <Textarea
                  rows={2}
                  placeholder="Qual gargalo ou desafio motivou esta ação?"
                  value={itemForm.problem}
                  onChange={(e) => setItemForm({ ...itemForm, problem: e.target.value })}
                  className="text-xs resize-none"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Causa Raiz</Label>
                <Textarea
                  rows={2}
                  placeholder="Por que o problema ocorre?"
                  value={itemForm.cause}
                  onChange={(e) => setItemForm({ ...itemForm, cause: e.target.value })}
                  className="text-xs resize-none"
                />
              </div>
            </div>

            {/* Descrição */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Descrição / Ação</Label>
              <Textarea
                rows={2}
                placeholder="O que será feito de forma detalhada?"
                value={itemForm.observations}
                onChange={(e) => setItemForm({ ...itemForm, observations: e.target.value })}
                className="text-xs resize-none"
              />
            </div>

            {/* Resultado Esperado */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Resultado Esperado</Label>
              <Textarea
                rows={2}
                placeholder="Qual o impacto quantitativo ou qualitativo esperado?"
                value={itemForm.expected_result}
                onChange={(e) => setItemForm({ ...itemForm, expected_result: e.target.value })}
                className="text-xs resize-none"
              />
            </div>

            {/* Responsável & Prazo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs font-semibold flex items-center justify-between">
                  <span>Responsável pela Execução</span>
                  <span className="text-[10px] text-muted-foreground font-normal">Múltipla seleção</span>
                </Label>
                <CreatableMultiSelect
                  values={parseMultiSelect(itemForm.responsible)}
                  onChange={(newVals) =>
                    setItemForm({ ...itemForm, responsible: formatMultiSelect(newVals) })
                  }
                  options={availableResponsibles}
                  onEditOption={handleEditResponsible}
                  onDeleteOption={handleDeleteResponsible}
                  placeholder="Escolha ou digite um responsável pela execução..."
                  searchPlaceholder="Buscar ou adicionar responsável..."
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Prazo de Conclusão</Label>
                <Input
                  type="date"
                  value={itemForm.due_date}
                  onChange={(e) => setItemForm({ ...itemForm, due_date: e.target.value })}
                  className="text-xs h-9"
                />
              </div>
            </div>

            {/* Matriz GUT */}
            <div className="rounded-xl border p-3 bg-muted/20 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Matriz GUT (Priorização 1–5)
                  </span>
                  <p className="text-[10px] text-muted-foreground">
                    Gravidade × Urgência × Tendência (Score 1 a 125)
                  </p>
                </div>
                {(() => {
                  const score =
                    (itemForm.gravity || 3) * (itemForm.urgency || 3) * (itemForm.trend || 3);
                  const tier = tierOf(score);
                  return (
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-xs font-black tabular-nums inline-flex items-center gap-1",
                        tier.chip,
                      )}
                    >
                      {score >= 75 && <Flame className="h-3 w-3" />}
                      {score} · {tier.label}
                    </span>
                  );
                })()}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <GutStepper
                  label="Gravidade"
                  value={itemForm.gravity}
                  onChange={(v) => setItemForm({ ...itemForm, gravity: v })}
                />
                <GutStepper
                  label="Urgência"
                  value={itemForm.urgency}
                  onChange={(v) => setItemForm({ ...itemForm, urgency: v })}
                />
                <GutStepper
                  label="Tendência"
                  value={itemForm.trend}
                  onChange={(v) => setItemForm({ ...itemForm, trend: v })}
                />
              </div>
            </div>

            {/* Status & Progresso */}
            <div className="space-y-3 rounded-lg border p-3 bg-muted/20">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <Label className="text-xs font-semibold">Status de Execução</Label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["aberto", "em_andamento", "concluido", "nao_sera_feito"] as const).map(
                    (st) => {
                      const stMeta = statusInfo(st);
                      const isActive = itemForm.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => {
                            let nextPct = itemForm.progress_pct;
                            if (st === "concluido") nextPct = 100;
                            else if (st === "aberto" || st === "nao_sera_feito") nextPct = 0;
                            else if (st === "em_andamento" && (nextPct === 0 || nextPct === 100))
                              nextPct = 50;
                            setItemForm({ ...itemForm, status: st, progress_pct: nextPct });
                          }}
                          className={cn(
                            "px-2 py-1 rounded text-xs font-semibold border transition-all",
                            isActive
                              ? stMeta.badgeClass + " shadow-xs font-bold"
                              : "bg-background text-muted-foreground hover:bg-muted",
                          )}
                        >
                          {stMeta.label}
                        </button>
                      );
                    },
                  )}
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground font-medium">Percentual de Avanço</span>
                  <span className="font-bold tabular-nums text-foreground">
                    {itemForm.progress_pct}%
                  </span>
                </div>
                <Slider
                  min={0}
                  max={100}
                  step={5}
                  value={[itemForm.progress_pct]}
                  onValueChange={([val]) => {
                    let st = itemForm.status;
                    if (val === 100) st = "concluido";
                    else if (val === 0)
                      st = itemForm.status === "nao_sera_feito" ? "nao_sera_feito" : "aberto";
                    else st = "em_andamento";
                    setItemForm({ ...itemForm, progress_pct: val, status: st });
                  }}
                  disabled={itemForm.status === "nao_sera_feito"}
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setItemModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSaveItem}
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? "Salvando..." : "Salvar Desdobramento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de Novo Pilar Customizado */}
      <Dialog open={pilarModalOpen} onOpenChange={setPilarModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Plus className="h-4 w-4 text-primary" /> Novo Pilar Estratégico
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-xs text-muted-foreground">
              Adicione um novo pilar personalizado para agrupar diretrizes (ex: TECNOLOGIA,
              SUSTENTABILIDADE, INOVAÇÃO).
            </p>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Nome do Pilar *</Label>
              <Input
                placeholder="Ex: TECNOLOGIA E DADOS"
                value={newPilarName}
                onChange={(e) => setNewPilarName(e.target.value)}
                className="text-sm uppercase"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPilarModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleCreatePilar}
              disabled={saveMutation.isPending || !newPilarName.trim()}
            >
              Criar Pilar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo de Confirmação de Exclusão */}
      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-destructive flex items-center gap-2">
              <Trash2 className="h-4 w-4" /> Confirmar Exclusão
            </DialogTitle>
          </DialogHeader>
          <div className="py-2 text-xs text-muted-foreground space-y-2">
            <p>
              Deseja realmente excluir{" "}
              <strong className="text-foreground">"{itemToDelete?.title}"</strong>?
            </p>
            {itemToDelete?.item_type === "diretriz" && (
              <p className="text-destructive font-medium">
                Atenção: todos os desdobramentos vinculados a esta diretriz também serão excluídos.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeleteConfirmOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => itemToDelete && deleteMutation.mutate(itemToDelete.id)}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? "Excluindo..." : "Excluir definitivamente"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
