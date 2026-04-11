from __future__ import annotations

import json
import math
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np


MODEL_DIR = Path(__file__).resolve().parent / 'data' / 'models'
MODEL_WEIGHTS_PATH = MODEL_DIR / 'technology_logreg_model.npz'
MODEL_METADATA_PATH = MODEL_DIR / 'technology_logreg_metadata.json'
BENCHMARK_OUTPUT_PATH = Path(__file__).resolve().parent / 'data' / 'resume_benchmarks.jsonl'

DEFAULT_MODEL_VERSION = 'technology-logreg-v1'

CORE_SIGNAL_PATTERNS = {
    'title_developer': r'\bdeveloper\b',
    'title_engineer': r'\bengineer\b',
    'title_administrator': r'\badministrator\b',
    'title_analyst': r'\banalyst\b',
    'title_architect': r'\barchitect\b',
    'title_devops': r'\bdevops\b',
    'title_security': r'\bsecurity\b|\bcybersecurity\b',
    'title_network': r'\bnetwork\b',
    'title_database': r'\bdatabase\b|\bdba\b',
    'title_web': r'\bweb\b',
    'title_frontend': r'\bfront[ -]?end\b|\bui\b|\bux\b',
    'title_backend': r'\bback[ -]?end\b',
    'title_fullstack': r'\bfull[ -]?stack\b',
    'title_data': r'\bdata\b',
    'title_machine_learning': r'\bmachine learning\b|\bml\b|\bai\b',
    'skill_python': r'\bpython\b',
    'skill_java': r'\bjava\b',
    'skill_javascript': r'\bjavascript\b',
    'skill_typescript': r'\btypescript\b',
    'skill_react': r'\breact\b',
    'skill_node': r'\bnode(?:\.js)?\b',
    'skill_sql': r'\bsql\b',
    'skill_database': r'\bdatabase\b|\boracle\b|\bmysql\b|\bpostgres(?:ql)?\b|\bmongo(?:db)?\b',
    'skill_aws': r'\baws\b|\bamazon web services\b',
    'skill_cloud': r'\bcloud\b',
    'skill_linux': r'\blinux\b',
    'skill_git': r'\bgit\b',
    'skill_html_css': r'\bhtml(?:5)?\b|\bcss(?:3)?\b',
    'skill_api': r'\bapi\b|\bapis\b|\brest\b|\bgraphql\b',
    'skill_devops': r'\bdocker\b|\bkubernetes\b|\bjenkins\b|\bci/?cd\b|\bterraform\b|\bansible\b',
    'skill_testing': r'\btesting\b|\bqa\b|\bjunit\b|\bpytest\b|\bselenium\b',
    'skill_security': r'\bsecurity\b|\bsiem\b|\biam\b',
    'skill_network': r'\bnetwork\b|\bfirewall\b|\brouter\b',
    'skill_data': r'\bdata\b|\betl\b|\bpipeline\b|\bspark\b|\bhadoop\b',
    'skill_ml_ai': r'\bmachine learning\b|\bdeep learning\b|\btensorflow\b|\bpytorch\b|\bscikit\b|\bai\b',
    'skill_mobile': r'\bandroid\b|\bios\b|\bswift\b|\bkotlin\b',
    'skill_c_cpp_csharp': r'\bc\+\+\b|\bc#\b|\bc language\b',
    'skill_php_ruby': r'\bphp\b|\bruby\b|\brails\b',
    'skill_django_flask': r'\bdjango\b|\bflask\b',
    'skill_spring': r'\bspring\b|\bspring boot\b|\bj2ee\b|\bhibernate\b',
    'skill_agile': r'\bagile\b|\bscrum\b|\bjira\b',
    'degree_computing': r'\bcomputer science\b|\binformation technology\b|\bsoftware engineering\b|\binformation systems\b|\bcomputer engineering\b|\bdata science\b',
}

NEGATIVE_SIGNAL_PATTERNS = {
    'nontech_healthcare': r'\bnurse\b|\bmedical\b|\bphlebotomist\b|\bpatient\b|\bclinical\b|\bpharmacy\b',
    'nontech_sales': r'\bsales\b|\baccount executive\b|\bbusiness development\b|\bretail\b',
    'nontech_education': r'\bteacher\b|\beducation\b|\bclassroom\b|\bprincipal\b|\btutor\b',
    'nontech_admin': r'\breceptionist\b|\badministrative assistant\b|\bsecretary\b|\boffice manager\b',
    'nontech_service': r'\bcustomer service\b|\bcashier\b|\bserver\b|\bwaitress\b|\bwaiter\b',
    'nontech_transport': r'\bdriver\b|\bdelivery\b|\bwarehouse\b|\blogistics\b',
    'nontech_legal': r'\battorney\b|\blawyer\b|\bparalegal\b|\blegal\b',
    'nontech_finance': r'\baccountant\b|\bbookkeeper\b|\bpayroll\b|\btax\b|\bauditor\b',
    'nontech_construction': r'\bconstruction\b|\bcarpenter\b|\belectrician\b|\bplumber\b',
}

FEATURE_NAMES = [
    'has_email',
    'has_phone',
    'has_linkedin',
    'log_skill_count',
    'log_ability_count',
    'experience_count',
    'education_count',
    'experience_years',
    'tech_signal_count',
    'nontech_signal_count',
    *CORE_SIGNAL_PATTERNS.keys(),
    *NEGATIVE_SIGNAL_PATTERNS.keys(),
]

FEATURE_INDEX = {name: index for index, name in enumerate(FEATURE_NAMES)}


def normalize_text(value: str) -> str:
    lowered = str(value or '').lower()
    lowered = re.sub(r'[^a-z0-9+#./ -]+', ' ', lowered)
    return re.sub(r'\s+', ' ', lowered).strip()


@lru_cache(maxsize=1)
def compiled_signal_patterns() -> dict[str, re.Pattern[str]]:
    return {
        name: re.compile(pattern, re.IGNORECASE)
        for name, pattern in {**CORE_SIGNAL_PATTERNS, **NEGATIVE_SIGNAL_PATTERNS}.items()
    }


def empty_feature_row() -> np.ndarray:
    return np.zeros(len(FEATURE_NAMES), dtype=np.float32)


def apply_contact_features(row: np.ndarray, *, has_email: bool, has_phone: bool, has_linkedin: bool) -> None:
    row[FEATURE_INDEX['has_email']] = 1.0 if has_email else 0.0
    row[FEATURE_INDEX['has_phone']] = 1.0 if has_phone else 0.0
    row[FEATURE_INDEX['has_linkedin']] = 1.0 if has_linkedin else 0.0


def apply_count_features(
    row: np.ndarray,
    *,
    skill_count: int,
    ability_count: int,
    experience_count: int,
    education_count: int,
    experience_years: float,
) -> None:
    row[FEATURE_INDEX['log_skill_count']] = math.log1p(max(skill_count, 0))
    row[FEATURE_INDEX['log_ability_count']] = math.log1p(max(ability_count, 0))
    row[FEATURE_INDEX['experience_count']] = float(max(experience_count, 0))
    row[FEATURE_INDEX['education_count']] = float(max(education_count, 0))
    row[FEATURE_INDEX['experience_years']] = max(float(experience_years), 0.0)


def apply_text_signal(row: np.ndarray, text: str) -> None:
    normalized = normalize_text(text)
    if not normalized:
        return

    for name, pattern in compiled_signal_patterns().items():
        if pattern.search(normalized):
            row[FEATURE_INDEX[name]] += 1.0
            if name in CORE_SIGNAL_PATTERNS:
                row[FEATURE_INDEX['tech_signal_count']] += 1.0
            else:
                row[FEATURE_INDEX['nontech_signal_count']] += 1.0


def infer_label_from_row(row: np.ndarray) -> int | None:
    positive_score = (
        row[FEATURE_INDEX['title_developer']] * 2.0
        + row[FEATURE_INDEX['title_engineer']] * 2.0
        + row[FEATURE_INDEX['title_administrator']] * 1.5
        + row[FEATURE_INDEX['title_data']] * 1.5
        + row[FEATURE_INDEX['skill_python']]
        + row[FEATURE_INDEX['skill_java']]
        + row[FEATURE_INDEX['skill_javascript']]
        + row[FEATURE_INDEX['skill_react']]
        + row[FEATURE_INDEX['skill_sql']]
        + row[FEATURE_INDEX['skill_database']]
        + row[FEATURE_INDEX['skill_aws']]
        + row[FEATURE_INDEX['skill_cloud']]
        + row[FEATURE_INDEX['skill_api']]
        + row[FEATURE_INDEX['skill_devops']]
        + row[FEATURE_INDEX['skill_data']]
        + row[FEATURE_INDEX['degree_computing']]
        + row[FEATURE_INDEX['tech_signal_count']] * 0.12
    )
    negative_score = (
        row[FEATURE_INDEX['nontech_healthcare']] * 2.0
        + row[FEATURE_INDEX['nontech_sales']] * 1.5
        + row[FEATURE_INDEX['nontech_education']] * 2.0
        + row[FEATURE_INDEX['nontech_admin']] * 1.5
        + row[FEATURE_INDEX['nontech_service']] * 1.5
        + row[FEATURE_INDEX['nontech_transport']] * 1.5
        + row[FEATURE_INDEX['nontech_legal']] * 1.5
        + row[FEATURE_INDEX['nontech_finance']] * 1.5
        + row[FEATURE_INDEX['nontech_construction']] * 1.5
        + row[FEATURE_INDEX['nontech_signal_count']] * 0.15
    )

    if positive_score >= 4.0 and positive_score >= negative_score + 1.0:
        return 1
    if negative_score >= 3.5 and positive_score <= 1.5:
        return 0
    return None


def extract_row_from_resume_json(resume_json: dict[str, Any]) -> np.ndarray:
    row = empty_feature_row()

    email = str(resume_json.get('email') or '').strip()
    phone = str(resume_json.get('phone') or '').strip()
    linkedin = ''

    skills = []
    raw_skills = resume_json.get('skills') or {}
    if isinstance(raw_skills, dict):
        for category, values in raw_skills.items():
            if str(category).strip():
                skills.append(str(category).strip())
            if isinstance(values, list):
                skills.extend(str(value).strip() for value in values if str(value).strip())
    elif isinstance(raw_skills, list):
        skills.extend(str(value).strip() for value in raw_skills if str(value).strip())

    abilities = []
    experience_entries = resume_json.get('experience') or []
    for entry in experience_entries:
        if not isinstance(entry, dict):
            continue
        apply_text_signal(row, entry.get('title') or '')
        apply_text_signal(row, entry.get('company') or '')
        highlights = entry.get('highlights') or []
        if isinstance(highlights, list):
            for highlight in highlights:
                if str(highlight).strip():
                    abilities.append(str(highlight).strip())

    project_entries = resume_json.get('projects') or []
    for entry in project_entries:
        if not isinstance(entry, dict):
            continue
        apply_text_signal(row, entry.get('name') or '')
        tech_values = entry.get('technologies') or []
        if isinstance(tech_values, list):
            for tech in tech_values:
                if str(tech).strip():
                    skills.append(str(tech).strip())
        highlights = entry.get('highlights') or []
        if isinstance(highlights, list):
            for highlight in highlights:
                if str(highlight).strip():
                    abilities.append(str(highlight).strip())

    education_entries = resume_json.get('education') or []
    for entry in education_entries:
        if not isinstance(entry, dict):
            continue
        for value in (entry.get('school'), entry.get('degree')):
            if str(value or '').strip():
                apply_text_signal(row, str(value).strip())
        details = entry.get('details') or []
        if isinstance(details, list):
            for detail in details:
                if str(detail).strip():
                    abilities.append(str(detail).strip())

    summary = str(resume_json.get('summary') or '').strip()
    if summary:
        apply_text_signal(row, summary)
        abilities.append(summary)

    for skill in skills:
        apply_text_signal(row, skill)
    for ability in abilities:
        apply_text_signal(row, ability)

    apply_contact_features(
        row,
        has_email=bool(email),
        has_phone=bool(phone),
        has_linkedin=bool(linkedin),
    )
    apply_count_features(
        row,
        skill_count=len(skills),
        ability_count=len(abilities),
        experience_count=len([entry for entry in experience_entries if isinstance(entry, dict)]),
        education_count=len([entry for entry in education_entries if isinstance(entry, dict)]),
        experience_years=estimate_experience_years_from_resume(experience_entries),
    )
    return row


def estimate_experience_years_from_resume(experience_entries: list[Any]) -> float:
    if not isinstance(experience_entries, list):
        return 0.0
    total_months = 0
    for entry in experience_entries:
        if not isinstance(entry, dict):
            continue
        dates = str(entry.get('dates') or '').strip()
        if not dates:
            continue
        match = re.search(r'(\d{4}).*?(\d{4}|present)', dates, re.IGNORECASE)
        if not match:
            continue
        start = int(match.group(1))
        end = match.group(2)
        end_year = 2026 if end.lower() == 'present' else int(end)
        total_months += max((end_year - start) * 12, 0)
    return round(total_months / 12.0, 2)


def sigmoid(values: np.ndarray) -> np.ndarray:
    clipped = np.clip(values, -30.0, 30.0)
    return 1.0 / (1.0 + np.exp(-clipped))


@lru_cache(maxsize=1)
def load_model_artifacts() -> dict[str, Any] | None:
    if not MODEL_WEIGHTS_PATH.exists() or not MODEL_METADATA_PATH.exists():
        return None

    weights_data = np.load(MODEL_WEIGHTS_PATH)
    metadata = json.loads(MODEL_METADATA_PATH.read_text())
    return {
        'weights': weights_data['weights'].astype(np.float32),
        'bias': float(weights_data['bias'][0]),
        'mean': weights_data['mean'].astype(np.float32),
        'scale': weights_data['scale'].astype(np.float32),
        'feature_names': metadata.get('feature_names') or FEATURE_NAMES,
        'version': metadata.get('version') or DEFAULT_MODEL_VERSION,
        'metrics': metadata.get('metrics') or {},
    }


def predict_technology_fit(resume_json: dict[str, Any] | None) -> dict[str, Any] | None:
    if not isinstance(resume_json, dict) or not resume_json:
        return None

    artifacts = load_model_artifacts()
    if not artifacts:
        return None

    row = extract_row_from_resume_json(resume_json).astype(np.float32)
    scaled = (row - artifacts['mean']) / artifacts['scale']
    probability = float(sigmoid(np.array([scaled @ artifacts['weights'] + artifacts['bias']], dtype=np.float32))[0])

    contributions = []
    for index, value in enumerate(row):
        if value <= 0:
            continue
        contribution = float(scaled[index] * artifacts['weights'][index])
        if contribution <= 0:
            continue
        contributions.append((artifacts['feature_names'][index], contribution))

    contributions.sort(key=lambda item: item[1], reverse=True)
    top_signals = [name for name, _ in contributions[:5]]

    return {
        'industry': 'Technology',
        'model': artifacts['version'],
        'probability': round(probability, 4),
        'score': round(probability * 100),
        'topSignals': top_signals,
        'metrics': artifacts['metrics'],
    }
