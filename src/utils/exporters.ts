import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { DailySheetRow, TaskList, TaskOccurrence, TaskTemplate } from '../types/workspace';
import { describeSchedule } from './recurrenceEngine';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function exportRowsToCsv(listName: string, dateStr: string, rows: DailySheetRow[]) {
  const headers = ['SN', 'Task Name', 'Status', 'Priority', 'Schedule', 'Reminder Time', 'Category', 'Notes'];
  const lines = [headers.map(escapeCsvCell).join(',')];

  rows.forEach((row, idx) => {
    lines.push(
      [
        String(idx + 1).padStart(2, '0'),
        row.task.title,
        row.status,
        row.task.priority,
        describeSchedule(row.task),
        row.task.reminderTime || '',
        row.task.category,
        row.occurrence?.completionNote || row.task.notes || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  });

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const slug = listName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadBlob(blob, `cadence-${slug}-${dateStr}.csv`);
}

export function exportRowsToPdf(listName: string, dateStr: string, rows: DailySheetRow[]) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(`Cadence — ${listName}`, 40, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(100, 116, 139);
  const completed = rows.filter((r) => r.status === 'completed').length;
  doc.text(`Date: ${dateStr}   |   Completed: ${completed}/${rows.length}`, 40, 68);

  autoTable(doc, {
    startY: 86,
    head: [['SN', 'Task Name', 'Status', 'Priority', 'Schedule', 'Time']],
    body: rows.map((row, idx) => [
      String(idx + 1).padStart(2, '0'),
      row.task.title,
      row.status.toUpperCase(),
      row.task.priority,
      describeSchedule(row.task),
      row.task.reminderTime || '—',
    ]),
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
  });

  const slug = listName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`cadence-${slug}-${dateStr}.pdf`);
}

export function exportFullBackupJson(
  email: string,
  lists: TaskList[],
  tasks: TaskTemplate[],
  occurrences: TaskOccurrence[]
) {
  const payload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    ownerEmail: email,
    lists: lists.map((l) => ({
      ...l,
      createdAt: l.createdAt?.toISOString() ?? null,
      updatedAt: l.updatedAt?.toISOString() ?? null,
    })),
    tasks: tasks.map((t) => ({
      ...t,
      deletedAt: t.deletedAt?.toISOString() ?? null,
      createdAt: t.createdAt?.toISOString() ?? null,
      updatedAt: t.updatedAt?.toISOString() ?? null,
    })),
    occurrences: occurrences.map((o) => ({
      ...o,
      completedAt: o.completedAt?.toISOString() ?? null,
      createdAt: o.createdAt?.toISOString() ?? null,
      updatedAt: o.updatedAt?.toISOString() ?? null,
    })),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `cadence-full-backup-${new Date().toISOString().slice(0, 10)}.json`);
}
