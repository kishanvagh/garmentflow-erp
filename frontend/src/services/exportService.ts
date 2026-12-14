import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function exportToExcel(params: {
  fileName: string;
  sheetName: string;
  rows: Record<string, string | number>[];
}): void {
  const worksheet = XLSX.utils.json_to_sheet(params.rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, params.sheetName.slice(0, 31));
  const safeName = params.fileName.endsWith('.xlsx') ? params.fileName : `${params.fileName}.xlsx`;
  XLSX.writeFile(workbook, safeName);
}

export function exportToPdf(params: {
  fileName: string;
  title: string;
  subtitle?: string;
  columns: string[];
  rows: Array<Array<string | number>>;
}): void {
  const doc = new jsPDF({ orientation: params.columns.length > 6 ? 'landscape' : 'portrait' });

  doc.setFontSize(16);
  doc.setTextColor(22, 39, 73);
  doc.text(params.title, 14, 18);

  if (params.subtitle) {
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(params.subtitle, 14, 25);
  }

  autoTable(doc, {
    startY: params.subtitle ? 31 : 25,
    head: [params.columns],
    body: params.rows.map((r) => r.map((cell) => String(cell ?? ''))),
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
    },
    headStyles: {
      fillColor: [22, 39, 73],
      textColor: 255,
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  const safeName = params.fileName.endsWith('.pdf') ? params.fileName : `${params.fileName}.pdf`;
  doc.save(safeName);
}
