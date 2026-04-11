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
DATE_RE = re.compile(
    r'((?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}|\d{4})'
    r'\s*[–\-—]\s*'
    r'((?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}|\d{4}|[Pp]resent)',
    re.IGNORECASE
)

SECTION_HEADINGS = {
    'education': ['education'],
    'experience': ['experience', 'work experience', 'work history', 'employment', 'professional experience'],
    'skills': ['skills', 'technical skills', 'technologies', 'competencies'],
    'projects': ['projects', 'personal projects', 'academic projects'],
    'summary': ['summary', 'objective', 'profile', 'about'],
}


def merge_continuation_lines(lines):
    """Merge lines that are continuations of the previous line.
    A continuation line is one that:
    - Doesn't start with a bullet
    - Doesn't look like a section heading
    - Doesn't contain a date range
    - Doesn't contain a pipe (project title)
    - Starts with a lowercase letter or is short
    """
    merged = []
    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue

        is_bullet = stripped.startswith('•') or stripped.startswith('-')
        is_heading = stripped.lower().rstrip(':') in [kw for kws in SECTION_HEADINGS.values() for kw in kws]
        has_date = bool(DATE_RE.search(stripped))
        has_pipe = '|' in stripped

        # It's a continuation if it doesn't start any new structure
        is_continuation = (
            merged
            and not is_bullet
            and not is_heading
            and not has_date
            and not has_pipe
            and stripped[0].islower()
        )

        if is_continuation:
            merged[-1] = merged[-1] + ' ' + stripped
        else:
            merged.append(stripped)

    return merged


def identify_sections(lines):
    """Split lines into named sections based on headings."""
    sections = {}
    current_section = 'header'
    current_lines = []

    for line in lines:
        lower = line.lower().rstrip(':')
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
            current_lines.append(line)

    sections[current_section] = current_lines
    return sections


def parse_skills(lines):
    """Parse skills, stripping category labels like 'Languages :'."""
    skills = {}
    for line in lines:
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
    """Parse experience: company/location line, then role+dates line, then bullets."""
    entries = []
    current = None

    for line in lines:
        is_bullet = line.startswith('•') or (line.startswith('-') and not DATE_RE.search(line))

        if is_bullet:
            if current:
                current['highlights'].append(line.lstrip('•-– '))
            continue

        date_match = DATE_RE.search(line)
        if date_match:
            # Role/title line with dates
            dates = date_match.group(0)
            role_text = line[:date_match.start()].strip().rstrip('—-–').strip()
            # Split "Title — Tech Stack"
            parts = re.split(r'\s*—\s*', role_text, maxsplit=1)
            title = parts[0].strip()

            if current and not current['title']:
                # Previous entry was a company header
                current['title'] = title
                current['dates'] = dates
            else:
                company = current['company'] if current and not current['title'] else ''
                current = {
                    'title': title,
                    'company': company,
                    'dates': dates,
                    'highlights': [],
                }
                entries.append(current)
        else:
            # Company/location line (no dates, no bullet)
            current = {
                'title': '',
                'company': line,
                'dates': '',
                'highlights': [],
            }
            entries.append(current)

    # Merge company headers with their role entries
    merged = []
    for entry in entries:
        if merged and not merged[-1]['title'] and entry['title']:
            entry['company'] = merged[-1]['company']
            merged[-1] = entry
        elif entry['title'] or entry['highlights']:
            merged.append(entry)
        else:
            merged.append(entry)

    # Remove entries with no title and no highlights (orphan company lines)
    merged = [e for e in merged if e['title'] or e['highlights']]

    return merged


def parse_education(lines):
    """Parse education entries."""
    entries = []
    current = None

    for line in lines:
        is_bullet = line.startswith('•') or line.startswith('-')

        if is_bullet:
            if current:
                current.setdefault('details', []).append(line.lstrip('•-– '))
            continue

        date_match = DATE_RE.search(line)
        if date_match:
            dates = date_match.group(0)
            degree_text = line[:date_match.start()].strip()
            if current and not current['degree']:
                current['degree'] = degree_text
                current['dates'] = dates
            else:
                current = {'school': '', 'degree': degree_text, 'dates': dates, 'details': []}
                entries.append(current)
        else:
            current = {'school': line, 'degree': '', 'dates': '', 'details': []}
            entries.append(current)

    # Merge school headers with degree entries
    merged = []
    for entry in entries:
        if merged and not merged[-1]['degree'] and entry['degree']:
            entry['school'] = merged[-1]['school']
            merged[-1] = entry
        else:
            merged.append(entry)

    return merged


def parse_projects(lines):
    """Parse project entries: 'Name |tech1, tech2' then bullet highlights."""
    projects = []
    current = None

    for line in lines:
        is_bullet = line.startswith('•') or line.startswith('-')

        if is_bullet:
            if current:
                current['highlights'].append(line.lstrip('•-– '))
            continue

        # Project title: "Name |tech, tech, tech"
        if '|' in line:
            parts = re.split(r'\s*\|\s*', line, maxsplit=1)
            name = parts[0].strip()
            tech = parts[1].strip() if len(parts) > 1 else ''
            technologies = [t.strip() for t in tech.split(',') if t.strip()]
            current = {'name': name, 'technologies': technologies, 'highlights': []}
            projects.append(current)
        else:
            # Non-bullet, non-pipe line — treat as a new project without tech
            current = {'name': line, 'technologies': [], 'highlights': []}
            projects.append(current)

    # Remove projects with no highlights and no tech (likely orphan lines)
    projects = [p for p in projects if p['highlights'] or p['technologies']]

    return projects


def parse_resume_text(text: str) -> dict:
    raw_lines = [l.strip() for l in text.split('\n') if l.strip()]

    # Name is the first line
    name = raw_lines[0] if raw_lines else ""

    # Merge continuation lines before parsing
    lines = merge_continuation_lines(raw_lines[1:])

    # Extract contact info from full text
    email_match = EMAIL_RE.search(text)
    phone_match = PHONE_RE.search(text)

    sections = identify_sections(lines)

    return {
        'name': name,
        'email': email_match.group() if email_match else '',
        'phone': phone_match.group() if phone_match else '',
        'summary': ' '.join(sections.get('summary', [])),
        'skills': parse_skills(sections.get('skills', [])),
        'experience': parse_experience(sections.get('experience', [])),
        'education': parse_education(sections.get('education', [])),
        'projects': parse_projects(sections.get('projects', [])),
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
