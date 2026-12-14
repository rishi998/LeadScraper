/** Employer brand shown in results (Deloitte, Amazon, Accenture, …). */
export type Firm = string;

export interface RawPosting {
  firm: Firm;
  /** Career site the posting came from, e.g. "KPMG Global Services". */
  source: string;
  externalId: string;
  title: string;
  location: string;
  url: string;
  /** ISO date (YYYY-MM-DD) when the site exposes one. */
  postedAt?: string;
  /** Plain-text job description, when fetched. */
  description?: string;
}

export interface ProfileSkill {
  name: string;
  /** Points this skill adds to the 45-point skills dimension when a posting asks for it. */
  points: number;
  /** Core stack skills count in full; the rest share a capped pool. */
  core?: boolean;
  pattern: RegExp;
}

export interface CandidateProfile {
  name: string;
  headline: string;
  /** First month of full-time experience (YYYY-MM). */
  careerStart: string;
  skills: ProfileSkill[];
  /** Keywords sent to each career site's search. */
  searchKeywords: string[];
  /** Locations the candidate is already based in. */
  homeLocation: RegExp;
}

export type FitLabel = 'EXCELLENT' | 'GOOD' | 'STRETCH' | 'LOW';

export interface ScoreBreakdown {
  skills: number;
  role: number;
  experience: number;
  location: number;
}

export interface ScoredJob extends Omit<RawPosting, 'description'> {
  score: number;
  fit: FitLabel;
  breakdown: ScoreBreakdown;
  matchedSkills: string[];
  /** Technologies the posting asks for that are not on the resume. */
  gapSkills: string[];
  /** Minimum years of experience the posting appears to require. */
  requiredYears: number | null;
  reasons: string[];
  /** False when only the title could be scored. */
  hasDescription: boolean;
}

export interface CareerProvider {
  firm: Firm;
  source: string;
  search(keyword: string, maxResults: number): Promise<RawPosting[]>;
  /** Returns the plain-text description (and optionally a posted date). */
  fetchDetail(posting: RawPosting): Promise<{ description: string; postedAt?: string }>;
}