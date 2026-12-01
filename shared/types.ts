export interface ResumeItem { title: string; description: string }

export interface Project {
  id: string
  name: string
  url?: string
  linkType?: 'source' | 'preview'
  previewUrl?: string | null
  sourceCodeUrl?: string | null
  technologies: string
  year: string
  category: string
  items: ResumeItem[]
}

export interface Experience {
  id: string
  variant: string
  company: string
  location: string
  role: string
  dates: string
  items: ResumeItem[]
}

export interface Activity {
  id: string
  organization: string
  location: string
  role: string
  dates: string
  items: ResumeItem[]
}

export interface SkillCategory { label: string; items: string }
export interface SkillSet { id: string; variant: string; label: string; categories: SkillCategory[] }
export interface Summary { id: string; variant: string; content: string }

export interface PersonalInfo {
  name: string
  title: string
  email: string
  phone: string
  linkedin: string
  github: string
  portfolio: string
  address: string
}

export interface Education {
  university: string
  location: string
  degree: string
  gpa: string
  startYear: string
  endYear?: string
}

export interface ResumeData {
  personalInfo: PersonalInfo
  education: Education
  summaries: Summary[]
  experiences: Experience[]
  projects: Project[]
  activities: Activity[]
  skills: SkillSet[]
}

export const LISTS = ['summaries', 'experiences', 'projects', 'activities', 'skills'] as const
export type ListName = (typeof LISTS)[number]

export const SECTIONS = ['summary', 'education', 'experience', 'projects', 'activities', 'skills'] as const
export type SectionName = (typeof SECTIONS)[number]

export const CONTACTS = ['email', 'phone', 'linkedin', 'github', 'portfolio', 'address'] as const
export type ContactField = (typeof CONTACTS)[number]

export const TEMPLATES = ['classic', 'modern', 'editorial'] as const
export type Template = (typeof TEMPLATES)[number]

/** Loosest first. One-page fitting walks down this list. */
export const DENSITIES = ['roomy', 'normal', 'compact', 'tight'] as const
export type Density = (typeof DENSITIES)[number]

/** Everything that decides what one CV contains and how it looks. */
export interface Selection {
  title: string
  summaryId: string | null
  experienceIds: string[]
  projectIds: string[]
  activityIds: string[]
  skillsId: string | null
  sectionOrder: SectionName[]
  projectsSectionTitle: string
  experiencesSectionTitle: string
  contacts: ContactField[]
  template: Template
  density: Density
  accent: string
}

export interface Version { id: string; name: string; selection: Selection; updatedAt: string }

export const STATUSES = ['saved', 'applied', 'interview', 'offer', 'closed'] as const
export type Status = (typeof STATUSES)[number]

export interface Application {
  id: string
  company: string
  role: string
  link: string
  status: Status
  date: string
  notes: string
  versionId: string | null
  jobText: string
}

export interface Workspace { versions: Version[]; applications: Application[]; activeVersionId: string | null }

export interface CompileResult { hash: string; pages: number; warnings: string[]; density: Density }
