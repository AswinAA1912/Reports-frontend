import jsPDF from "jspdf";
import autoTable, { UserOptions } from "jspdf-autotable";

const TAMIL_CHAR_REGEX = /[\u0B80-\u0BFF]/;

let regularArrayBufferPromise: Promise<ArrayBuffer | null> | null = null;
let boldArrayBufferPromise: Promise<ArrayBuffer | null> | null = null;
let cachedRegularBase64: string | null = null;
let cachedBoldBase64: string | null = null;
let canvasFontsLoadedPromise: Promise<void> | null = null;

interface CachedTamilRender {
  dataUrl: string;
  widthPx: number;
  heightPx: number;
  textHeightPx: number;
}

const MAX_CACHE_SIZE = 2000;
const tamilRenderCache = new Map<string, CachedTamilRender>();

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  const chunkSize = 8192;
  for (let i = 0; i < len; i += chunkSize) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
  }
  return btoa(binary);
}

async function fetchFontBuffer(url: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch (err) {
    console.warn(`Failed to fetch font ${url}:`, err);
    return null;
  }
}

function getRegularFontBuffer(): Promise<ArrayBuffer | null> {
  if (!regularArrayBufferPromise) {
    regularArrayBufferPromise = fetchFontBuffer("/NotoSansTamil-Regular.ttf");
  }
  return regularArrayBufferPromise;
}

function getBoldFontBuffer(): Promise<ArrayBuffer | null> {
  if (!boldArrayBufferPromise) {
    boldArrayBufferPromise = fetchFontBuffer("/NotoSansTamil-Bold.ttf");
  }
  return boldArrayBufferPromise;
}

/**
 * Registers Noto Sans Tamil Regular & Bold into browser document.fonts
 * so offscreen Canvas 2D uses native HarfBuzz OpenType Tamil shaping.
 */
export function ensureCanvasNotoSansTamil(): Promise<void> {
  if (canvasFontsLoadedPromise) return canvasFontsLoadedPromise;

  canvasFontsLoadedPromise = (async () => {
    if (typeof document === "undefined" || typeof FontFace === "undefined") return;
    try {
      const [regBuf, boldBuf] = await Promise.all([getRegularFontBuffer(), getBoldFontBuffer()]);
      const loadPromises: Promise<FontFace>[] = [];

      if (regBuf) {
        const regFace = new FontFace("Noto Sans Tamil", regBuf.slice(0), {
          weight: "400",
          style: "normal",
        });
        document.fonts.add(regFace);
        loadPromises.push(regFace.load());
      }

      if (boldBuf) {
        const boldFace = new FontFace("Noto Sans Tamil", boldBuf.slice(0), {
          weight: "700",
          style: "normal",
        });
        document.fonts.add(boldFace);
        loadPromises.push(boldFace.load());
      }

      if (loadPromises.length > 0) {
        await Promise.all(loadPromises);
      }
      await document.fonts.ready;
    } catch (err) {
      console.warn("Could not register Noto Sans Tamil FontFace for Canvas:", err);
    }
  })();

  return canvasFontsLoadedPromise;
}

/**
 * Loads Noto Sans Tamil Regular & Bold into jsPDF's VFS and ensures browser Canvas
 * FontFace is ready for crisp OpenType Tamil ligature shaping.
 * Returns the active font name ("NotoSansTamil" or fallback "helvetica").
 */
export async function preparePdfForTamil(doc: jsPDF): Promise<string> {
  const [regBuf, boldBuf] = await Promise.all([
    getRegularFontBuffer(),
    getBoldFontBuffer(),
    ensureCanvasNotoSansTamil(),
  ]);

  if (regBuf && !cachedRegularBase64) {
    cachedRegularBase64 = arrayBufferToBase64(regBuf);
  }
  if (boldBuf && !cachedBoldBase64) {
    cachedBoldBase64 = arrayBufferToBase64(boldBuf);
  }

  if (cachedRegularBase64) {
    doc.addFileToVFS("NotoSansTamil-Regular.ttf", cachedRegularBase64);
    doc.addFont("NotoSansTamil-Regular.ttf", "NotoSansTamil", "normal");
  }
  if (cachedBoldBase64) {
    doc.addFileToVFS("NotoSansTamil-Bold.ttf", cachedBoldBase64);
    doc.addFont("NotoSansTamil-Bold.ttf", "NotoSansTamil", "bold");
  } else if (cachedRegularBase64) {
    doc.addFont("NotoSansTamil-Regular.ttf", "NotoSansTamil", "bold");
  }

  const activeFont = cachedRegularBase64 ? "NotoSansTamil" : "helvetica";
  doc.setFont(activeFont, "normal");
  return activeFont;
}

export function containsTamil(text: string | string[] | null | undefined): boolean {
  if (!text) return false;
  if (Array.isArray(text)) {
    return text.some((item) => TAMIL_CHAR_REGEX.test(String(item ?? "")));
  }
  return TAMIL_CHAR_REGEX.test(String(text));
}

function parsePdfColorToCss(color: any): string {
  if (Array.isArray(color)) {
    if (color.length >= 3) {
      return `rgb(${Math.round(color[0])}, ${Math.round(color[1])}, ${Math.round(color[2])})`;
    }
    if (color.length === 1) {
      const g = Math.round(color[0]);
      return `rgb(${g}, ${g}, ${g})`;
    }
  }
  if (typeof color === "number" && !isNaN(color)) {
    const g = Math.round(color);
    return `rgb(${g}, ${g}, ${g})`;
  }
  if (typeof color === "string" && color.trim()) {
    return color;
  }
  return "#000000";
}

function hashString(str: string): string {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

let sharedMeasureCanvas: HTMLCanvasElement | null = null;

function renderTamilLinesToPng(
  lines: string[],
  availWidthPt: number,
  fontSizePt: number,
  lineHeightFactor: number,
  fontStyle: string,
  colorCss: string,
  halign: "left" | "center" | "right"
): { render: CachedTamilRender; alias: string } | null {
  if (typeof document === "undefined") return null;

  const PX_PER_PT = 4; // 288 DPI equivalent for sharp vector-grade rendering
  const fontSizePx = fontSizePt * PX_PER_PT;
  const lineHeightPx = fontSizePt * lineHeightFactor * PX_PER_PT;
  const availWidthPx = Math.max(8, availWidthPt * PX_PER_PT);
  const isBold = fontStyle.includes("bold");
  const isItalic = fontStyle.includes("italic");
  const cssFont = `${isItalic ? "italic " : ""}${isBold ? "700" : "400"} ${fontSizePx}px "Noto Sans Tamil", "Nirmala UI", sans-serif`;

  const cacheKey = `${lines.join("\n")}|${fontSizePt}|${lineHeightFactor}|${fontStyle}|${colorCss}|${halign}|${Math.round(availWidthPt * 10)}`;
  const alias = `tn_${hashString(cacheKey)}`;
  const cached = tamilRenderCache.get(cacheKey);
  if (cached) {
    return { render: cached, alias };
  }

  if (!sharedMeasureCanvas) {
    sharedMeasureCanvas = document.createElement("canvas");
  }
  const measureCtx = sharedMeasureCanvas.getContext("2d");
  if (!measureCtx) return null;

  measureCtx.font = cssFont;
  let maxLineWidthPx = 0;
  for (const line of lines) {
    const w = measureCtx.measureText(line).width;
    if (w > maxLineWidthPx) maxLineWidthPx = w;
  }

  const textHeightPx = lines.length * lineHeightPx;
  const extraBottomPx = Math.ceil(0.18 * fontSizePx);
  const canvasHeightPx = Math.max(4, Math.ceil(textHeightPx + extraBottomPx));
  const canvasWidthPx =
    halign === "left"
      ? Math.max(4, Math.min(Math.ceil(availWidthPx), Math.ceil(maxLineWidthPx + 4)))
      : Math.max(4, Math.ceil(availWidthPx));

  const canvas = document.createElement("canvas");
  canvas.width = canvasWidthPx;
  canvas.height = canvasHeightPx;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvasWidthPx, canvasHeightPx);
  ctx.font = cssFont;
  ctx.fillStyle = colorCss;
  ctx.textBaseline = "middle";

  let drawX = 0;
  if (halign === "center") {
    ctx.textAlign = "center";
    drawX = canvasWidthPx / 2;
  } else if (halign === "right") {
    ctx.textAlign = "right";
    drawX = canvasWidthPx - 1;
  } else {
    ctx.textAlign = "left";
    drawX = 0;
  }

  const maxDrawWidthPx = availWidthPx;
  lines.forEach((line, idx) => {
    const yCenter = (idx + 0.5) * lineHeightPx;
    const measured = ctx.measureText(line).width;
    if (measured > maxDrawWidthPx) {
      ctx.fillText(line, drawX, yCenter, maxDrawWidthPx);
    } else {
      ctx.fillText(line, drawX, yCenter);
    }
  });

  const dataUrl = canvas.toDataURL("image/png");
  const result: CachedTamilRender = {
    dataUrl,
    widthPx: canvasWidthPx,
    heightPx: canvasHeightPx,
    textHeightPx,
  };

  if (tamilRenderCache.size >= MAX_CACHE_SIZE) {
    const firstKey = tamilRenderCache.keys().next().value;
    if (firstKey !== undefined) tamilRenderCache.delete(firstKey);
  }
  tamilRenderCache.set(cacheKey, result);

  return { render: result, alias };
}

/**
 * Drop-in replacement for jspdf-autotable's `autoTable(doc, options)`.
 * Automatically intercepts cells containing Tamil Unicode characters and renders them
 * using the browser's HarfBuzz engine with Noto Sans Tamil for crisp ligatures.
 */
export function autoTableWithTamil(doc: jsPDF, options: UserOptions): void {
  const origWillDrawCell = options.willDrawCell;
  const origDidDrawCell = options.didDrawCell;

  const enhancedOptions: UserOptions = {
    ...options,
    willDrawCell: (data) => {
      if (origWillDrawCell) {
        const res = origWillDrawCell(data);
        if (res === false) return false;
      }

      const rawText = data.cell.text;
      const lines = Array.isArray(rawText)
        ? rawText.map((t) => String(t ?? ""))
        : [String(rawText ?? "")];

      if (lines.some((ln) => TAMIL_CHAR_REGEX.test(ln))) {
        (data.cell as any).__tamilLines = lines;
        // Clear jsPDF text so only crisp shaped Canvas image renders, while cell borders/fill still draw
        data.cell.text = [];
      }
    },
    didDrawCell: (data) => {
      const tamilLines: string[] | undefined = (data.cell as any).__tamilLines;
      if (tamilLines && tamilLines.length > 0) {
        const cell = data.cell;
        const scaleFactor = doc.internal.scaleFactor || 1;
        const PX_PER_PT = 4;

        const padLeft = cell.padding("left");
        const padRight = cell.padding("right");
        const padTop = cell.padding("top");
        const padBottom = cell.padding("bottom");

        const availWidthUnits = Math.max(0.5, cell.width - padLeft - padRight);
        const availHeightUnits = Math.max(0.5, cell.height - padTop - padBottom);
        const availWidthPt = availWidthUnits * scaleFactor;

        const fontSizePt = cell.styles.fontSize || 10;
        const lineHeightFactor = doc.getLineHeightFactor ? doc.getLineHeightFactor() : 1.15;
        const fontStyle = String(cell.styles.fontStyle || "normal");
        const colorCss = parsePdfColorToCss(cell.styles.textColor);
        const halign = (cell.styles.halign as "left" | "center" | "right") || "left";
        const valign = (cell.styles.valign as "top" | "middle" | "bottom") || "top";

        const rendered = renderTamilLinesToPng(
          tamilLines,
          availWidthPt,
          fontSizePt,
          lineHeightFactor,
          fontStyle,
          colorCss,
          halign
        );

        if (rendered) {
          const { render, alias } = rendered;
          const drawWidthUnits = (render.widthPx / PX_PER_PT) / scaleFactor;
          const drawHeightUnits = (render.heightPx / PX_PER_PT) / scaleFactor;
          const textHeightUnits = (render.textHeightPx / PX_PER_PT) / scaleFactor;

          const drawX = cell.x + padLeft;
          let drawY = cell.y + padTop;
          if (valign === "middle") {
            drawY = cell.y + padTop + Math.max(0, (availHeightUnits - textHeightUnits) / 2);
          } else if (valign === "bottom") {
            drawY = cell.y + cell.height - padBottom - textHeightUnits;
          }

          doc.addImage(render.dataUrl, "PNG", drawX, drawY, drawWidthUnits, drawHeightUnits, alias);
        }

        // Restore cell text for any downstream hooks
        cell.text = tamilLines;
        delete (cell as any).__tamilLines;
      }

      if (origDidDrawCell) {
        origDidDrawCell(data);
      }
    },
  };

  autoTable(doc, enhancedOptions);
}

/**
 * Renders standalone text (e.g. report titles) with proper Tamil shaping if Tamil Unicode is present.
 */
export function drawTextWithTamil(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  opts?: { fontSizePt?: number; fontStyle?: string; color?: any; maxWidthUnits?: number }
): void {
  if (!TAMIL_CHAR_REGEX.test(text) || typeof document === "undefined") {
    doc.text(text, x, y);
    return;
  }

  const scaleFactor = doc.internal.scaleFactor || 1;
  const PX_PER_PT = 4;
  const fontSizePt = opts?.fontSizePt ?? (doc.getFontSize ? doc.getFontSize() : 12);
  const lineHeightFactor = doc.getLineHeightFactor ? doc.getLineHeightFactor() : 1.15;
  const fontStyle = opts?.fontStyle ?? "bold";
  const colorCss = parsePdfColorToCss(opts?.color ?? "#FFFFFF");
  const maxWidthPt = (opts?.maxWidthUnits ?? 260) * scaleFactor;

  const rendered = renderTamilLinesToPng(
    [text],
    maxWidthPt,
    fontSizePt,
    lineHeightFactor,
    fontStyle,
    colorCss,
    "left"
  );

  if (rendered) {
    const { render, alias } = rendered;
    const drawWidthUnits = (render.widthPx / PX_PER_PT) / scaleFactor;
    const drawHeightUnits = (render.heightPx / PX_PER_PT) / scaleFactor;
    const ascentUnits = (fontSizePt * 0.85) / scaleFactor;
    doc.addImage(render.dataUrl, "PNG", x, Math.max(0, y - ascentUnits), drawWidthUnits, drawHeightUnits, alias);
  } else {
    doc.text(text, x, y);
  }
}
