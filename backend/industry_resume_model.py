from __future__ import annotations

import json
import math
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np


MODEL_DIR = Path(__file__).resolve().parent / 'data' / 'models'
INDUSTRY_MODEL_WEIGHTS_PATH = MODEL_DIR / 'industry_logreg_model.npz'
INDUSTRY_MODEL_METADATA_PATH = MODEL_DIR / 'industry_logreg_metadata.json'

DEFAULT_MODEL_VERSION = 'industry-logreg-v1'

ALL_INDUSTRIES = [
    'Technology',
    'Computer Science & Software',
    'Electrical & Computer Engineering',
    'Mechanical & Industrial Engineering',
    'Civil & Structural Engineering',
    'Finance',
    'Defense & Aerospace',
    'Consulting',
    'Healthcare',
    'Biotech & Pharma',
    'Materials & Chemical Engineering',
    'Energy',
    'Startups',
    'E-Commerce & Retail',
    'Gaming & Entertainment',
    'Education & Research',
    'Government & Public Sector',
]

INDUSTRY_SIGNAL_PATTERNS: dict[str, dict[str, str]] = {
    'Technology': {
        'title_developer': r'\bdeveloper\b',
        'title_engineer': r'\bengineer\b',
        'title_architect': r'\barchitect\b',
        'title_devops': r'\bdevops\b',
        'title_fullstack': r'\bfull[ -]?stack\b',
        'title_frontend': r'\bfront[ -]?end\b|\bui\b|\bux\b',
        'title_backend': r'\bback[ -]?end\b',
        'skill_python': r'\bpython\b',
        'skill_java': r'\bjava\b',
        'skill_javascript': r'\bjavascript\b|\btypescript\b',
        'skill_react': r'\breact\b|\bangular\b|\bvue\b',
        'skill_sql': r'\bsql\b',
        'skill_aws': r'\baws\b|\bazure\b|\bgcp\b',
        'skill_cloud': r'\bcloud\b|\bkubernetes\b|\bdocker\b',
        'skill_api': r'\bapi\b|\brest\b|\bgraphql\b',
        'skill_devops': r'\bci/?cd\b|\bterraform\b|\bjenkins\b',
        'skill_git': r'\bgit\b|\bgithub\b',
        'skill_ml': r'\bmachine learning\b|\bdeep learning\b|\btensorflow\b|\bpytorch\b',
        'degree_cs': r'\bcomputer science\b|\bsoftware engineering\b|\binformation technology\b',
    },
    'Computer Science & Software': {
        'title_developer': r'\bdeveloper\b|\bsoftware\b',
        'title_fullstack': r'\bfull[ -]?stack\b',
        'title_frontend': r'\bfront[ -]?end\b|\bui\b|\bux\b',
        'title_backend': r'\bback[ -]?end\b',
        'title_devops': r'\bdevops\b|\bsre\b',
        'title_data_sci': r'\bdata scientist\b|\bdata engineer\b',
        'skill_python': r'\bpython\b',
        'skill_java': r'\bjava\b',
        'skill_javascript': r'\bjavascript\b|\btypescript\b',
        'skill_react': r'\breact\b|\bangular\b|\bvue\b|\bnext\.?js\b',
        'skill_sql': r'\bsql\b|\bpostgres\b|\bmysql\b|\bmongo\b',
        'skill_aws': r'\baws\b|\bazure\b|\bgcp\b',
        'skill_cloud': r'\bcloud\b|\bkubernetes\b|\bdocker\b',
        'skill_api': r'\bapi\b|\brest\b|\bgraphql\b',
        'skill_git': r'\bgit\b|\bgithub\b',
        'skill_ml': r'\bmachine learning\b|\bdeep learning\b|\btensorflow\b|\bpytorch\b',
        'skill_web': r'\bhtml\b|\bcss\b|\bnode\b|\bdjango\b|\bflask\b|\bspring\b',
        'degree_cs': r'\bcomputer science\b|\bsoftware engineering\b|\binformation technology\b|\bdata science\b',
    },
    'Electrical & Computer Engineering': {
        'title_ee': r'\belectrical engineer\b|\bhardware engineer\b|\bfirmware\b',
        'title_embedded': r'\bembedded\b',
        'title_fpga': r'\bfpga\b|\basic\b',
        'title_rf': r'\brf engineer\b|\bsignal\b',
        'title_verification': r'\bverification\b|\bvalidation\b',
        'skill_vhdl': r'\bvhdl\b|\bverilog\b|\bsystemverilog\b',
        'skill_fpga': r'\bfpga\b|\bxilinx\b|\baltera\b|\bvivado\b|\bquartus\b',
        'skill_pcb': r'\bpcb\b|\baltium\b|\bkicad\b|\beagle\b|\borcad\b',
        'skill_embedded': r'\bmicrocontroller\b|\barm\b|\brtos\b|\bfirmware\b|\bbare[ -]?metal\b',
        'skill_protocols': r'\bi2c\b|\bspi\b|\buart\b|\bcan\b|\bpcie\b|\busb\b',
        'skill_matlab': r'\bmatlab\b|\bsimulink\b',
        'skill_cadence': r'\bcadence\b|\bsynopsys\b|\beda\b',
        'skill_circuits': r'\bcircuit\b|\bschematic\b|\boscilloscope\b|\bpower supply\b|\banalog\b',
        'skill_cpp_c': r'\bc\+\+\b|\bc language\b|\bc programming\b',
        'degree_ee': r'\belectrical engineering\b|\bcomputer engineering\b|\belectronics\b',
    },
    'Mechanical & Industrial Engineering': {
        'title_me': r'\bmechanical engineer\b|\bdesign engineer\b',
        'title_manufacturing': r'\bmanufacturing\b|\bindustrial engineer\b',
        'title_quality': r'\bquality engineer\b|\bquality assurance\b',
        'skill_cad': r'\bsolidworks\b|\bcatia\b|\bautocad\b|\bnx\b|\bcreo\b|\binventor\b',
        'skill_fea': r'\bfea\b|\bansys\b|\babaqus\b|\bcomsol\b|\bcfd\b',
        'skill_gdt': r'\bgd&t\b|\btolerance\b|\bdimensioning\b',
        'skill_manufacturing': r'\bcnc\b|\binjection molding\b|\b3d print\b|\bprototyp\b',
        'skill_lean': r'\blean\b|\bsix sigma\b|\bkaizen\b|\b5s\b',
        'skill_thermal': r'\bthermal\b|\bheat transfer\b|\bfluid\b|\bthermodynamic\b',
        'skill_materials': r'\bsteel\b|\baluminum\b|\bcomposit\b|\bpolymer\b',
        'degree_me': r'\bmechanical engineering\b|\bindustrial engineering\b|\bmanufacturing\b',
    },
    'Civil & Structural Engineering': {
        'title_civil': r'\bcivil engineer\b|\bstructural engineer\b',
        'title_geotech': r'\bgeotechnical\b|\btransportation engineer\b',
        'title_construction': r'\bconstruction\b|\bsite engineer\b|\bproject engineer\b',
        'skill_autocad': r'\bautocad\b|\brevit\b|\bnavisworks\b|\bbim\b',
        'skill_analysis': r'\bsap2000\b|\betabs\b|\bstaad\b|\brisa\b',
        'skill_codes': r'\baci\b|\baisc\b|\basce\b|\bibc\b',
        'skill_survey': r'\bsurveying\b|\bgps\b|\bgis\b',
        'skill_geotech': r'\bsoil\b|\bfoundation\b|\bretaining wall\b|\bpile\b',
        'skill_concrete': r'\bconcrete\b|\bsteel design\b|\breinforcement\b|\bformwork\b',
        'skill_pe': r'\bpe license\b|\bfe exam\b|\beit\b|\bleed\b',
        'degree_civil': r'\bcivil engineering\b|\bstructural engineering\b|\bconstruction management\b',
    },
    'Finance': {
        'title_analyst': r'\bfinancial analyst\b|\binvestment analyst\b|\brisk analyst\b',
        'title_banker': r'\binvestment bank\b|\bbanker\b',
        'title_trader': r'\btrader\b|\btrading\b',
        'title_quant': r'\bquant\b|\bquantitative\b',
        'title_actuary': r'\bactuar\b',
        'skill_excel': r'\bexcel\b|\bvba\b',
        'skill_bloomberg': r'\bbloomberg\b|\bfactset\b|\breuters\b',
        'skill_modeling': r'\bfinancial model\b|\bvaluation\b|\bdcf\b',
        'skill_risk': r'\brisk\b|\bcompliance\b|\bregulat\b',
        'skill_portfolio': r'\bportfolio\b|\basset\b|\bequit\b',
        'cert_cfa': r'\bcfa\b|\bfrm\b|\bseries [0-9]\b',
        'degree_finance': r'\bfinance\b|\beconomics\b|\baccounting\b|\bmba\b',
        'firm_finance': r'\bgoldman\b|\bjp ?morgan\b|\bmorgan stanley\b|\bcitadel\b|\bjane street\b',
    },
    'Defense & Aerospace': {
        'title_systems': r'\bsystems engineer\b',
        'title_aerospace': r'\baerospace\b|\bavionics\b',
        'title_embedded': r'\bembedded\b',
        'skill_clearance': r'\bclearance\b|\bsecret\b|\btop secret\b|\bts/sci\b',
        'skill_matlab': r'\bmatlab\b|\bsimulink\b',
        'skill_systems': r'\bsystems engineering\b|\brequirements\b|\bv&v\b',
        'skill_cpp': r'\bc\+\+\b|\bc language\b|\bada\b',
        'skill_signals': r'\bsignal processing\b|\bradar\b|\bsonar\b',
        'skill_controls': r'\bcontrol systems\b|\bflight\b|\bguidance\b',
        'firm_defense': r'\blockheed\b|\braytheon\b|\bnorthrop\b|\bboeing\b|\bgeneral dynamics\b|\bbae\b|\bl3harris\b',
        'degree_aero': r'\baerospace\b|\bmechanical engineering\b|\belectrical engineering\b',
        'skill_milstd': r'\bmil-std\b|\bitar\b|\bdo-178\b',
    },
    'Consulting': {
        'title_consultant': r'\bconsultant\b|\bconsulting\b',
        'title_strategy': r'\bstrategy\b|\bstrategic\b',
        'skill_powerpoint': r'\bpowerpoint\b|\bpresentation\b',
        'skill_stakeholder': r'\bstakeholder\b|\bclient\b',
        'skill_analysis': r'\banalysis\b|\banalytics\b',
        'skill_operations': r'\boperations\b|\bprocess improvement\b',
        'firm_consulting': r'\bmckinsey\b|\bbcg\b|\bbain\b|\bdeloitte\b|\baccenture\b|\bpwc\b|\bey\b|\bkpmg\b',
        'degree_mba': r'\bmba\b|\bbusiness administration\b',
    },
    'Healthcare': {
        'title_nurse': r'\bnurse\b|\bnursing\b|\brn\b|\blpn\b',
        'title_physician': r'\bphysician\b|\bdoctor\b|\bmd\b|\bm\.d\b',
        'title_therapist': r'\btherapist\b|\bphysical therapy\b|\boccupational therapy\b',
        'title_pharmacist': r'\bpharmacist\b|\bpharmacy\b',
        'skill_patient': r'\bpatient care\b|\bpatient\b',
        'skill_clinical': r'\bclinical\b|\btriage\b',
        'skill_ehr': r'\behr\b|\bepic\b|\bcerner\b|\bmeditech\b',
        'skill_hipaa': r'\bhipaa\b|\bcompliance\b',
        'cert_medical': r'\bbls\b|\bacls\b|\bboard certified\b',
        'degree_medical': r'\bmedic\b|\bnursing\b|\bpharmac\b|\bhealth\b',
        'firm_healthcare': r'\bhospital\b|\bclinic\b|\bkaiser\b|\bunitedhealth\b|\bcvs health\b',
    },
    'Biotech & Pharma': {
        'title_researcher': r'\bresearch(?:er)?\b|\bscientist\b',
        'title_lab': r'\blab\b|\blaboratory\b',
        'skill_pcr': r'\bpcr\b|\bcrispr\b|\bhplc\b|\bflow cytometry\b',
        'skill_gxp': r'\bgmp\b|\bglp\b|\bgcp\b|\bfda\b',
        'skill_bio': r'\bbioinformatics\b|\bbiochemist\b|\bmolecular\b|\bgenomics\b',
        'skill_assay': r'\bassay\b|\bvalidation\b|\bregulatory\b',
        'skill_stats': r'\bbiostatistic\b|\bsas\b|\br programming\b',
        'degree_bio': r'\bbiology\b|\bbiochem\b|\bpharmac\b|\bmolecular\b|\bmicrobio\b',
        'firm_biotech': r'\bpfizer\b|\bmoderna\b|\bgenentech\b|\bamgen\b|\bgilead\b|\babbvie\b|\billumina\b',
    },
    'Materials & Chemical Engineering': {
        'title_chemical': r'\bchemical engineer\b|\bchemist\b',
        'title_materials': r'\bmaterials\b|\bpolymer\b',
        'title_process': r'\bprocess engineer\b',
        'skill_scaleup': r'\bscale[ -]?up\b|\bpilot\b|\bmanufacturing\b',
        'skill_formulation': r'\bformulation\b|\banalytical\b',
        'skill_safety': r'\bosha\b|\bepa\b|\biso 14001\b',
        'skill_simulation': r'\baspen\b|\bcomsol\b',
        'degree_cheme': r'\bchemical engineering\b|\bchemistry\b|\bmaterials science\b',
        'firm_cheme': r'\bdow\b|\bbasf\b|\b3m\b|\bdupont\b|\bcorning\b',
    },
    'Energy': {
        'title_energy': r'\benergy\b|\bpetroleum\b|\bsolar\b|\bnuclear\b',
        'title_environmental': r'\benvironmental\b|\bsustainab\b',
        'skill_power': r'\bpower systems\b|\bgrid\b|\brenewable\b',
        'skill_nerc': r'\bnerc\b|\bferc\b|\bnrc\b',
        'skill_geo': r'\bgeolog\b|\breservoir\b|\bdrilling\b',
        'skill_pe': r'\bpe license\b|\bprofessional engineer\b',
        'degree_energy': r'\bpetroleum\b|\benvironmental\b|\belectrical engineering\b',
        'firm_energy': r'\bexxon\b|\bchevron\b|\bshell\b|\bbp\b|\bnextera\b|\btesla energy\b',
    },
    'Startups': {
        'title_founding': r'\bfounding\b|\bco-?found\b',
        'title_product': r'\bproduct engineer\b|\bproduct manager\b',
        'skill_shipping': r'\bshipping\b|\b0 to 1\b|\blaunch\b',
        'skill_growth': r'\bgrowth\b|\biteration\b|\bexperimentation\b',
        'skill_fullstack': r'\bfull[ -]?stack\b|\bnode\b|\breact\b|\bpython\b',
        'firm_startup': r'\bstripe\b|\bfigma\b|\bnotion\b|\bvercel\b|\bretool\b|\banthropic\b|\bopenai\b',
    },
    'E-Commerce & Retail': {
        'title_ecommerce': r'\be-?commerce\b|\bretail\b|\bmerchandis\b',
        'title_supply': r'\bsupply chain\b|\blogistics\b|\binventory\b',
        'skill_conversion': r'\bconversion\b|\ba/b test\b|\bseo\b',
        'skill_analytics': r'\banalytics\b|\bgoogle analytics\b',
        'skill_platform': r'\bshopify\b|\bmagento\b|\bsalesforce commerce\b',
        'firm_ecommerce': r'\bshopify\b|\bwalmart\b|\btarget\b|\binstacart\b|\bdoordash\b|\buber\b|\bairbnb\b',
    },
    'Gaming & Entertainment': {
        'title_game': r'\bgame\b|\bgaming\b|\bgameplay\b',
        'title_graphics': r'\bgraphics\b|\b3d\b|\brendering\b',
        'skill_engine': r'\bunity\b|\bunreal\b',
        'skill_graphics': r'\bopengl\b|\bvulkan\b|\bdirectx\b|\bshader\b',
        'skill_audio': r'\baudio\b|\bsound design\b',
        'firm_gaming': r'\briot\b|\bepic games\b|\broblox\b|\bea\b|\bactivision\b|\bvalve\b|\bspotify\b',
    },
    'Education & Research': {
        'title_professor': r'\bprofessor\b|\bfaculty\b|\bpostdoc\b',
        'title_teacher': r'\bteacher\b|\bteaching\b|\binstructor\b',
        'title_research': r'\bresearch\b|\bscientist\b',
        'skill_publication': r'\bpublication\b|\bjournal\b|\bcitation\b|\bpeer.?review\b',
        'skill_grant': r'\bgrant\b|\bnsf\b|\bnih\b|\bfunding\b',
        'skill_curriculum': r'\bcurriculum\b|\bpedagog\b|\bmentoring\b',
        'degree_phd': r'\bph\.?d\b|\bdoctorate\b|\bpostdoc\b',
        'firm_edu': r'\buniversity\b|\bcollege\b|\bcoursera\b|\bkhan academy\b|\bduolingo\b',
    },
    'Government & Public Sector': {
        'title_policy': r'\bpolicy\b|\bintelligence\b|\bgovernment\b',
        'title_federal': r'\bfederal\b|\bcivil servant\b|\bgs-?\d+\b',
        'skill_clearance': r'\bclearance\b|\bsecret\b|\bts/sci\b',
        'skill_compliance': r'\bcompliance\b|\bregulat\b|\baudit\b',
        'skill_cyber': r'\bcybersecurity\b|\bsiem\b|\bsecurity\b',
        'skill_pmp': r'\bpmp\b|\bcissp\b|\bsecurity\+\b',
        'firm_gov': r'\bnsa\b|\bfbi\b|\bcia\b|\bdoe\b|\bepa\b|\bfda\b|\bcdc\b|\bdarpa\b|\bsandia\b',
    },
}

# Collect all unique feature names across all industries
_ALL_SIGNAL_NAMES: list[str] = []
_SEEN_SIGNALS: set[str] = set()
for _industry, _patterns in INDUSTRY_SIGNAL_PATTERNS.items():
    for _name in _patterns:
        prefixed = f'{_industry}::{_name}'
        if prefixed not in _SEEN_SIGNALS:
            _SEEN_SIGNALS.add(prefixed)
            _ALL_SIGNAL_NAMES.append(prefixed)

SHARED_FEATURES = [
    'has_email',
    'has_phone',
    'has_linkedin',
    'log_skill_count',
    'log_ability_count',
    'experience_count',
    'education_count',
    'experience_years',
]

FEATURE_NAMES = SHARED_FEATURES + _ALL_SIGNAL_NAMES
FEATURE_INDEX = {name: index for index, name in enumerate(FEATURE_NAMES)}


def normalize_text(value: str) -> str:
    lowered = str(value or '').lower()
    lowered = re.sub(r'[^a-z0-9+#./ -]+', ' ', lowered)
    return re.sub(r'\s+', ' ', lowered).strip()


@lru_cache(maxsize=1)
def compiled_industry_patterns() -> dict[str, list[tuple[str, re.Pattern[str]]]]:
    result = {}
    for industry, patterns in INDUSTRY_SIGNAL_PATTERNS.items():
        compiled = []
        for name, pattern in patterns.items():
            prefixed = f'{industry}::{name}'
            compiled.append((prefixed, re.compile(pattern, re.IGNORECASE)))
        result[industry] = compiled
    return result


def empty_feature_row() -> np.ndarray:
    return np.zeros(len(FEATURE_NAMES), dtype=np.float32)


def apply_text_signals(row: np.ndarray, text: str) -> None:
    normalized = normalize_text(text)
    if not normalized:
        return
    for industry, patterns in compiled_industry_patterns().items():
        for prefixed_name, pattern in patterns:
            if pattern.search(normalized):
                row[FEATURE_INDEX[prefixed_name]] += 1.0


def apply_shared_features(
    row: np.ndarray,
    *,
    has_email: bool,
    has_phone: bool,
    has_linkedin: bool,
    skill_count: int,
    ability_count: int,
    experience_count: int,
    education_count: int,
    experience_years: float,
) -> None:
    row[FEATURE_INDEX['has_email']] = 1.0 if has_email else 0.0
    row[FEATURE_INDEX['has_phone']] = 1.0 if has_phone else 0.0
    row[FEATURE_INDEX['has_linkedin']] = 1.0 if has_linkedin else 0.0
    row[FEATURE_INDEX['log_skill_count']] = math.log1p(max(skill_count, 0))
    row[FEATURE_INDEX['log_ability_count']] = math.log1p(max(ability_count, 0))
    row[FEATURE_INDEX['experience_count']] = float(max(experience_count, 0))
    row[FEATURE_INDEX['education_count']] = float(max(education_count, 0))
    row[FEATURE_INDEX['experience_years']] = max(float(experience_years), 0.0)


def infer_industry_label(row: np.ndarray) -> str | None:
    scores: dict[str, float] = {}
    for industry, patterns in INDUSTRY_SIGNAL_PATTERNS.items():
        total = 0.0
        for name in patterns:
            prefixed = f'{industry}::{name}'
            idx = FEATURE_INDEX.get(prefixed)
            if idx is not None:
                total += row[idx]
        scores[industry] = total

    best_industry = max(scores, key=scores.get)
    best_score = scores[best_industry]

    if best_score < 2.0:
        return None

    second_best = max(
        (score for ind, score in scores.items() if ind != best_industry),
        default=0.0,
    )
    if best_score < second_best + 0.5:
        return None

    return best_industry


def sigmoid(values: np.ndarray) -> np.ndarray:
    clipped = np.clip(values, -30.0, 30.0)
    return 1.0 / (1.0 + np.exp(-clipped))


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
                skills.extend(str(v).strip() for v in values if str(v).strip())
    elif isinstance(raw_skills, list):
        skills.extend(str(v).strip() for v in raw_skills if str(v).strip())

    abilities = []
    experience_entries = resume_json.get('experience') or []
    for entry in experience_entries:
        if not isinstance(entry, dict):
            continue
        apply_text_signals(row, entry.get('title') or '')
        apply_text_signals(row, entry.get('company') or '')
        highlights = entry.get('highlights') or []
        if isinstance(highlights, list):
            for h in highlights:
                if str(h).strip():
                    abilities.append(str(h).strip())

    project_entries = resume_json.get('projects') or []
    for entry in project_entries:
        if not isinstance(entry, dict):
            continue
        apply_text_signals(row, entry.get('name') or '')
        tech_values = entry.get('technologies') or []
        if isinstance(tech_values, list):
            for t in tech_values:
                if str(t).strip():
                    skills.append(str(t).strip())
        highlights = entry.get('highlights') or []
        if isinstance(highlights, list):
            for h in highlights:
                if str(h).strip():
                    abilities.append(str(h).strip())

    education_entries = resume_json.get('education') or []
    for entry in education_entries:
        if not isinstance(entry, dict):
            continue
        for value in (entry.get('school'), entry.get('degree')):
            if str(value or '').strip():
                apply_text_signals(row, str(value).strip())
        details = entry.get('details') or []
        if isinstance(details, list):
            for d in details:
                if str(d).strip():
                    abilities.append(str(d).strip())

    summary = str(resume_json.get('summary') or '').strip()
    if summary:
        apply_text_signals(row, summary)
        abilities.append(summary)

    for skill in skills:
        apply_text_signals(row, skill)
    for ability in abilities:
        apply_text_signals(row, ability)

    experience_years = _estimate_experience_years(experience_entries)

    apply_shared_features(
        row,
        has_email=bool(email),
        has_phone=bool(phone),
        has_linkedin=bool(linkedin),
        skill_count=len(skills),
        ability_count=len(abilities),
        experience_count=len([e for e in experience_entries if isinstance(e, dict)]),
        education_count=len([e for e in education_entries if isinstance(e, dict)]),
        experience_years=experience_years,
    )
    return row


def _estimate_experience_years(experience_entries: list[Any]) -> float:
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
        end_str = match.group(2)
        end_year = 2026 if end_str.lower() == 'present' else int(end_str)
        total_months += max((end_year - start) * 12, 0)
    return round(total_months / 12.0, 2)


@lru_cache(maxsize=1)
def load_industry_model() -> dict[str, Any] | None:
    if not INDUSTRY_MODEL_WEIGHTS_PATH.exists() or not INDUSTRY_MODEL_METADATA_PATH.exists():
        return None

    data = np.load(INDUSTRY_MODEL_WEIGHTS_PATH)
    metadata = json.loads(INDUSTRY_MODEL_METADATA_PATH.read_text())

    return {
        'industries': metadata['industries'],
        'weights': {
            industry: data[f'weights_{i}'].astype(np.float32)
            for i, industry in enumerate(metadata['industries'])
        },
        'biases': {
            industry: float(data[f'bias_{i}'][0])
            for i, industry in enumerate(metadata['industries'])
        },
        'mean': data['mean'].astype(np.float32),
        'scale': data['scale'].astype(np.float32),
        'version': metadata.get('version', DEFAULT_MODEL_VERSION),
        'metrics': metadata.get('metrics', {}),
    }


def predict_industry_fit(resume_json: dict[str, Any] | None) -> dict[str, Any] | None:
    if not isinstance(resume_json, dict) or not resume_json:
        return None

    model = load_industry_model()
    if not model:
        return None

    row = extract_row_from_resume_json(resume_json).astype(np.float32)
    scaled = (row - model['mean']) / model['scale']

    scores: dict[str, float] = {}
    for industry in model['industries']:
        logit = float(scaled @ model['weights'][industry] + model['biases'][industry])
        scores[industry] = float(sigmoid(np.array([logit]))[0])

    ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)
    top_industry = ranked[0][0]
    top_prob = ranked[0][1]

    per_industry_scores = {}
    for industry, prob in ranked:
        per_industry_scores[industry] = {
            'probability': round(prob, 4),
            'score': round(prob * 100),
        }

    top_signals = _extract_top_signals(row, scaled, model, top_industry)

    return {
        'predicted_industry': top_industry,
        'confidence': round(top_prob, 4),
        'model': model['version'],
        'rankings': [{'industry': ind, 'score': round(prob * 100)} for ind, prob in ranked],
        'per_industry': per_industry_scores,
        'topSignals': top_signals,
        'metrics': model.get('metrics', {}),
    }


def predict_single_industry_fit(
    resume_json: dict[str, Any] | None,
    industry: str,
) -> dict[str, Any] | None:
    if not isinstance(resume_json, dict) or not resume_json:
        return None

    model = load_industry_model()
    if not model:
        return None

    if industry not in model['weights']:
        return None

    row = extract_row_from_resume_json(resume_json).astype(np.float32)
    scaled = (row - model['mean']) / model['scale']

    logit = float(scaled @ model['weights'][industry] + model['biases'][industry])
    prob = float(sigmoid(np.array([logit]))[0])
    top_signals = _extract_top_signals(row, scaled, model, industry)

    return {
        'industry': industry,
        'model': model['version'],
        'probability': round(prob, 4),
        'score': round(prob * 100),
        'topSignals': top_signals,
    }


def _extract_top_signals(
    row: np.ndarray,
    scaled: np.ndarray,
    model: dict[str, Any],
    industry: str,
) -> list[str]:
    weights = model['weights'][industry]
    contributions = []
    for idx, value in enumerate(row):
        if value <= 0:
            continue
        contribution = float(scaled[idx] * weights[idx])
        if contribution <= 0:
            continue
        feature_name = FEATURE_NAMES[idx] if idx < len(FEATURE_NAMES) else f'feature_{idx}'
        display_name = feature_name.split('::')[-1] if '::' in feature_name else feature_name
        contributions.append((display_name, contribution))
    contributions.sort(key=lambda x: x[1], reverse=True)
    return [name for name, _ in contributions[:5]]
