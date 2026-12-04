export interface ResumeMetadata {
  filename: string;
  path: string;
  format: 'markdown' | 'text' | 'pdf' | 'docx' | 'unknown';
  sizeBytes: number;
  lastModified: string;
  isText: boolean;
  previewExcerpt?: string;
}

export interface CandidateProfile {
  publicIdentifier?: string;
  profileUrl?: string;
  name: string;
  headline: string;
  summary: string;
  location: string;
  skills: string[];
  experience: Array<{
    title: string;
    company: string;
    startDate: string;
    endDate?: string;
    location?: string;
    description: string;
  }>;
  education: Array<{
    institution: string;
    degree: string;
    fieldOfStudy: string;
    startYear?: number;
    graduationYear?: number;
  }>;
}

export type WorkplaceType = 'remote' | 'hybrid' | 'on-site' | 'unknown';
export type OpportunitySource = 'linkedin_job' | 'linkedin_post';

export interface JobPostingSummary {
  jobId: string;
  source: 'linkedin_job';
  title: string;
  company: string;
  location: string;
  workplaceType: WorkplaceType;
  postedDate: string;
  applyUrl: string;
  linkedinUrl: string;
  snippet?: string;
}

export interface JobDetails extends JobPostingSummary {
  briefDescription: string;
  description: string;
  requirements: string[];
  requiredSkills: string[];
  seniorityLevel?: string;
  employmentType?: string;
  externalApplyUrl?: string;
  applicantCount?: number;
}

export interface HiringPostSummary {
  postId: string;
  source: 'linkedin_post';
  author: string;
  title: string;
  briefDescription: string;
  requirements: string[];
  applyUrl: string;
  postedDate?: string;
  discoveryProvider: 'firecrawl' | 'duckduckgo_lite';
}

export interface UnifiedJobOpportunity {
  id: string;
  source: OpportunitySource;
  title: string;
  companyOrAuthor: string;
  location: string;
  postedDate: string;
  briefDescription: string;
  requirements: string[];
  applyUrl: string;
}
