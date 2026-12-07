import { supabase } from "@/integrations/supabase/client";
import type { Pesquisa } from "./nps-types";

function parseHexToRgb(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!hex || typeof hex !== "string") return fallback;
  let clean = hex.trim().replace(/^#/, "");
  if (clean.includes("NaN")) return fallback;
  if (clean.length === 3) {
    clean = clean
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function isDarkRgb([r, g, b]: [number, number, number]): boolean {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  weightB: number,
): [number, number, number] {
  return [
    Math.round(a[0] * (1 - weightB) + b[0] * weightB),
    Math.round(a[1] * (1 - weightB) + b[1] * weightB),
    Math.round(a[2] * (1 - weightB) + b[2] * weightB),
  ];
}

async function loadImageAsPng(
  src: string,
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width || 400;
        const h = img.naturalHeight || img.height || 200;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve({
          dataUrl: canvas.toDataURL("image/png"),
          width: w,
          height: h,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function resolveClientLogoUrl(pesquisa: Pesquisa): Promise<string> {
  const cv = pesquisa.config_visual as any;
  let logo = cv?.logo_url || "";
  if (!logo && typeof window !== "undefined" && pesquisa.id) {
    logo = localStorage.getItem(`maia_nps_logo_${pesquisa.id}`) || "";
  }
  const companyId = pesquisa.empresa_id || pesquisa.company_id;
  if (!logo && companyId) {
    try {
      const { data } = await supabase
        .from("companies")
        .select("public_company_logo_url")
        .eq("id", companyId)
        .maybeSingle();
      if (data?.public_company_logo_url) {
        logo = data.public_company_logo_url;
      }
    } catch {
      // ignore fallback fetch errors
    }
  }
  return logo;
}

export async function exportSurveyPromoCardPdf(opts: {
  pesquisa: Pesquisa;
  surveyUrl: string;
}): Promise<void> {
  const { pesquisa, surveyUrl } = opts;
  const [{ jsPDF }, QRCode] = await Promise.all([
    import("jspdf"),
    import("qrcode"),
  ]);

  const cv = (pesquisa.config_visual || {}) as any;
  const rawBg = cv.bg_color || cv.cor_fundo || "#FFF8F5";
  const bgRgb = parseHexToRgb(rawBg, [255, 248, 245]);
  const bgDark = isDarkRgb(bgRgb);

  const rawCard = cv.card_bg_color || cv.cor_card || (bgDark ? "#261412" : "#FFFFFF");
  const cardRgb = parseHexToRgb(rawCard, bgDark ? [38, 20, 18] : [255, 255, 255]);
  const cardDark = isDarkRgb(cardRgb);

  const rawText = cv.text_color || cv.cor_texto || (cardDark ? "#F9FAFB" : "#2B1B17");
  const textRgb = parseHexToRgb(rawText, cardDark ? [249, 250, 251] : [43, 27, 23]);
  const mutedRgb = mixRgb(textRgb, cardRgb, 0.48);
  const borderRgb = mixRgb(bgRgb, [0, 0, 0], 0.16);
  const dividerRgb = mixRgb(textRgb, cardRgb, 0.85);

  const [clientLogoSrc, qrDataUrl, maiaLogo] = await Promise.all([
    resolveClientLogoUrl(pesquisa),
    QRCode.toDataURL(surveyUrl, {
      width: 1024,
      margin: 2,
      errorCorrectionLevel: "H",
      color: {
        dark: "#000000",
        light: "#FFFFFF",
      },
    }),
    loadImageAsPng("/logo-consultoria-maia.png"),
  ]);

  const clientLogo = clientLogoSrc ? await loadImageAsPng(clientLogoSrc) : null;

  // A4 Portrait (210 x 297 mm)
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const PAGE_W = 210;
  const PAGE_H = 297;
  const CENTER_X = PAGE_W / 2;

  // 1. Fundo completo com a cor de identidade da pesquisa
  pdf.setFillColor(...bgRgb);
  pdf.rect(0, 0, PAGE_W, PAGE_H, "F");

  // 2. Card central arredondado com sombra sutil
  const cardW = 152;
  const cardH = 220;
  const cardX = (PAGE_W - cardW) / 2;
  const cardY = (PAGE_H - cardH) / 2;

  pdf.setFillColor(...borderRgb);
  pdf.roundedRect(cardX + 1.2, cardY + 1.6, cardW, cardH, 7, 7, "F");

  pdf.setFillColor(...cardRgb);
  pdf.roundedRect(cardX, cardY, cardW, cardH, 7, 7, "F");

  // Calcula layout vertical interno proporcional para centralizar harmonicamente
  let cursorY = cardY + 18;

  // 3. Logo da empresa cliente (topo)
  if (clientLogo) {
    const maxLogoW = 74;
    const maxLogoH = 34;
    const ratio = Math.min(maxLogoW / clientLogo.width, maxLogoH / clientLogo.height);
    const drawW = clientLogo.width * ratio;
    const drawH = clientLogo.height * ratio;
    pdf.addImage(clientLogo.dataUrl, "PNG", CENTER_X - drawW / 2, cursorY, drawW, drawH);
    cursorY += drawH + 12;
  } else {
    cursorY += 10;
  }

  // 4. Título da Pesquisa
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(19);
  pdf.setTextColor(...textRgb);
  const titleLines = pdf.splitTextToSize(pesquisa.titulo || "Pesquisa de Satisfação", cardW - 24) as string[];
  const displayTitleLines = titleLines.slice(0, 3);
  const titleLH = 8;
  displayTitleLines.forEach((line) => {
    pdf.text(line, CENTER_X, cursorY, { align: "center" });
    cursorY += titleLH;
  });
  cursorY += 4;

  // 5. QR Code central em destaque (com fundo branco garantido)
  const qrSize = 78;
  const qrX = CENTER_X - qrSize / 2;
  pdf.setFillColor(255, 255, 255);
  pdf.roundedRect(qrX - 3, cursorY - 3, qrSize + 6, qrSize + 6, 3, 3, "F");
  pdf.addImage(qrDataUrl, "PNG", qrX, cursorY, qrSize, qrSize);
  cursorY += qrSize + 11;

  // 6. Texto de confidencialidade com ícone de cadeado vetorial
  const lockText = "Acesso anônimo • Respostas 100% confidenciais";
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...mutedRgb);
  const textW = pdf.getTextWidth(lockText);
  const lockTotalW = textW + 5;
  const lockStartX = CENTER_X - lockTotalW / 2;

  // Cadeado simples vetorial
  pdf.setDrawColor(...mutedRgb);
  pdf.setLineWidth(0.35);
  pdf.roundedRect(lockStartX, cursorY - 2.3, 2.8, 2.4, 0.4, 0.4, "S");
  pdf.line(lockStartX + 0.6, cursorY - 2.3, lockStartX + 0.6, cursorY - 3.2);
  pdf.line(lockStartX + 0.6, cursorY - 3.2, lockStartX + 2.2, cursorY - 3.2);
  pdf.line(lockStartX + 2.2, cursorY - 3.2, lockStartX + 2.2, cursorY - 2.3);

  pdf.text(lockText, lockStartX + 4.4, cursorY);

  // 7. Rodapé dentro do card: Divisor + Realização & Metodologia + Logo Maia
  const footerBaseY = cardY + cardH - 36;
  pdf.setDrawColor(...dividerRgb);
  pdf.setLineWidth(0.3);
  pdf.line(cardX + 18, footerBaseY, cardX + cardW - 18, footerBaseY);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setTextColor(...mutedRgb);
  pdf.text("REALIZAÇÃO & METODOLOGIA", CENTER_X, footerBaseY + 7, { align: "center" });

  if (maiaLogo) {
    const maxMaiaW = 48;
    const maxMaiaH = 16;
    const ratio = Math.min(maxMaiaW / maiaLogo.width, maxMaiaH / maiaLogo.height);
    const drawW = maiaLogo.width * ratio;
    const drawH = maiaLogo.height * ratio;
    pdf.addImage(
      maiaLogo.dataUrl,
      "PNG",
      CENTER_X - drawW / 2,
      footerBaseY + 10.5,
      drawW,
      drawH,
    );
  }

  const slug = (pesquisa.titulo || "pesquisa")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

  pdf.save(`Card-Divulgacao-${slug || "NPS"}.pdf`);
}
