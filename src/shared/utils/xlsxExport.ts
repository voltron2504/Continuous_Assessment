import * as XLSX from 'xlsx';

export function exportToXLSX(workbook: XLSX.WorkBook, fileName: string) {
  XLSX.writeFile(workbook, fileName);
}
