/**
 * Search India's Nifty 500 (plus major unlisted India employers) for TypeScript
 * backend roles. Job boards cover companies whose career sites block scraping.
 * No MongoDB required.
 *
 *   pnpm jobs:find            # top 30
 *   pnpm jobs:find -- 60      # top 60
 *
 * Results: exports/mnc-jobs.xlsx (and .json).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mncProviders } from '../packages/careers/src/employers.js';
import { writeJobsWorkbook } from '../packages/careers/src/excel.js';
import { DEFAULT_PROFILE, experienceYears, findMncJobs } from '../packages/careers/src/index.js';

async function main() {
  const top = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 30);
  const sources = mncProviders().map((p) => p.source);
  console.log(
    `Matching for ${DEFAULT_PROFILE.name}: ${DEFAULT_PROFILE.headline}, ${experienceYears(DEFAULT_PROFILE)} yrs`,
  );
  console.log(`Sources (${sources.length}): ${sources.join(' · ')}\n`);

  const { jobs, sources: report } = await findMncJobs({ onProgress: (m) => console.log(`  ${m}`) });

  console.log('');
  for (const s of report) {
    console.log(`${s.source}: ${s.found} postings, ${s.detailed} descriptions, ${s.errors.length} errors`);
    for (const e of s.errors.slice(0, 3)) console.log(`    ! ${e}`);
  }

  console.log(`\nTop ${Math.min(top, jobs.length)} of ${jobs.length} postings\n`);
  for (const job of jobs.slice(0, top)) {
    console.log(`${String(job.score).padStart(3)}  ${job.fit.padEnd(9)} ${job.firm.padEnd(10)} ${job.title}`);
    console.log(`     ${job.location}${job.postedAt ? ` · posted ${job.postedAt}` : ''}`);
    console.log(`     ${job.reasons.join('; ')}`);
    if (job.gapSkills.length) console.log(`     Also asks for: ${job.gapSkills.join(', ')}`);
    console.log(`     ${job.url}\n`);
  }

  const outDir = resolve(__dirname, '..', 'exports');
  mkdirSync(outDir, { recursive: true });
  const payload = { generatedAt: new Date().toISOString(), sources: report, jobs };
  writeFileSync(resolve(outDir, 'mnc-jobs.json'), JSON.stringify(payload, null, 2));
  const excelFile = resolve(outDir, 'mnc-jobs.xlsx');
  await writeJobsWorkbook(jobs, excelFile);
  console.log(`Saved ${jobs.length} postings to ${excelFile}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});