import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

let cachedNotoRegularBase64: string | null = null;
let cachedNotoBoldBase64: string | null = null;

async function fetchFontAsBase64(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buffer = await res.arrayBuffer();
    let binary = "";
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    const chunkSize = 8192;
    for (let i = 0; i < len; i += chunkSize) {
      binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
    }
    return btoa(binary);
  } catch (e) {
    console.warn(`Failed to load font from ${url}:`, e);
    return null;
  }
}

async function loadNotoSansTamilFonts(): Promise<{ regular: string | null; bold: string | null }> {
  if (!cachedNotoRegularBase64) {
    cachedNotoRegularBase64 = await fetchFontAsBase64("/NotoSansTamil-Regular.ttf");
  }
  if (!cachedNotoBoldBase64) {
    cachedNotoBoldBase64 = await fetchFontAsBase64("/NotoSansTamil-Bold.ttf");
  }
  return {
    regular: cachedNotoRegularBase64,
    bold: cachedNotoBoldBase64,
  };
}

export const exportToPDF = async (
  title: string,
  headers: string[],
  rows: any[][]
) => {
  const doc = new jsPDF("l", "mm", "a4");

  const fonts = await loadNotoSansTamilFonts();
  if (fonts.regular) {
    doc.addFileToVFS("NotoSansTamil-Regular.ttf", fonts.regular);
    doc.addFont("NotoSansTamil-Regular.ttf", "NotoSansTamil", "normal");
  }
  if (fonts.bold) {
    doc.addFileToVFS("NotoSansTamil-Bold.ttf", fonts.bold);
    doc.addFont("NotoSansTamil-Bold.ttf", "NotoSansTamil", "bold");
  }

  const activeFont = fonts.regular ? "NotoSansTamil" : "helvetica";

  doc.setFont(activeFont, "bold");
  doc.setFontSize(12);
  doc.text(title, 14, 15);

  autoTable(doc, {
    head: [headers],
    body: rows,
    startY: 22,
    theme: "grid",
    styles: {
      font: activeFont,
      fontSize: 9,
      cellPadding: 2,
      textColor: [0, 0, 0],
      overflow: "linebreak",
      lineColor: [203, 213, 225],
      lineWidth: 0.15,
    },
    headStyles: {
      font: activeFont,
      fontStyle: "bold",
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontSize: 9.5,
    },
  });

  doc.save(`${title}.pdf`);
};
