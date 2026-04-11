import { supabase } from './supabase'

export type JobSearchInput = {
  query: string
  location?: string
  page?: number
}

export type JobSearchResult = {
  title: string
  employer: string
  city: string
  state: string
  country: string
  applyLink: string
  description: string
  employmentType: string
}

export async function searchJobs({
  query,
  location = '',
  page = 1,
}: JobSearchInput): Promise<JobSearchResult[]> {
  const { data, error } = await supabase.functions.invoke('job-search', {
    body: {
      query,
      location,
      page,
    },
  })

  if (error) {
    throw new Error(error.message || 'Job search failed')
  }

  if (data?.error) {
    throw new Error(data.error)
  }

  return Array.isArray(data?.jobs) ? data.jobs : []
}
