import jsPDF from "jspdf";
import { preparePdfForTamil, autoTableWithTamil, drawTextWithTamil } from "./tamilPdfHelper";

export const exportToPDF = async (
  title: string,
  headers: string[],
  rows: any[][]
) => {
  const doc = new jsPDF("l", "mm", "a4");
  const activeFont = await preparePdfForTamil(doc);

  doc.setFont(activeFont, "bold");
  doc.setFontSize(12);
  drawTextWithTamil(doc, title, 14, 15, { fontSizePt: 12, fontStyle: "bold", color: [0, 0, 0] });

  autoTableWithTamil(doc, {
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
