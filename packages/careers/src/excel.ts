import ExcelJS from 'exceljs';
import type { FitLabel, ScoredJob } from './types';

const FIT_COLOURS: Record<FitLabel, string> = {
  EXCELLENT: 'FFDCFCE7',
  GOOD: 'FFDBEAFE',
  STRETCH: 'FFFEF3C7',
  LOW: 'FFF1F5F9',
};

/** Career-site text is untrusted: stop a title like "=cmd|..." being run as a formula. */
function safeText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

/** Write the ranked jobs to an .xlsx file, best match first. */
export async function writeJobsWorkbook(jobs: ScoredJob[], filePath: string): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('MNC Jobs', { views: [{ state: 'frozen', ySplit: 1 }] });

  sheet.columns = [
    { header: 'Score', key: 'score', width: 8 },
    { header: 'Fit', key: 'fit', width: 12 },
    { header: 'Firm', key: 'firm', width: 10 },
    { header: 'Title', key: 'title', width: 60 },
    { header: 'Location', key: 'location', width: 30 },
    { header: 'Posted', key: 'postedAt', width: 12 },
    { header: 'Years asked', key: 'requiredYears', width: 12 },
    { header: 'Why', key: 'reasons', width: 70 },
    { header: 'Your matching skills', key: 'matchedSkills', width: 45 },
    { header: 'Also asks for', key: 'gapSkills', width: 40 },
    { header: 'Career site', key: 'source', width: 28 },
    { header: 'Apply link', key: 'url', width: 50 },
    { header: 'My status', key: 'status', width: 14 },
    { header: 'Notes', key: 'notes', width: 30 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.autoFilter = { from: 'A1', to: { row: 1, column: sheet.columns.length } };

  for (const job of jobs) {
    const row = sheet.addRow({
      score: job.score,
      fit: job.fit,
      firm: job.firm,
      title: safeText(job.title),
      location: safeText(job.location),
      postedAt: job.postedAt ?? '',
      requiredYears: job.requiredYears ?? '',
      reasons: safeText(job.reasons.join('; ') + (job.hasDescription ? '' : '; scored on title only')),
      matchedSkills: job.matchedSkills.join(', '),
      gapSkills: job.gapSkills.join(', '),
      source: job.source,
      url: { text: job.url, hyperlink: job.url },
      status: '',
      notes: '',
    });
    row.getCell('fit').fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: FIT_COLOURS[job.fit] },
    };
    row.getCell('url').font = { color: { argb: 'FF0563C1' }, underline: true };
  }

  await workbook.xlsx.writeFile(filePath);
}
