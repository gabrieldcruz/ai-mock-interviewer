type JobSearchRequest = {
  query?: unknown
  location?: unknown
  page?: unknown
}

type SanitizedJob = {
  title: string
  employer: string
  city: string
  state: string
  country: string
  applyLink: string
  description: string
  employmentType: string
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

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

function validateRequest(body: JobSearchRequest): {
  query: string
  location?: string
  page: number
} {
  const query = cleanString(body.query)
  const location = cleanString(body.location)
  const page = body.page === undefined ? 1 : Number(body.page)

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

  return {
    query,
    location: location || undefined,
    page,
  }
}

function getStringField(source: Record<string, unknown>, key: string): string {
  return typeof source[key] === "string" ? source[key] : ""
}

function sanitizeJob(job: unknown): SanitizedJob {
  const source = job && typeof job === "object" ? job as Record<string, unknown> : {}

  return {
    title: getStringField(source, "job_title"),
    employer: getStringField(source, "employer_name"),
    city: getStringField(source, "job_city"),
    state: getStringField(source, "job_state"),
    country: getStringField(source, "job_country"),
    applyLink: getStringField(source, "job_apply_link"),
    description: getStringField(source, "job_description"),
    employmentType: getStringField(source, "job_employment_type"),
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
  const rapidApiHost = Deno.env.get("RAPIDAPI_HOST") || "jsearch.p.rapidapi.com"

  if (!rapidApiKey) {
    return jsonResponse({ error: "Job search service is not configured" }, 500)
  }

  const url = new URL(`https://${rapidApiHost}/search`)
  url.searchParams.set("query", validated.query)
  url.searchParams.set("page", String(validated.page))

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

    if (!upstreamResponse.ok) {
      return jsonResponse({
        error: "Job search service returned an error",
        status: upstreamResponse.status,
      }, upstreamResponse.status)
    }

    const upstreamData = await upstreamResponse.json()
    const jobs = Array.isArray(upstreamData?.data)
      ? upstreamData.data.map(sanitizeJob)
      : []

    return jsonResponse({ jobs })
  } catch {
    return jsonResponse({ error: "Job search service is unavailable" }, 502)
  }
})
