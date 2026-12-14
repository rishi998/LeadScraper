import { NIFTY_500 } from './data/nifty500';

/**
 * Large India employers that are not in the Nifty 500 (unlisted, or listed abroad)
 * but hire engineers in India. Used together with the index, not instead of it.
 */
const EXTRA_INDIA_EMPLOYERS = [
  'Amazon',
  'Google',
  'Microsoft',
  'Meta',
  'Apple',
  'Accenture',
  'Capgemini',
  'Cognizant',
  'IBM',
  'Oracle',
  'SAP',
  'Cisco',
  'NVIDIA',
  'Salesforce',
  'Adobe',
  'Intel',
  'Qualcomm',
  'Uber',
  'Flipkart',
  'PhonePe',
  'Walmart',
  'Deloitte',
  'PwC',
  'EY',
  'KPMG',
  'Goldman Sachs',
  'JPMorgan Chase',
  'Morgan Stanley',
  'Barclays',
  'HSBC',
  'Citibank',
  'Deutsche Bank',
  'Atlassian',
  'ServiceNow',
  'Arcesium',
  'Samsung',
  'Bosch',
];

const LEGAL_SUFFIX =
  /\b(private|pvt|ltd|limited|llp|inc|incorporated|corp|corporation|plc|llc|company|holdings|holding)\b/g;

/** Lowercase name with legal suffixes and punctuation removed. */
export function companyCore(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(LEGAL_SUFFIX, ' ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildIndex(names: string[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const name of names) {
    const core = companyCore(name);
    if (core && !index.has(core)) index.set(core, name.replace(/\s+Ltd\.?$/i, '').trim());
  }
  return index;
}

const TOP_COMPANIES = buildIndex([...NIFTY_500, ...EXTRA_INDIA_EMPLOYERS]);

export function topCompanyCount(): number {
  return TOP_COMPANIES.size;
}

/**
 * If `name` is a Nifty 500 company (or a known large India employer), return the
 * display name. Otherwise return null. A longer name wins when several match
 * ("Infosys BPM" beats "Infosys").
 */
export function matchTopCompany(name: string): string | null {
  const core = companyCore(name);
  if (!core) return null;
  const exact = TOP_COMPANIES.get(core);
  if (exact) return exact;

  let bestKey = '';
  let bestName: string | null = null;
  for (const [key, display] of TOP_COMPANIES) {
    if (key.length < 6) continue;
    if (core.startsWith(`${key} `) && key.length > bestKey.length) {
      bestKey = key;
      bestName = display;
    }
  }
  return bestName;
}