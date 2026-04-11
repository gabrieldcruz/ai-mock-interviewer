type JobSearchRequest = {
  query?: unknown
  location?: unknown
  page?: unknown
  numPages?: unknown
  employmentTypes?: unknown
}

type SanitizedJob = {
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

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  })
}

function getUpstreamErrorMessage(status: number, body: unknown): string {
  const fallbackByStatus: Record<number, string> = {
    401: "Job search API credentials were rejected",
    403: "Job search API access was denied. Check the RapidAPI key, host, and JSearch subscription",
    429: "Job search API rate limit reached",
  }

  if (body && typeof body === "object") {
    const source = body as Record<string, unknown>
    const message = source.message || source.error || source.detail
    if (typeof message === "string" && message.trim()) {
      return message
    }
  }

  if (typeof body === "string" && body.trim()) {
    return body
  }

  return fallbackByStatus[status] || "Job search service returned an error"
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

function cleanHost(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
}

function validateRequest(body: JobSearchRequest): {
  query: string
  location?: string
  page: number
  numPages: number
  employmentTypes: string[]
} {
  const query = cleanString(body.query)
  const location = cleanString(body.location)
  const page = body.page === undefined ? 1 : Number(body.page)
  const numPages = body.numPages === undefined ? 3 : Number(body.numPages)
  const employmentTypes = body.employmentTypes === undefined
    ? ["FULLTIME", "PARTTIME", "INTERN"]
    : Array.isArray(body.employmentTypes)
      ? body.employmentTypes.map(cleanString).filter(Boolean)
      : []

  if (!query) {
    throw new Error("query is required")
  }

  if (query.length > 100) {
    throw new Error("query must be 100 characters or fewer")
  }

  if (body.location !== undefined && typeof body.location !== "string") {
    throw new Error("location must be a string")
  }

  if (location.length > 100) {
    throw new Error("location must be 100 characters or fewer")
  }

  if (!Number.isInteger(page) || page < 1) {
    throw new Error("page must be a positive integer")
  }

  if (!Number.isInteger(numPages) || numPages < 1 || numPages > 10) {
    throw new Error("numPages must be an integer from 1 to 10")
  }

  if (!employmentTypes.length) {
    throw new Error("employmentTypes must be a non-empty array")
  }

  return {
    query,
    location: location || undefined,
    page,
    numPages,
    employmentTypes,
  }
}

function getStringField(source: Record<string, unknown>, key: string): string {
  return typeof source[key] === "string" ? source[key] : ""
}

function getNumberField(source: Record<string, unknown>, key: string): number | null {
  return typeof source[key] === "number" ? source[key] : null
}

function getBooleanField(source: Record<string, unknown>, key: string): boolean {
  return typeof source[key] === "boolean" ? source[key] : false
}

function getArrayField(source: Record<string, unknown>, key: string): unknown[] {
  return Array.isArray(source[key]) ? source[key] as unknown[] : []
}

function getObjectField(source: Record<string, unknown>, key: string): Record<string, unknown> {
  return source[key] && typeof source[key] === "object" && !Array.isArray(source[key])
    ? source[key] as Record<string, unknown>
    : {}
}

async function readJsonOrText(response: Response): Promise<{ json: unknown | null; text: string }> {
  const text = await response.text()

  try {
    return {
      json: text ? JSON.parse(text) : null,
      text,
    }
  } catch {
    return {
      json: null,
      text,
    }
  }
}

function sanitizeJob(job: unknown): SanitizedJob {
  const source = job && typeof job === "object" ? job as Record<string, unknown> : {}

  return {
    id: getStringField(source, "job_id"),
    title: getStringField(source, "job_title"),
    employer: getStringField(source, "employer_name"),
    employerLogo: getStringField(source, "employer_logo"),
    employerWebsite: getStringField(source, "employer_website"),
    publisher: getStringField(source, "job_publisher"),
    city: getStringField(source, "job_city"),
    state: getStringField(source, "job_state"),
    country: getStringField(source, "job_country"),
    location: getStringField(source, "job_location"),
    applyLink: getStringField(source, "job_apply_link"),
    applyOptions: getArrayField(source, "apply_options"),
    description: getStringField(source, "job_description"),
    employmentType: getStringField(source, "job_employment_type"),
    isRemote: getBooleanField(source, "job_is_remote"),
    postedAt: getStringField(source, "job_posted_at_datetime_utc"),
    benefits: getArrayField(source, "job_benefits"),
    requiredExperience: source.job_required_experience || null,
    requiredSkills: getArrayField(source, "job_required_skills"),
    requiredEducation: source.job_required_education || null,
    highlights: getObjectField(source, "job_highlights"),
    salary: {
      min: getNumberField(source, "job_min_salary"),
      max: getNumberField(source, "job_max_salary"),
      currency: getStringField(source, "job_salary_currency"),
      period: getStringField(source, "job_salary_period"),
    },
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders,
    })
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405)
  }

  let body: JobSearchRequest

  try {
    body = await req.json()
  } catch {
    return jsonResponse({ error: "Request body must be valid JSON" }, 400)
  }

  let validated: ReturnType<typeof validateRequest>

  try {
    validated = validateRequest(body)
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "Invalid input" }, 400)
  }

  const rapidApiKey = Deno.env.get("RAPIDAPI_KEY")
  const rapidApiHost = cleanHost(Deno.env.get("RAPIDAPI_HOST") || "jsearch.p.rapidapi.com")

  if (!rapidApiKey) {
    return jsonResponse({ error: "Job search service is not configured" }, 500)
  }

  if (rapidApiHost !== "jsearch.p.rapidapi.com") {
    return jsonResponse({
      error: `RAPIDAPI_HOST must be jsearch.p.rapidapi.com, not ${rapidApiHost}`,
    }, 500)
  }

  const url = new URL(`https://${rapidApiHost}/search`)
  url.searchParams.set("query", validated.query)
  url.searchParams.set("page", String(validated.page))
  url.searchParams.set("num_pages", String(validated.numPages))
  url.searchParams.set("employment_types", validated.employmentTypes.join(","))

  if (validated.location) {
    url.searchParams.set("location", validated.location)
  }

  try {
    const upstreamResponse = await fetch(url, {
      headers: {
        "X-RapidAPI-Key": rapidApiKey,
        "X-RapidAPI-Host": rapidApiHost,
      },
    })
    const upstreamBody = await readJsonOrText(upstreamResponse)

    if (!upstreamResponse.ok) {
      return jsonResponse({
        error: getUpstreamErrorMessage(upstreamResponse.status, upstreamBody.json || upstreamBody.text),
        status: upstreamResponse.status,
      }, upstreamResponse.status)
    }

    if (!upstreamBody.json || typeof upstreamBody.json !== "object") {
      return jsonResponse({
        error: `Job search API returned ${upstreamBody.text.trim().startsWith("<") ? "HTML" : "non-JSON"} instead of job data. Check RAPIDAPI_HOST is exactly jsearch.p.rapidapi.com and that the RapidAPI key is subscribed to JSearch.`,
      }, 502)
    }

    const upstreamData = upstreamBody.json as Record<string, unknown>
    const jobs = Array.isArray(upstreamData?.data)
      ? upstreamData.data.map(sanitizeJob)
      : []

    return jsonResponse({ jobs })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown provider connection error"
    return jsonResponse({
      error: `Job search service is unavailable: ${message}`,
    }, 502)
  }
})
