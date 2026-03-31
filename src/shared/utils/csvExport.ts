export function exportToCSV(tableData: any[][], fileName: string) {
  const csvRows = tableData.map((row) =>
    row
      .map((cell) => {
        if (
          typeof cell === 'string' &&
          (cell.includes(',') || cell.includes('"') || cell.includes('\n'))
        ) {
          return '"' + cell.replace(/"/g, '""') + '"';
        }
        return cell;
      })
      .join(','),
  );
  const csvContent = '\uFEFF' + csvRows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
