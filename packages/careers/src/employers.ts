import type { CareerProvider } from './types';
import { amazonIndiaProvider } from './providers/amazon';
import { avatureProvider } from './providers/avature';
import { cutshortIndiaProvider } from './providers/cutshort';
import { hiristIndiaProvider } from './providers/hirist';
import { instahyreIndiaProvider } from './providers/instahyre';
import { linkedInIndiaProvider } from './providers/linkedin';
import { naukriIndiaProvider } from './providers/naukri';
import { wellfoundIndiaProvider } from './providers/wellfound';
import { oracleProvider } from './providers/oracle';
import { successFactorsProvider } from './providers/successfactors';
import { workdayProvider } from './providers/workday';

/** Indian office names on global career sites (Workday location facets). */
export const INDIA_OFFICES =
  /india|bangalore|bengaluru|gurgaon|gurugram|mumbai|hyderabad|kolkata|pune|noida|delhi|chennai|ahmedabad|kochi|jaipur|gurugram|ncr|trivandrum|thiruvananthapuram|indore|chandigarh/i;

const IN = 'India';

/**
 * India job sources.
 * Job boards cover Nifty 500 employers whose own career sites block scraping.
 * Direct portals are kept where a public API already works.
 */
export function mncProviders(): CareerProvider[] {
  const workday = (
    firm: string,
    source: string,
    host: string,
    tenant: string,
    board: string,
  ): CareerProvider =>
    workdayProvider({
      firm,
      source,
      host,
      tenant,
      board,
      locationPattern: INDIA_OFFICES,
      country: IN,
    });

  return [
    linkedInIndiaProvider(),
    naukriIndiaProvider(),
    instahyreIndiaProvider(),
    cutshortIndiaProvider(),
    hiristIndiaProvider(),
    wellfoundIndiaProvider(),
    // ── Big 4 ──
    successFactorsProvider({
      firm: 'Deloitte',
      source: 'Deloitte India',
      origin: 'https://southasiacareers.deloitte.com',
      searchPath: '/search/',
    }),
    avatureProvider({
      firm: 'Deloitte',
      source: 'Deloitte US - India Offices',
      searchUrl: 'https://usijobs.deloitte.com/en_US/careersUSI/SearchJobs',
      country: IN,
    }),
    workday('PwC', 'PwC', 'https://pwc.wd3.myworkdayjobs.com', 'pwc', 'Global_Experienced_Careers'),
    successFactorsProvider({
      firm: 'EY',
      source: 'EY',
      origin: 'https://careers.ey.com',
      searchPath: '/ey/search/',
      extraQuery: { locationsearch: 'India' },
    }),
    oracleProvider({
      firm: 'KPMG',
      source: 'KPMG Global Services',
      host: 'https://ejgk.fa.em2.oraclecloud.com',
      siteNumber: 'CX_3',
      countryCode: 'IN',
    }),
    oracleProvider({
      firm: 'KPMG',
      source: 'KPMG Delivery Network India',
      host: 'https://ejgk.fa.em2.oraclecloud.com',
      siteNumber: 'CX_3001',
      countryCode: 'IN',
    }),

    // ── Global tech & consulting MNCs (Workday) ──
    workday(
      'Accenture',
      'Accenture',
      'https://accenture.wd103.myworkdayjobs.com',
      'accenture',
      'AccentureCareers',
    ),
    workday(
      'Salesforce',
      'Salesforce',
      'https://salesforce.wd12.myworkdayjobs.com',
      'salesforce',
      'External_Career_Site',
    ),
    workday('Cisco', 'Cisco', 'https://cisco.wd5.myworkdayjobs.com', 'cisco', 'Cisco_Careers'),
    workday(
      'NVIDIA',
      'NVIDIA',
      'https://nvidia.wd5.myworkdayjobs.com',
      'nvidia',
      'NVIDIAExternalCareerSite',
    ),

    // ── Finance & payments ──
    workday(
      'Barclays',
      'Barclays',
      'https://barclays.wd3.myworkdayjobs.com',
      'barclays',
      'External_Career_Site_Barclays',
    ),
    workday('DBS', 'DBS Bank', 'https://dbs.wd3.myworkdayjobs.com', 'dbs', 'DBS_Careers'),
    workday(
      'Mastercard',
      'Mastercard',
      'https://mastercard.wd1.myworkdayjobs.com',
      'mastercard',
      'CorporateCareers',
    ),

    // ── Amazon (dedicated API) ──
    amazonIndiaProvider(),
  ];
}

/** @deprecated Use {@link mncProviders}. */
export const big4Providers = mncProviders;