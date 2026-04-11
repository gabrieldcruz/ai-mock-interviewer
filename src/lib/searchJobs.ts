import { supabaseFunctionUrl, supabasePublicAnonKey } from './supabase'

export type JobSearchInput = {
  query: string
  location?: string
  page?: number
  numPages?: number
  employmentTypes?: string[]
}

export type JobSearchResult = {
  id: string
  title: string
  employer: string
  employerLogo: string
  employerWebsite: string
  publisher: string
  city: string
  state: string
  country: string
  location: string
  applyLink: string
  applyOptions: unknown[]
  description: string
  employmentType: string
  isRemote: boolean
  postedAt: string
  benefits: unknown[]
  requiredExperience: unknown
  requiredSkills: unknown[]
  requiredEducation: unknown
  highlights: Record<string, unknown>
  salary: {
    min: number | null
    max: number | null
    currency: string
    period: string
  }
}

export async function searchJobs({
  query,
  location = '',
  page = 1,
  numPages = 3,
  employmentTypes = ['FULLTIME', 'PARTTIME', 'INTERN'],
}: JobSearchInput): Promise<JobSearchResult[]> {
  if (!supabaseFunctionUrl || !supabasePublicAnonKey) {
    throw new Error('Supabase is not configured')
  }

  const response = await fetch(`${supabaseFunctionUrl}/job-search`, {
    method: 'POST',
    headers: {
      apikey: supabasePublicAnonKey,
      Authorization: `Bearer ${supabasePublicAnonKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query,
      location,
      page,
      numPages,
      employmentTypes,
    }),
  })

  let data: { error?: string; jobs?: JobSearchResult[] } | null = null

  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    throw new Error(data?.error || `Job search failed with status ${response.status}`)
  }

  return Array.isArray(data?.jobs) ? data.jobs : []
}
