import re
import io

from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PyPDF2 import PdfReader

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

EMAIL_RE = re.compile(r'[\w.+-]+@[\w-]+\.[\w.-]+')
PHONE_RE = re.compile(r'[\(]?\d{3}[\)]?[\s\-.]?\d{3}[\s\-.]?\d{4}')
DATE_RE = re.compile(r'((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\.?\s+\d{4}|(?:Spring|Summer|Fall|Winter)\s+\d{4}|\d{4})\s*[–\-—]\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\.?\s+\d{4}|(?:Spring|Summer|Fall|Winter)\s+\d{4}|\d{4}|[Pp]resent)', re.IGNORECASE)

SECTION_HEADINGS = {
    'education': ['education'],
    'experience': ['experience', 'work experience', 'work history', 'employment', 'professional experience'],
    'skills': ['skills', 'technical skills', 'technologies', 'competencies'],
    'projects': ['projects', 'personal projects', 'academic projects'],
    'summary': ['summary', 'objective', 'profile', 'about'],
}


def identify_sections(lines):
    """Split lines into named sections based on headings."""
    sections = {}
    current_section = 'header'
    current_lines = []

    for line in lines:
        stripped = line.strip()
        lower = stripped.lower().rstrip(':')

        matched_section = None
        for section, keywords in SECTION_HEADINGS.items():
            if lower in keywords:
                matched_section = section
                break

        if matched_section:
            sections[current_section] = current_lines
            current_section = matched_section
            current_lines = []
        else:
            current_lines.append(stripped)

    sections[current_section] = current_lines
    return sections


def parse_skills(lines):
    """Parse skills, stripping category labels like 'Languages :'."""
    skills = {}
    for line in lines:
        # Match "Category : item1, item2, item3"
        cat_match = re.match(r'^(.+?)\s*:\s*(.+)$', line)
        if cat_match:
            category = cat_match.group(1).strip()
            items = [s.strip() for s in re.split(r'[,•·●▪]', cat_match.group(2)) if s.strip()]
            skills[category] = items
        else:
            items = [s.strip() for s in re.split(r'[,•·●▪]', line) if s.strip()]
            if items:
                skills.setdefault('Other', []).extend(items)
    return skills


def parse_experience(lines):
    """Parse experience entries: company line, then title+dates line, then bullets."""
    entries = []
    i = 0
    while i < len(lines):
        line = lines[i]
        # Skip empty lines
        if not line:
            i += 1
            continue

        # Check if this line is a bullet point
        if line.startswith('•') or line.startswith('-') or line.startswith('–'):
            # Belongs to the current entry
            if entries:
                entries[-1]['highlights'].append(line.lstrip('•-– '))
            i += 1
            continue

        # Check if next line has a date range (company + title pattern)
        date_match = DATE_RE.search(line)
        if date_match:
            # This line has dates — it's a title/role line
            dates = date_match.group(0)
            role_text = line[:date_match.start()].strip().rstrip('—-–').strip()
            # Split on " — " to separate title from tech stack
            parts = re.split(r'\s*[—\-–]\s*', role_text, maxsplit=1)
            title = parts[0].strip() if parts else role_text
            entries.append({
                'title': title,
                'company': entries[-1]['company'] if entries and not entries[-1]['title'] else '',
                'dates': dates,
                'highlights': [],
            })
        else:
            # No dates — likely a company/location line
            # Check if it looks like "Company Name    City, ST"
            loc_match = re.search(r'\s{2,}(.+)$', line)
            company = line[:loc_match.start()].strip() if loc_match else line
            location = loc_match.group(1).strip() if loc_match else ''

            entries.append({
                'title': '',
                'company': company,
                'location': location,
                'dates': '',
                'highlights': [],
            })

        i += 1

    # Merge: if an entry has no title, it's a company header for the next entry
    merged = []
    for entry in entries:
        if merged and not merged[-1]['title'] and entry.get('title'):
            entry['company'] = merged[-1]['company']
            entry['location'] = merged[-1].get('location', '')
            merged[-1] = entry
        else:
            merged.append(entry)

    # Clean up: combine multi-line bullets
    for entry in merged:
        cleaned = []
        for h in entry['highlights']:
            if cleaned and not h[0].isupper() and not h.startswith('•'):
                cleaned[-1] = cleaned[-1] + ' ' + h
            else:
                cleaned.append(h)
        entry['highlights'] = cleaned
        entry.pop('location', None)

    return merged


def parse_education(lines):
    """Parse education entries."""
    entries = []
    i = 0
    while i < len(lines):
        line = lines[i]
        if not line:
            i += 1
            continue

        if line.startswith('•') or line.startswith('-'):
            if entries:
                entries[-1].setdefault('details', []).append(line.lstrip('•-– '))
            i += 1
            continue

        date_match = DATE_RE.search(line)
        if date_match:
            dates = date_match.group(0)
            degree_text = line[:date_match.start()].strip()
            if entries and not entries[-1].get('degree'):
                entries[-1]['degree'] = degree_text
                entries[-1]['dates'] = dates
            else:
                entries.append({'school': '', 'degree': degree_text, 'dates': dates, 'details': []})
        else:
            # School + location line
            loc_match = re.search(r'\s{2,}(.+)$', line)
            school = line[:loc_match.start()].strip() if loc_match else line
            entries.append({'school': school, 'degree': '', 'dates': '', 'details': []})

        i += 1

    return entries


def parse_projects(lines):
    """Parse project entries: title line with tech stack, then bullets."""
    projects = []
    i = 0
    while i < len(lines):
        line = lines[i]
        if not line:
            i += 1
            continue

        if line.startswith('•') or line.startswith('-'):
            if projects:
                bullet = line.lstrip('•-– ')
                projects[-1]['highlights'].append(bullet)
            i += 1
            continue

        # Project title line: "Project Name |tech1, tech2"
        pipe_match = re.split(r'\s*\|\s*', line, maxsplit=1)
        name = pipe_match[0].strip()
        tech = pipe_match[1].strip() if len(pipe_match) > 1 else ''
        technologies = [t.strip() for t in re.split(r'[,]', tech) if t.strip()] if tech else []
        projects.append({'name': name, 'technologies': technologies, 'highlights': []})

        i += 1

    # Combine multi-line bullets
    for proj in projects:
        cleaned = []
        for h in proj['highlights']:
            if cleaned and not h[0].isupper():
                cleaned[-1] = cleaned[-1] + ' ' + h
            else:
                cleaned.append(h)
        proj['highlights'] = cleaned

    return projects


def parse_resume_text(text: str) -> dict:
    lines = [l for l in text.split('\n')]
    all_lines = [l.strip() for l in lines if l.strip()]

    # Name is the first line
    name = all_lines[0] if all_lines else ""

    # Extract email and phone from full text
    email_match = EMAIL_RE.search(text)
    phone_match = PHONE_RE.search(text)

    sections = identify_sections(all_lines[1:])  # skip name

    return {
        'name': name,
        'email': email_match.group() if email_match else '',
        'phone': phone_match.group() if phone_match else '',
        'summary': ' '.join(sections.get('summary', [])),
        'skills': parse_skills(sections.get('skills', [])),
        'experience': parse_experience(sections.get('experience', [])),
        'education': parse_education(sections.get('education', [])),
        'projects': parse_projects(sections.get('projects', [])),
        'raw_text': text,
    }


@app.post("/parse-resume")
async def parse_resume(file: UploadFile = File(...)):
    if file.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are accepted")

    contents = await file.read()
    reader = PdfReader(io.BytesIO(contents))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)

    if not text.strip():
        raise HTTPException(status_code=400, detail="Could not extract text from PDF")

    return parse_resume_text(text)
