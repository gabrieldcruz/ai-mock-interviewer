import json
import os

import anthropic
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PyPDF2 import PdfReader
import io

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

client = anthropic.Anthropic()

PARSE_PROMPT = """Extract structured information from this resume text into JSON with these fields:
{
  "name": "full name",
  "email": "email address",
  "phone": "phone number",
  "summary": "brief professional summary",
  "skills": ["skill1", "skill2"],
  "experience": [
    {
      "title": "job title",
      "company": "company name",
      "dates": "date range",
      "highlights": ["accomplishment1"]
    }
  ],
  "education": [
    {
      "degree": "degree name",
      "school": "school name",
      "dates": "date range"
    }
  ]
}

Return ONLY valid JSON, no markdown fences or extra text.

Resume text:
"""


@app.post("/parse-resume")
async def parse_resume(file: UploadFile = File(...)):
    if file.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are accepted")

    contents = await file.read()
    reader = PdfReader(io.BytesIO(contents))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)

    if not text.strip():
        raise HTTPException(status_code=400, detail="Could not extract text from PDF")

    message = client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=2048,
        messages=[{"role": "user", "content": PARSE_PROMPT + text}],
    )

    try:
        parsed = json.loads(message.content[0].text)
    except json.JSONDecodeError:
        raise HTTPException(status_code=500, detail="Failed to parse LLM response as JSON")

    return parsed
