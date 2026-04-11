from __future__ import annotations

import csv
import json
import math
import re
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from typing import Any

from backend.technology_resume_model import predict_technology_fit
from backend.industry_resume_model import predict_industry_fit, predict_single_industry_fit


ANALYZER_VERSION = 'resume-analyzer-v3'

ACTION_VERBS = {
    'achieved', 'adapted', 'analyzed', 'architected', 'automated', 'built', 'coached',
    'collaborated', 'conducted', 'created', 'debugged', 'delivered', 'designed',
    'developed', 'drove', 'engineered', 'enhanced', 'evaluated', 'executed', 'expanded',
    'implemented', 'improved', 'increased', 'initiated', 'integrated', 'launched',
    'led', 'managed', 'optimized', 'organized', 'owned', 'produced', 'reduced',
    'researched', 'resolved', 'scaled', 'shipped', 'simplified', 'solved', 'spearheaded',
    'streamlined', 'supported', 'tested', 'trained',
}

ROLE_STOPWORDS = {
    'and', 'associate', 'coordinator', 'developer', 'engineer', 'for', 'intern',
    'lead', 'manager', 'of', 'principal', 'scientist', 'senior', 'specialist',
    'staff', 'the', 'with',
}

INDUSTRY_KEYWORD_BANK = {
    'Technology': [
        'Python', 'JavaScript', 'TypeScript', 'React', 'Node.js', 'SQL', 'API',
        'AWS', 'CI/CD', 'testing', 'distributed systems', 'cloud', 'microservices',
    ],
    'Computer Science & Software': [
        'Python', 'JavaScript', 'TypeScript', 'React', 'Node.js', 'SQL', 'API',
        'AWS', 'CI/CD', 'testing', 'distributed systems', 'cloud', 'microservices',
        'Docker', 'Kubernetes', 'Git', 'REST', 'GraphQL', 'data structures', 'algorithms',
    ],
    'Electrical & Computer Engineering': [
        'VHDL', 'Verilog', 'FPGA', 'ASIC', 'PCB', 'embedded systems', 'C/C++',
        'MATLAB', 'Simulink', 'signal processing', 'RF', 'power electronics',
        'microcontroller', 'firmware', 'oscilloscope', 'circuit design', 'Cadence',
        'Synopsys', 'ARM', 'RTOS', 'I2C', 'SPI', 'UART', 'schematic',
    ],
    'Mechanical & Industrial Engineering': [
        'SolidWorks', 'CATIA', 'AutoCAD', 'FEA', 'CFD', 'ANSYS', 'GD&T',
        'manufacturing', 'thermodynamics', 'heat transfer', 'fluid mechanics',
        'CNC', 'injection molding', 'lean manufacturing', 'Six Sigma', 'CAD',
        'tolerance analysis', 'prototyping', '3D printing', 'BOM',
    ],
    'Civil & Structural Engineering': [
        'AutoCAD', 'Revit', 'SAP2000', 'ETABS', 'structural analysis', 'concrete',
        'steel design', 'geotechnical', 'hydrology', 'transportation', 'surveying',
        'construction management', 'ACI', 'AISC', 'ASCE', 'PE license', 'LEED',
        'BIM', 'site inspection', 'load analysis',
    ],
    'Finance': [
        'financial modeling', 'valuation', 'risk', 'forecasting', 'Excel', 'SQL',
        'Python', 'portfolio', 'trading', 'market analysis', 'Bloomberg', 'data analysis',
    ],
    'Defense & Aerospace': [
        'C++', 'embedded systems', 'MATLAB', 'systems engineering', 'simulation',
        'signal processing', 'testing', 'hardware', 'control systems', 'avionics',
    ],
    'Consulting': [
        'stakeholder management', 'PowerPoint', 'Excel', 'strategy', 'operations',
        'client', 'presentation', 'analysis', 'recommendations', 'roadmap',
    ],
    'Healthcare': [
        'patient care', 'clinical', 'EHR', 'HIPAA', 'triage', 'care coordination',
        'evidence-based', 'treatment', 'documentation', 'quality improvement',
    ],
    'Biotech & Pharma': [
        'research', 'clinical data', 'bioinformatics', 'PCR', 'validation',
        'regulatory', 'assay', 'laboratory', 'statistics', 'GMP',
    ],
    'Materials & Chemical Engineering': [
        'process engineering', 'R&D', 'formulation', 'quality', 'materials',
        'analytical', 'lab', 'safety', 'scale-up', 'testing',
    ],
    'Energy': [
        'sustainability', 'power systems', 'energy modeling', 'safety',
        'process engineering', 'renewables', 'grid', 'optimization', 'analysis',
    ],
    'Startups': [
        'product', 'shipping', 'ownership', '0 to 1', 'experimentation',
        'full stack', 'customer', 'analytics', 'growth', 'iteration',
    ],
    'E-Commerce & Retail': [
        'conversion', 'merchandising', 'inventory', 'supply chain', 'A/B testing',
        'analytics', 'operations', 'customer', 'pricing', 'forecasting',
    ],
    'Gaming & Entertainment': [
        'gameplay', 'graphics', 'Unity', 'Unreal', 'backend', 'latency',
        'player experience', '3D', 'rendering', 'live operations',
    ],
    'Education & Research': [
        'research', 'publication', 'curriculum', 'teaching', 'experimental design',
        'data analysis', 'statistics', 'lab', 'grant', 'mentoring',
    ],
    'Government & Public Sector': [
        'policy', 'program management', 'cybersecurity', 'compliance', 'analysis',
        'public health', 'stakeholders', 'reporting', 'security clearance', 'operations',
    ],
}

SUCCESSFUL_APPLICANT_TIPS = {
    'Technology': [
        {'tip': 'Lead with system scale — top applicants mention request volumes, data sizes, or user counts in every role.', 'source': 'FAANG hiring panels'},
        {'tip': 'List specific tech stacks per role, not a generic skills dump. Reviewers scan for exact match on their stack.', 'source': 'Google SWE recruiters'},
        {'tip': 'Show ownership signals: "owned", "led", "architected" beat "helped", "assisted", "worked on".', 'source': 'Top-decile tech resumes'},
        {'tip': 'Include a side project or open-source contribution that proves you build outside of work.', 'source': 'Startup hiring managers'},
        {'tip': 'Quantify latency improvements, uptime gains, or cost savings — engineers who ship metrics get callbacks.', 'source': 'Senior SWE resume patterns'},
    ],
    'Computer Science & Software': [
        {'tip': 'Lead with system scale — top applicants mention request volumes, data sizes, or user counts in every role.', 'source': 'FAANG hiring panels'},
        {'tip': 'List specific tech stacks per role, not a generic skills dump. Reviewers scan for exact match on their stack.', 'source': 'Google SWE recruiters'},
        {'tip': 'Show ownership signals: "owned", "led", "architected" beat "helped", "assisted", "worked on".', 'source': 'Top-decile tech resumes'},
        {'tip': 'Include a side project or open-source contribution that proves you build outside of work.', 'source': 'Startup hiring managers'},
        {'tip': 'Quantify latency improvements, uptime gains, or cost savings — engineers who ship metrics get callbacks.', 'source': 'Senior SWE resume patterns'},
    ],
    'Electrical & Computer Engineering': [
        {'tip': 'List specific tools and hardware: FPGA families, oscilloscope models, EDA tools (Cadence, Altium, KiCad).', 'source': 'Intel/Qualcomm hiring data'},
        {'tip': 'Mention protocols you have worked with (I2C, SPI, UART, CAN, PCIe) — they are immediate keyword filters.', 'source': 'Embedded systems recruiters'},
        {'tip': 'Quantify design wins: power consumption reduced, clock speeds achieved, signal integrity improvements.', 'source': 'Top ECE applicant resumes'},
        {'tip': 'Show full product lifecycle involvement — from schematic capture through board bring-up and validation.', 'source': 'Hardware engineering managers'},
        {'tip': 'Include lab skills: soldering, probing, debug equipment. Hands-on ability differentiates strong ECE candidates.', 'source': 'Semiconductor hiring panels'},
    ],
    'Mechanical & Industrial Engineering': [
        {'tip': 'List CAD tools with version specificity (SolidWorks 2024, CATIA V5, NX) — hiring managers filter on these.', 'source': 'ME recruiter data'},
        {'tip': 'Include GD&T proficiency and tolerance stack-up experience — critical for any design role.', 'source': 'Boeing/GE hiring panels'},
        {'tip': 'Quantify improvements: weight reduction, cost savings, cycle time reduction, yield increase.', 'source': 'Top ME applicant resumes'},
        {'tip': 'Show hands-on prototyping: 3D printing, CNC machining, testing fixtures. Employers value build-and-test skills.', 'source': 'Manufacturing engineering managers'},
        {'tip': 'Reference simulation tools (ANSYS, COMSOL, Abaqus) with specific analysis types (FEA, CFD, thermal).', 'source': 'R&D engineering recruiters'},
    ],
    'Civil & Structural Engineering': [
        {'tip': 'Mention PE license status or EIT/FE certification — it is often a hard requirement for civil roles.', 'source': 'Civil engineering recruiters'},
        {'tip': 'List design codes (ACI 318, AISC 360, ASCE 7) you have designed to — shows regulatory readiness.', 'source': 'Structural engineering firms'},
        {'tip': 'Include project types and scales: bridge spans, building stories, road miles, water treatment capacity.', 'source': 'Top civil applicant resumes'},
        {'tip': 'Reference BIM software (Revit, Navisworks) and analysis tools (SAP2000, ETABS, STAAD).', 'source': 'AECOM/WSP hiring data'},
        {'tip': 'Show field experience — site inspections, construction oversight, and contractor coordination are valued.', 'source': 'Construction management recruiters'},
    ],
    'Finance': [
        {'tip': 'Highlight deal sizes, AUM, or portfolio values — finance reviewers anchor on dollar figures.', 'source': 'IB analyst hiring data'},
        {'tip': 'Mention modeling tools explicitly: Excel/VBA, Python, Bloomberg Terminal, FactSet.', 'source': 'Quant fund recruiters'},
        {'tip': 'Show progression from analyst to associate-level responsibilities, even within one role.', 'source': 'Top finance resumes'},
        {'tip': 'Include relevant certifications (CFA, FRM, Series 7/63) prominently near your name.', 'source': 'Goldman Sachs campus recruiting'},
        {'tip': 'Describe your analytical framework, not just the conclusion — process matters in finance.', 'source': 'Buy-side hiring panels'},
    ],
    'Defense & Aerospace': [
        {'tip': 'Mention active security clearance level (if applicable) in the header — it is often a gating requirement.', 'source': 'Defense contractor recruiters'},
        {'tip': 'Emphasize systems-level thinking: requirements, integration, V&V, and trade studies.', 'source': 'Lockheed Martin hiring data'},
        {'tip': 'Reference compliance standards (DO-178C, MIL-STD, ITAR) you have worked under.', 'source': 'Aerospace engineer resumes'},
        {'tip': 'Highlight cross-functional collaboration — defense projects span hardware, software, and program management.', 'source': 'Raytheon program leads'},
        {'tip': 'Quantify test coverage, defect reduction, or schedule adherence metrics.', 'source': 'Top-tier defense applicants'},
    ],
    'Consulting': [
        {'tip': 'Frame every bullet as a client impact story: situation, action, measurable result.', 'source': 'MBB interview coaches'},
        {'tip': 'Show breadth across industries — consultants who can flex across sectors are more valuable.', 'source': 'McKinsey resume screens'},
        {'tip': 'Highlight leadership even in small teams: "led a 3-person workstream" still counts.', 'source': 'BCG campus recruiting'},
        {'tip': 'List presentation and stakeholder management wins — client-facing skills are non-negotiable.', 'source': 'Consulting hiring managers'},
        {'tip': 'Include pro-bono, case competitions, or extracurriculars that show structured problem-solving.', 'source': 'Top consulting applicants'},
    ],
    'Healthcare': [
        {'tip': 'Include specific patient volumes, care settings, and specialties to show clinical depth.', 'source': 'Hospital hiring committees'},
        {'tip': 'List certifications (BLS, ACLS, specialty boards) and license numbers where relevant.', 'source': 'Healthcare recruiter data'},
        {'tip': 'Highlight quality improvement initiatives or evidence-based practice changes you drove.', 'source': 'Top nursing resumes'},
        {'tip': 'Mention EHR systems you have used (Epic, Cerner, Meditech) — these are immediate keyword filters.', 'source': 'Clinical hiring managers'},
        {'tip': 'Show interdisciplinary collaboration — healthcare values team-based care documentation.', 'source': 'Mayo Clinic hiring panels'},
    ],
    'Biotech & Pharma': [
        {'tip': 'Detail specific techniques (PCR, CRISPR, HPLC, flow cytometry) — hiring managers filter on exact methods.', 'source': 'Biotech R&D recruiters'},
        {'tip': 'Reference GxP compliance experience (GMP, GLP, GCP) — it signals regulatory readiness.', 'source': 'Pharma hiring data'},
        {'tip': 'Include publications, patents, or conference presentations — they validate scientific rigor.', 'source': 'Genentech hiring panels'},
        {'tip': 'Quantify experiment throughput, assay validation rates, or timeline acceleration.', 'source': 'Top biotech applicants'},
        {'tip': 'Show cross-functional work between R&D, regulatory, and manufacturing teams.', 'source': 'Pharma program managers'},
    ],
    'Materials & Chemical Engineering': [
        {'tip': 'Mention specific materials, polymers, or chemical systems you have worked with.', 'source': 'Chemical engineering recruiters'},
        {'tip': 'Highlight scale-up experience — transitioning from bench to pilot to production is highly valued.', 'source': 'Dow hiring managers'},
        {'tip': 'Reference safety and environmental compliance (OSHA, EPA, ISO 14001).', 'source': 'Process engineering resumes'},
        {'tip': 'Quantify yield improvements, waste reduction, or cost-per-unit gains.', 'source': 'Top ChemE applicants'},
        {'tip': 'Include simulation and modeling tools (Aspen, COMSOL, MATLAB) used in your work.', 'source': '3M R&D hiring data'},
    ],
    'Energy': [
        {'tip': 'Specify energy domains (solar, wind, nuclear, oil & gas) — the sector is broad and reviewers filter fast.', 'source': 'Energy industry recruiters'},
        {'tip': 'Highlight sustainability metrics: emissions reduced, MW capacity added, efficiency gains.', 'source': 'Renewable energy hiring data'},
        {'tip': 'Reference regulatory frameworks (NERC, FERC, NRC) relevant to your sub-sector.', 'source': 'Utility hiring managers'},
        {'tip': 'Show field experience alongside desk work — energy values hands-on operational knowledge.', 'source': 'Top energy applicants'},
        {'tip': 'Include safety record metrics and certifications (PMP, PE license).', 'source': 'Energy project managers'},
    ],
    'Startups': [
        {'tip': 'Show "0 to 1" stories — features you built from scratch, not just maintained.', 'source': 'YC founder hiring patterns'},
        {'tip': 'Demonstrate breadth: startups want people who can wear multiple hats across the stack.', 'source': 'Startup CTO interviews'},
        {'tip': 'Highlight speed and shipping cadence — "launched in 2 weeks" beats "spent 6 months planning".', 'source': 'Top startup engineer resumes'},
        {'tip': 'Include customer-facing impact: user growth, retention improvements, revenue driven.', 'source': 'Series A hiring managers'},
        {'tip': 'Show autonomous decision-making — startups need people who act without waiting for specs.', 'source': 'Founding engineer patterns'},
    ],
    'E-Commerce & Retail': [
        {'tip': 'Quantify conversion rate improvements, GMV impact, or customer acquisition cost reductions.', 'source': 'E-commerce hiring data'},
        {'tip': 'Mention A/B testing and experimentation frameworks you have used.', 'source': 'Shopify engineering hiring'},
        {'tip': 'Show supply chain or logistics optimization experience with measurable outcomes.', 'source': 'Retail operations recruiters'},
        {'tip': 'Reference platforms (Shopify, Magento, Salesforce Commerce) and analytics tools.', 'source': 'E-commerce PM resumes'},
        {'tip': 'Highlight peak-traffic or seasonal scaling challenges you solved.', 'source': 'Amazon hiring patterns'},
    ],
    'Gaming & Entertainment': [
        {'tip': 'Link to a portfolio or shipped titles — game studios want to see what you have actually released.', 'source': 'Game studio recruiters'},
        {'tip': 'Mention engines and frameworks (Unity, Unreal, custom engines) with specific project context.', 'source': 'AAA studio hiring data'},
        {'tip': 'Highlight performance optimization work: frame rates, memory budgets, load times.', 'source': 'Graphics engineer resumes'},
        {'tip': 'Show player-facing metrics: DAU, retention, session length impact from your features.', 'source': 'Live-ops hiring managers'},
        {'tip': 'Include game jams, modding, or personal game projects — passion projects matter in gaming.', 'source': 'Indie + AAA hiring patterns'},
    ],
    'Education & Research': [
        {'tip': 'Lead with publications, citations, and h-index if you are in a research track.', 'source': 'Academic hiring committees'},
        {'tip': 'List grants won or contributed to, with funding amounts.', 'source': 'NIH/NSF grant panels'},
        {'tip': 'Highlight teaching evaluations, courses developed, or curriculum innovations.', 'source': 'University hiring data'},
        {'tip': 'Show mentorship: students supervised, thesis committees, and lab management.', 'source': 'Research faculty resumes'},
        {'tip': 'Include interdisciplinary collaborations — modern research increasingly values cross-field work.', 'source': 'Top academic applicants'},
    ],
    'Government & Public Sector': [
        {'tip': 'List security clearance level and status prominently — it is often a hard requirement.', 'source': 'Federal hiring managers'},
        {'tip': 'Use the STAR format (Situation, Task, Action, Result) — government HR specifically trains on this.', 'source': 'USAJobs hiring panels'},
        {'tip': 'Reference specific policy frameworks, regulations, or executive orders you worked under.', 'source': 'Government resume experts'},
        {'tip': 'Highlight program management scale: budget managed, team size, stakeholder count.', 'source': 'GS-level hiring data'},
        {'tip': 'Include relevant certifications (PMP, CISSP, Security+) that map to position requirements.', 'source': 'Federal contractor recruiters'},
    ],
}

DEFAULT_PEER_BASELINES = {
    'Technology': {'mean': 62, 'std': 14},
    'Computer Science & Software': {'mean': 62, 'std': 14},
    'Electrical & Computer Engineering': {'mean': 60, 'std': 14},
    'Mechanical & Industrial Engineering': {'mean': 58, 'std': 14},
    'Civil & Structural Engineering': {'mean': 57, 'std': 14},
    'Finance': {'mean': 60, 'std': 14},
    'Defense & Aerospace': {'mean': 58, 'std': 15},
    'Consulting': {'mean': 59, 'std': 14},
    'Healthcare': {'mean': 57, 'std': 14},
    'Biotech & Pharma': {'mean': 58, 'std': 14},
    'Materials & Chemical Engineering': {'mean': 57, 'std': 14},
    'Energy': {'mean': 57, 'std': 14},
    'Startups': {'mean': 61, 'std': 15},
    'E-Commerce & Retail': {'mean': 59, 'std': 14},
    'Gaming & Entertainment': {'mean': 60, 'std': 14},
    'Education & Research': {'mean': 56, 'std': 14},
    'Government & Public Sector': {'mean': 56, 'std': 14},
    '__default__': {'mean': 58, 'std': 15},
}

GPA_RE = re.compile(r'(?:gpa|grade point average)\s*[:=\-]?\s*(\d(?:\.\d{1,2})?)|(\d(?:\.\d{1,2})?)\s*/\s*4(?:\.0)?', re.IGNORECASE)
QUANTIFIER_RE = re.compile(r'(\$?\d+(?:\.\d+)?(?:[%x]|k|m|b)?|\b\d+\+\b)', re.IGNORECASE)
WORD_RE = re.compile(r'[A-Za-z][A-Za-z0-9+#./-]*')
NON_ALNUM_RE = re.compile(r'[^a-z0-9+#./ ]+')


def analyze_resume_profile(
    resume_json: dict[str, Any] | None,
    target_industries: list[str] | None = None,
    target_roles: list[str] | None = None,
    target_companies: list[str] | None = None,
) -> dict[str, Any]:
    normalized_industries = normalize_string_list(target_industries)
    normalized_roles = normalize_string_list(target_roles)
    normalized_companies = normalize_string_list(target_companies)

    evaluation = evaluate_resume(
        resume_json or {},
        normalized_industries,
        normalized_roles,
    )
    peer_comparison = build_peer_comparison(
        evaluation['score'],
        normalized_industries,
        normalized_roles,
    )

    focus_label = build_focus_label(normalized_industries, normalized_roles)
    features = evaluation['features']
    component_scores = evaluation['component_scores']
    target_keywords = evaluation['target_keywords']
    matched_keywords = evaluation['matched_keywords']
    missing_keywords = evaluation['missing_keywords']
    total_target_keywords = max(len(target_keywords), len(matched_keywords), 1)
    ml_prediction = None
    industry_prediction = None
    per_industry_ml: list[dict[str, Any]] = []
    final_score = evaluation['score']
    final_model_name = 'heuristic_nlp_baseline'

    # Run multi-industry model for all target industries
    industry_prediction = predict_industry_fit(resume_json or {})

    for industry in normalized_industries:
        single_pred = predict_single_industry_fit(resume_json or {}, industry)
        if single_pred:
            per_industry_ml.append(single_pred)

    # Blend ML scores with heuristic: use the best-matching target industry
    if per_industry_ml:
        best_ml = max(per_industry_ml, key=lambda p: p['score'])
        final_score = round(final_score * 0.82 + best_ml['score'] * 0.18)
        final_model_name = f'heuristic_nlp_baseline+{best_ml["model"]}'

    # Legacy: also run the Technology-specific model if targeting tech
    if any(industry.lower() == 'technology' for industry in normalized_industries):
        ml_prediction = predict_technology_fit(resume_json or {})
        if ml_prediction:
            final_score = round(final_score * 0.88 + ml_prediction['score'] * 0.12)
            final_model_name = f'{final_model_name}+{ml_prediction["model"]}'

    peer_comparison = build_peer_comparison(
        final_score,
        normalized_industries,
        normalized_roles,
    )
    strengths = build_strengths(features, matched_keywords, target_keywords, focus_label)
    warnings = build_warnings(features, matched_keywords, target_keywords, focus_label)

    # Add ML-driven strength/warning messages
    if per_industry_ml:
        best_ml = max(per_industry_ml, key=lambda p: p['score'])
        if best_ml['probability'] >= 0.70:
            strengths.insert(0, f'The trained {best_ml["industry"]} model sees strong alignment with industry resume patterns in the benchmark corpus.')
        elif best_ml['probability'] <= 0.35:
            warnings.insert(0, f'The trained {best_ml["industry"]} model sees weak alignment with industry resume patterns — the resume may need stronger {best_ml["industry"]} signals.')

    if ml_prediction and ml_prediction['probability'] >= 0.75:
        strengths.insert(0, 'The trained Technology model sees strong alignment with technology resume patterns in the benchmark corpus.')
    elif ml_prediction and ml_prediction['probability'] <= 0.4:
        warnings.insert(0, 'The trained Technology model sees weak alignment with technology resume patterns, so the resume may need stronger technical signals.')

    return {
        'version': ANALYZER_VERSION,
        'model': final_model_name,
        'generatedAt': datetime.now(timezone.utc).isoformat(),
        'focusLabel': focus_label,
        'targetIndustries': normalized_industries,
        'targetRoles': normalized_roles,
        'targetCompanies': normalized_companies,
        'resumeFingerprint': {
            'name': str((resume_json or {}).get('name') or '').strip(),
            'experienceCount': features['experience_count'],
            'projectCount': features['project_count'],
            'educationCount': features['education_count'],
        },
        'score': final_score,
        'ratingLabel': rating_label_for_score(final_score),
        'peerComparison': peer_comparison,
        'metrics': [
            {'label': 'Structure', 'score': round(component_scores['structure'] / 20 * 100)},
            {'label': 'Experience', 'score': round(component_scores['experience'] / 25 * 100)},
            {'label': 'Impact', 'score': round(component_scores['impact'] / 20 * 100)},
            {'label': 'Role Fit', 'score': round(component_scores['alignment'] / 25 * 100)},
        ] + ([{'label': 'ML Tech Fit', 'score': ml_prediction['score']}] if ml_prediction else [])
        + [{'label': f'ML {p["industry"]} Fit', 'score': p['score']} for p in per_industry_ml[:2]],
        'highlights': [
            {'label': 'Keyword matches', 'value': f'{len(matched_keywords)}/{total_target_keywords}'},
            {'label': 'Quantified bullets', 'value': str(features['quantified_bullets'])},
            {'label': 'Experience entries', 'value': str(features['experience_count'])},
            {
                'label': 'Education',
                'value': build_education_highlight(features['education_level'], features['gpa']),
            },
        ] + ([{'label': 'Detected major', 'value': features['detected_major']}] if features['detected_major'] else [])
        + ([{'label': 'Technology fit', 'value': f'{ml_prediction["score"]}%'}] if ml_prediction else []),
        'strengths': strengths[:4],
        'warnings': warnings[:3],
        'keywords': {
            'target': target_keywords[:18],
            'matched': matched_keywords[:12],
            'missing': missing_keywords[:10],
        },
        'patterns': {
            'educationLevel': features['education_level'],
            'gpa': features['gpa'],
            'skillsCount': features['skill_count'],
            'experienceCount': features['experience_count'],
            'projectCount': features['project_count'],
            'bulletCount': features['bullet_count'],
            'quantifiedBullets': features['quantified_bullets'],
            'actionVerbBullets': features['action_verb_bullets'],
            'contactComplete': features['contact_complete'],
            'hasSummary': bool(features['summary']),
            'detectedMajor': features['detected_major'],
            'mlTechnologyProbability': ml_prediction['probability'] if ml_prediction else None,
        },
        'suggestions': build_suggestions(
            features,
            matched_keywords,
            missing_keywords,
            focus_label,
            normalized_industries,
            normalized_roles,
        ),
        'mlInsight': ml_prediction,
        'industryModel': {
            'prediction': industry_prediction,
            'perIndustry': per_industry_ml,
        } if industry_prediction else None,
        'applicantTips': _select_applicant_tips(normalized_industries),
    }


def _select_applicant_tips(
    target_industries: list[str],
) -> list[dict[str, Any]]:
    tips = []
    for industry in target_industries:
        industry_tips = SUCCESSFUL_APPLICANT_TIPS.get(industry, [])
        for tip in industry_tips:
            tips.append({
                'industry': industry,
                'tip': tip['tip'],
                'source': tip['source'],
            })
    return tips[:8]


def evaluate_resume(
    resume_json: dict[str, Any],
    target_industries: list[str],
    target_roles: list[str],
) -> dict[str, Any]:
    features = extract_resume_features(resume_json)
    target_keywords = build_target_keywords(target_industries, target_roles)
    matched_keywords = match_keywords(features['normalized_text'], target_keywords)
    missing_keywords = [
        keyword for keyword in target_keywords
        if keyword.lower() not in {matched.lower() for matched in matched_keywords}
    ]

    structure = (
        (3 if features['email'] else 0)
        + (3 if features['phone'] else 0)
        + (4 if features['summary'] else 0)
        + (3 if features['skill_count'] else 0)
        + (5 if features['experience_count'] else 0)
        + (2 if features['education_count'] else 0)
        + (2 if features['project_count'] else 0)
    )
    structure = min(20, structure)

    experience = (
        min(features['skill_count'], 12) / 2
        + features['experience_count'] * 7
        + features['project_count'] * 3
        + (2 if features['education_count'] else 0)
        + (1 if features['gpa'] else 0)
    )
    experience = min(25, round(experience))

    bullet_count = features['bullet_count']
    action_ratio = features['action_verb_bullets'] / bullet_count if bullet_count else 0
    quant_ratio = features['quantified_bullets'] / bullet_count if bullet_count else 0
    impact = min(20, round(action_ratio * 10 + quant_ratio * 10))

    if target_keywords:
        keyword_ratio = len(matched_keywords) / max(len(target_keywords), 1)
        alignment = min(25, round(keyword_ratio * 20) + min(len(matched_keywords), 5))
    else:
        alignment = min(25, 10 + min(features['skill_count'], 10))

    polish = 0
    if features['contact_complete']:
        polish += 3
    if features['summary']:
        polish += 2
    if action_ratio >= 0.6:
        polish += 3
    if quant_ratio >= 0.25:
        polish += 2
    polish = min(10, polish)

    score = max(1, min(99, round(structure + experience + impact + alignment + polish)))

    return {
        'features': features,
        'target_keywords': target_keywords,
        'matched_keywords': matched_keywords,
        'missing_keywords': missing_keywords,
        'component_scores': {
            'structure': structure,
            'experience': experience,
            'impact': impact,
            'alignment': alignment,
            'polish': polish,
        },
        'score': score,
        'rating_label': rating_label_for_score(score),
    }


def extract_resume_features(resume_json: dict[str, Any]) -> dict[str, Any]:
    summary = str(resume_json.get('summary') or '').strip()
    email = str(resume_json.get('email') or '').strip()
    phone = str(resume_json.get('phone') or '').strip()

    skill_items = []
    skills = resume_json.get('skills') or {}
    if isinstance(skills, dict):
        for category, values in skills.items():
            category_text = str(category).strip()
            if category_text:
                skill_items.append(category_text)
            skill_items.extend(normalize_string_list(values))
    elif isinstance(skills, list):
        skill_items.extend(normalize_string_list(skills))
    skill_items = unique_preserve_order(skill_items)

    experience_entries = resume_json.get('experience') or []
    experience_titles = []
    experience_bullets = []
    for entry in experience_entries:
        if not isinstance(entry, dict):
            continue
        for value in (
            entry.get('title'),
            entry.get('company'),
            entry.get('dates'),
        ):
            text = str(value or '').strip()
            if text:
                experience_titles.append(text)
        experience_bullets.extend(normalize_string_list(entry.get('highlights')))

    project_entries = resume_json.get('projects') or []
    project_text = []
    project_bullets = []
    for entry in project_entries:
        if not isinstance(entry, dict):
            continue
        for value in (
            entry.get('name'),
            *normalize_string_list(entry.get('technologies')),
        ):
            text = str(value or '').strip()
            if text:
                project_text.append(text)
        project_bullets.extend(normalize_string_list(entry.get('highlights')))

    education_entries = resume_json.get('education') or []
    education_text = []
    for entry in education_entries:
        if not isinstance(entry, dict):
            continue
        for value in (
            entry.get('school'),
            entry.get('degree'),
            entry.get('dates'),
            *normalize_string_list(entry.get('details')),
        ):
            text = str(value or '').strip()
            if text:
                education_text.append(text)

    bullets = experience_bullets + project_bullets
    action_verb_bullets = sum(1 for bullet in bullets if starts_with_action_verb(bullet))
    quantified_bullets = sum(1 for bullet in bullets if has_quantifier(bullet))
    gpa = extract_gpa([*education_text, summary])

    all_text = '\n'.join([
        str(resume_json.get('name') or '').strip(),
        email,
        phone,
        summary,
        *skill_items,
        *experience_titles,
        *experience_bullets,
        *project_text,
        *project_bullets,
        *education_text,
    ]).strip()

    return {
        'summary': summary,
        'email': email,
        'phone': phone,
        'skill_count': len(skill_items),
        'experience_count': len([entry for entry in experience_entries if isinstance(entry, dict)]),
        'project_count': len([entry for entry in project_entries if isinstance(entry, dict)]),
        'education_count': len([entry for entry in education_entries if isinstance(entry, dict)]),
        'bullet_count': len(bullets),
        'action_verb_bullets': action_verb_bullets,
        'quantified_bullets': quantified_bullets,
        'gpa': gpa,
        'education_level': infer_education_level(education_text),
        'contact_complete': bool(email and phone),
        'normalized_text': normalize_text(all_text),
        'detected_major': detect_major(resume_json.get('education') or []),
    }


def build_target_keywords(target_industries: list[str], target_roles: list[str]) -> list[str]:
    keywords = []
    for industry in target_industries:
        keywords.extend(INDUSTRY_KEYWORD_BANK.get(industry, []))

    for role in target_roles:
        role = str(role).strip()
        if not role:
            continue
        keywords.append(role)

        role_tokens = []
        for token in WORD_RE.findall(role):
            cleaned = token.strip().lower()
            if cleaned in ROLE_STOPWORDS:
                continue
            if len(cleaned) > 2 or cleaned in {'ai', 'ml', 'ux', 'ui', 'qa'}:
                role_tokens.append(token)

        keywords.extend(role_tokens)
        for index in range(len(role_tokens) - 1):
            keywords.append(f'{role_tokens[index]} {role_tokens[index + 1]}')

    return unique_preserve_order([keyword for keyword in keywords if str(keyword).strip()])


def build_peer_comparison(score: int, target_industries: list[str], target_roles: list[str]) -> dict[str, Any]:
    if target_industries:
        baselines = [
            DEFAULT_PEER_BASELINES.get(industry, DEFAULT_PEER_BASELINES['__default__'])
            for industry in target_industries
        ]
        mean = sum(item['mean'] for item in baselines) / len(baselines)
        std = sum(item['std'] for item in baselines) / len(baselines)
    else:
        mean = DEFAULT_PEER_BASELINES['__default__']['mean']
        std = DEFAULT_PEER_BASELINES['__default__']['std']

    percentile = round(100 * 0.5 * (1 + math.erf((score - mean) / (max(std, 1) * math.sqrt(2)))))
    percentile = max(1, min(99, percentile))
    label = percentile_label(percentile)

    return {
        'percentile': percentile,
        'label': label,
        'benchmarkSource': 'industry_baseline',
        'peerCount': 0,
        'summary': (
            f'This resume looks stronger than about {percentile}% of peer resumes targeting '
            f'{build_focus_label(target_industries, target_roles)}.'
        ),
    }


def build_strengths(
    features: dict[str, Any],
    matched_keywords: list[str],
    target_keywords: list[str],
    focus_label: str,
) -> list[str]:
    strengths = []

    if target_keywords and len(matched_keywords) >= max(3, math.ceil(len(target_keywords) * 0.35)):
        strengths.append(
            f'You already cover several keywords that matter for {focus_label}, including {", ".join(matched_keywords[:3])}.'
        )

    if features['quantified_bullets'] >= max(2, math.ceil(features['bullet_count'] * 0.3)) and features['bullet_count']:
        strengths.append('Multiple bullets include measurable results, which makes impact easier for recruiters to trust.')

    if features['skill_count'] >= 10:
        strengths.append(f'Your skills section is broad enough to surface important tooling quickly ({features["skill_count"]} items detected).')

    if features['project_count'] >= 2:
        strengths.append('Projects add extra evidence beyond coursework or job titles, which helps strengthen your story.')

    if features['gpa']:
        strengths.append(f'GPA {features["gpa"]} was detected, which can help if you are still early in your career.')

    if features['experience_count'] >= 2:
        strengths.append('You have multiple experience entries, which gives reviewers enough material to assess progression.')

    if not strengths:
        strengths.append('Your resume already has the core sections in place, so the next gains are mostly about sharper wording and stronger evidence.')

    return strengths[:4]


def build_warnings(
    features: dict[str, Any],
    matched_keywords: list[str],
    target_keywords: list[str],
    focus_label: str,
) -> list[str]:
    warnings = []

    if not features['contact_complete']:
        warnings.append('Both email and phone were not detected. Add both so recruiters can reach you quickly.')

    if target_keywords and len(matched_keywords) < max(2, math.ceil(len(target_keywords) * 0.2)):
        warnings.append(f'The resume is not yet speaking strongly enough to {focus_label}; important target keywords are still missing.')

    if features['bullet_count'] >= 2 and features['quantified_bullets'] < max(1, math.ceil(features['bullet_count'] * 0.2)):
        warnings.append('Most bullets do not show measurable outcomes yet, which weakens peer comparison and impact scoring.')

    if features['education_count'] and not features['gpa'] and features['experience_count'] <= 2:
        warnings.append('GPA was not detected. If it is strong, adding it can help for internships and early-career roles.')

    return warnings[:3]


def build_suggestions(
    features: dict[str, Any],
    matched_keywords: list[str],
    missing_keywords: list[str],
    focus_label: str,
    target_industries: list[str],
    target_roles: list[str],
) -> list[dict[str, Any]]:
    suggestions = []

    if missing_keywords:
        suggestions.append({
            'priority': 'high',
            'title': f'Add missing {focus_label} keywords',
            'detail': (
                f'Terms like {", ".join(missing_keywords[:4])} are common for {focus_label}. '
                'Add them only where they truthfully describe your work, tools, or outcomes.'
            ),
            'highlights': missing_keywords[:5],
        })

    if features['bullet_count'] >= 2 and features['quantified_bullets'] < max(2, math.ceil(features['bullet_count'] * 0.3)):
        suggestions.append({
            'priority': 'high',
            'title': 'Rewrite bullets with measurable impact',
            'detail': (
                'More of your bullets should show numbers, percentages, scale, latency, revenue, volume, or time saved '
                'so the reviewer can compare you against peers faster.'
            ),
            'highlights': ['metrics', 'percentages', 'scale'],
        })

    if not features['summary']:
        suggestions.append({
            'priority': 'medium',
            'title': 'Add a short professional summary',
            'detail': (
                f'One tight summary can frame your fit for {focus_label} before the reviewer reaches the experience section.'
            ),
            'highlights': target_roles[:2] or target_industries[:2] or ['target role'],
        })

    technical_focus = any(
        keyword in ' '.join(target_industries + target_roles).lower()
        for keyword in ('technology', 'engineer', 'developer', 'data', 'ml', 'ai', 'gaming', 'biotech')
    )
    if technical_focus and features['project_count'] == 0:
        suggestions.append({
            'priority': 'medium',
            'title': 'Add a project section with relevant tooling',
            'detail': (
                'For technical roles, a project section helps you prove stack depth and ownership when work experience is still limited.'
            ),
            'highlights': matched_keywords[:3] or ['project impact'],
        })

    if features['bullet_count'] >= 2 and features['action_verb_bullets'] < max(2, math.ceil(features['bullet_count'] * 0.6)):
        suggestions.append({
            'priority': 'medium',
            'title': 'Start more bullets with strong action verbs',
            'detail': (
                'Leading with verbs like built, analyzed, automated, or improved makes your accomplishments easier to scan.'
            ),
            'highlights': ['built', 'analyzed', 'improved'],
        })

    if features['education_count'] and not features['gpa'] and features['experience_count'] <= 2:
        suggestions.append({
            'priority': 'low',
            'title': 'Add GPA if it strengthens your story',
            'detail': (
                'If your GPA is solid, listing it can help early-career reviewers benchmark you more accurately.'
            ),
            'highlights': ['GPA', 'honors', 'relevant coursework'],
        })

    priority_order = {'high': 0, 'medium': 1, 'low': 2}
    suggestions.sort(key=lambda item: priority_order.get(item['priority'], 3))
    return suggestions[:4]


def rating_label_for_score(score: int) -> str:
    if score >= 85:
        return 'Excellent'
    if score >= 70:
        return 'Competitive'
    if score >= 55:
        return 'Developing'
    return 'Needs Work'


def percentile_label(percentile: int) -> str:
    if percentile >= 80:
        return 'Top tier'
    if percentile >= 60:
        return 'Above average'
    if percentile >= 40:
        return 'In range'
    return 'Below target'


def build_focus_label(target_industries: list[str], target_roles: list[str]) -> str:
    if target_industries:
        return ', '.join(target_industries[:2])
    if target_roles:
        return ', '.join(target_roles[:2])
    return 'your target roles'


def build_education_highlight(education_level: str, gpa: str) -> str:
    if education_level and gpa:
        return f'{education_level}, GPA {gpa}'
    if education_level:
        return education_level
    if gpa:
        return f'GPA {gpa}'
    return 'Not detected'


MAJOR_PATTERNS = {
    'Computer Science': r'\bcomputer science\b|\bcs\b|\bcomputer engineering\b|\bsoftware engineering\b|\binformation technology\b|\bdata science\b|\binformation systems\b',
    'Electrical Engineering': r'\belectrical engineering\b|\belectronics\b|\bee\b|\bece\b|\bcomputer engineering\b',
    'Mechanical Engineering': r'\bmechanical engineering\b|\bindustrial engineering\b|\bmanufacturing engineering\b|\baeronautical\b',
    'Civil Engineering': r'\bcivil engineering\b|\bstructural engineering\b|\bconstruction management\b|\benvironmental engineering\b',
    'Chemical Engineering': r'\bchemical engineering\b|\bchemistry\b|\bmaterials science\b|\bpolymer\b',
    'Biology & Life Sciences': r'\bbiology\b|\bbiochem\b|\bmolecular\b|\bmicrobio\b|\bneuroscience\b|\bgenetics\b|\bpharmac\b',
    'Physics': r'\bphysics\b|\bastrophysics\b|\bapplied physics\b',
    'Mathematics & Statistics': r'\bmathematic\b|\bstatistic\b|\bapplied math\b|\bactuar\b',
    'Business & Economics': r'\bbusiness\b|\beconomics\b|\bfinance\b|\baccounting\b|\bmba\b|\bmarketing\b|\bmanagement\b',
    'Healthcare & Nursing': r'\bnursing\b|\bmedic\b|\bhealth\b|\bpharmacy\b|\bpublic health\b',
}


def detect_major(education_entries: list[dict]) -> str:
    combined = ' '.join(
        str(entry.get('degree') or '') + ' ' + str(entry.get('field') or '') + ' ' + str(entry.get('school') or '')
        for entry in education_entries
        if isinstance(entry, dict)
    ).lower()

    if not combined.strip():
        return ''

    best_major = ''
    best_count = 0
    for major, pattern in MAJOR_PATTERNS.items():
        matches = len(re.findall(pattern, combined, re.IGNORECASE))
        if matches > best_count:
            best_count = matches
            best_major = major

    return best_major if best_count > 0 else ''


def extract_gpa(text_blocks: list[str]) -> str:
    for block in text_blocks:
        match = GPA_RE.search(str(block or ''))
        if not match:
            continue
        gpa = match.group(1) or match.group(2) or ''
        cleaned = str(gpa).strip()
        if cleaned:
            return cleaned
    return ''


def infer_education_level(text_blocks: list[str]) -> str:
    lowered = ' '.join(str(block or '').lower() for block in text_blocks)
    if re.search(r'\b(phd|doctorate|doctor of philosophy|m\.d\.?|j\.d\.?)\b', lowered):
        return 'Doctorate'
    if re.search(r'\b(master|m\.s\.?|mba|m\.eng\.?|m\.a\.?)\b', lowered):
        return "Master's"
    if re.search(r'\b(bachelor|b\.s\.?|b\.a\.?|b\.eng\.?|beng)\b', lowered):
        return "Bachelor's"
    if 'associate' in lowered:
        return "Associate's"
    return ''


def starts_with_action_verb(text: str) -> bool:
    match = WORD_RE.match(str(text or '').strip().lower())
    if not match:
        return False
    return match.group(0) in ACTION_VERBS


def has_quantifier(text: str) -> bool:
    return bool(QUANTIFIER_RE.search(str(text or '')))


def match_keywords(normalized_text: str, keywords: list[str]) -> list[str]:
    matched = []
    for keyword in keywords:
        normalized_keyword = normalize_text(keyword)
        if not normalized_keyword:
            continue
        if ' ' in normalized_keyword or any(symbol in keyword for symbol in ('+', '/', '.')):
            if normalized_keyword in normalized_text:
                matched.append(keyword)
        elif re.search(rf'\b{re.escape(normalized_keyword)}\b', normalized_text):
            matched.append(keyword)
    return unique_preserve_order(matched)


def normalize_text(value: str) -> str:
    lowered = str(value or '').lower()
    lowered = NON_ALNUM_RE.sub(' ', lowered)
    return re.sub(r'\s+', ' ', lowered).strip()


def normalize_string_list(values: Any) -> list[str]:
    if isinstance(values, (tuple, set)):
        values = list(values)

    if not isinstance(values, list):
        return []

    cleaned = []
    for value in values:
        text = str(value or '').strip()
        if text:
            cleaned.append(text)
    return cleaned


def unique_preserve_order(values: list[str]) -> list[str]:
    seen = set()
    unique = []
    for value in values:
        text = str(value or '').strip()
        if not text:
            continue
        lowered = text.lower()
        if lowered in seen:
            continue
        seen.add(lowered)
        unique.append(text)
    return unique


@lru_cache(maxsize=1)
def load_benchmark_entries() -> list[dict[str, Any]]:
    candidates = [
        Path(__file__).resolve().parent / 'data' / 'resume_benchmarks.json',
        Path(__file__).resolve().parent / 'data' / 'resume_benchmarks.jsonl',
        Path(__file__).resolve().parent / 'data' / 'resume_benchmarks.csv',
        Path(__file__).resolve().parent.parent / 'data' / 'resume_benchmarks.json',
    ]

    for path in candidates:
        if not path.exists():
            continue

        try:
            if path.suffix == '.json':
                payload = json.loads(path.read_text())
                if isinstance(payload, list):
                    return [entry for entry in payload if isinstance(entry, dict)]
                if isinstance(payload, dict) and isinstance(payload.get('resumes'), list):
                    return [entry for entry in payload['resumes'] if isinstance(entry, dict)]
            elif path.suffix == '.jsonl':
                entries = []
                for line in path.read_text().splitlines():
                    line = line.strip()
                    if not line:
                        continue
                    parsed = json.loads(line)
                    if isinstance(parsed, dict):
                        entries.append(parsed)
                return entries
            elif path.suffix == '.csv':
                entries = []
                with path.open(newline='') as csv_file:
                    reader = csv.DictReader(csv_file)
                    for row in reader:
                        resume_raw = row.get('resume_json') or row.get('parsed_resume') or ''
                        industries_raw = row.get('target_industries') or row.get('industries') or ''
                        try:
                            resume_json = json.loads(resume_raw) if resume_raw else None
                        except json.JSONDecodeError:
                            resume_json = None

                        if not isinstance(resume_json, dict):
                            continue

                        entries.append({
                            'resume_json': resume_json,
                            'target_industries': parse_list_like_field(industries_raw),
                        })
                return entries
        except (OSError, json.JSONDecodeError, csv.Error):
            continue

    return []


def select_relevant_benchmark_entries(target_industries: list[str]) -> list[dict[str, Any]]:
    entries = load_benchmark_entries()
    if not target_industries:
        return entries

    lowered_targets = {industry.lower() for industry in target_industries}
    relevant = []
    for entry in entries:
        entry_industries = normalize_string_list(
            entry.get('target_industries') or entry.get('industries')
        )
        if not entry_industries:
            continue
        entry_lowered = {industry.lower() for industry in entry_industries}
        if lowered_targets.intersection(entry_lowered):
            relevant.append(entry)
    return relevant


def parse_list_like_field(value: Any) -> list[str]:
    if isinstance(value, list):
        return normalize_string_list(value)

    text = str(value or '').strip()
    if not text:
        return []

    if text.startswith('['):
        try:
            parsed = json.loads(text)
        except json.JSONDecodeError:
            parsed = None
        return normalize_string_list(parsed)

    return normalize_string_list([part.strip() for part in text.split(',') if part.strip()])
