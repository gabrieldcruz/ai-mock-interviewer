## Technology Model Training

This project now includes a first-pass Technology resume classifier trained from the structured archive CSVs in `backend/data/raw/archive/`.

### What it trains

- A `numpy` logistic regression model
- Target: `Technology` vs `not clearly Technology`
- Labels: weakly inferred from resume titles, skills, abilities, and degree text

This is a practical bootstrap model, not a final ground-truth hiring model.

### Required files

Place these CSVs in `backend/data/raw/archive/`:

- `01_people.csv`
- `02_abilities.csv`
- `03_education.csv`
- `04_experience.csv`
- `05_person_skills.csv`

### Train the model

From the repo root:

```bash
python3 -m backend.train_technology_model
```

### Generated artifacts

Training writes:

- `backend/data/models/technology_logreg_model.npz`
- `backend/data/models/technology_logreg_metadata.json`
- `backend/data/models/technology_logreg_training_report.json`
- `backend/data/resume_benchmarks.jsonl`

### How the app uses it

- The backend analyzer blends the trained Technology probability with the heuristic resume score when the selected target industry includes `Technology`.
- The same trained corpus also generates Technology peer benchmark entries for percentile comparison.

### Current limitations

- The labels are weakly supervised, not human-annotated.
- The model predicts Technology-fit patterns, not callback probability or hiring success.
- For stronger supervised learning later, add labels like `industry`, `target_role`, `resume_quality_score`, `callback`, or `interview`.
