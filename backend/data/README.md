Place optional benchmark data here if you want peer comparison to use your own resume corpus.

Supported filenames:
- `resume_benchmarks.json`
- `resume_benchmarks.jsonl`
- `resume_benchmarks.csv`

Recommended JSON shape:

```json
[
  {
    "target_industries": ["Technology"],
    "resume_json": {
      "name": "Sample Candidate",
      "email": "sample@example.com",
      "phone": "555-555-5555",
      "summary": "Software engineer with backend and cloud experience.",
      "skills": {
        "Languages": ["Python", "SQL"]
      },
      "experience": [
        {
          "title": "Software Engineer",
          "company": "Example Co",
          "dates": "2023 - Present",
          "highlights": ["Built APIs used by 100+ customers."]
        }
      ],
      "education": [],
      "projects": []
    }
  }
]
```

Notes:
- `resume_json` should match the parsed structure returned by `/parse-resume`.
- `target_industries` is used to filter peer resumes for comparison.
- If no local benchmark file is present, the app falls back to built-in industry baselines.
