from __future__ import annotations

import csv
import json
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np

from backend.technology_resume_model import (
    BENCHMARK_OUTPUT_PATH,
    DEFAULT_MODEL_VERSION,
    FEATURE_NAMES,
    MODEL_DIR,
    MODEL_METADATA_PATH,
    MODEL_WEIGHTS_PATH,
    apply_contact_features,
    apply_count_features,
    apply_text_signal,
    empty_feature_row,
    infer_label_from_row,
    sigmoid,
)


RAW_ARCHIVE_DIR = Path(__file__).resolve().parent / 'data' / 'raw' / 'archive'
TRAINING_REPORT_PATH = MODEL_DIR / 'technology_logreg_training_report.json'
CSV_PATHS = {
    'people': RAW_ARCHIVE_DIR / '01_people.csv',
    'abilities': RAW_ARCHIVE_DIR / '02_abilities.csv',
    'education': RAW_ARCHIVE_DIR / '03_education.csv',
    'experience': RAW_ARCHIVE_DIR / '04_experience.csv',
    'person_skills': RAW_ARCHIVE_DIR / '05_person_skills.csv',
}


@dataclass
class Profile:
    person_id: int
    row: np.ndarray = field(default_factory=empty_feature_row)
    has_email: bool = False
    has_phone: bool = False
    has_linkedin: bool = False
    skill_count: int = 0
    ability_count: int = 0
    education_count: int = 0
    experience_count: int = 0
    experience_months: int = 0


def get_profile(profiles: dict[int, Profile], person_id: int) -> Profile:
    profile = profiles.get(person_id)
    if profile is None:
        profile = Profile(person_id=person_id)
        profiles[person_id] = profile
    return profile


def parse_month_year(value: str) -> tuple[int, int] | None:
    text = str(value or '').strip()
    if not text:
        return None

    try:
        parsed = datetime.strptime(text, '%m/%Y')
    except ValueError:
        return None
    return parsed.year, parsed.month


def estimate_months(start_date: str, end_date: str) -> int:
    start = parse_month_year(start_date)
    if not start:
        return 0

    end_text = str(end_date or '').strip()
    if end_text.lower() == 'present':
        now_utc = datetime.now(timezone.utc)
        end = (now_utc.year, now_utc.month)
    else:
        end = parse_month_year(end_text)
    if not end:
        return 0

    start_year, start_month = start
    end_year, end_month = end
    return max((end_year - start_year) * 12 + (end_month - start_month), 0)


def finalize_profiles(profiles: dict[int, Profile]) -> tuple[np.ndarray, np.ndarray, list[int]]:
    person_ids = sorted(profiles.keys())
    matrix = np.zeros((len(person_ids), len(FEATURE_NAMES)), dtype=np.float32)
    labels = []

    for row_index, person_id in enumerate(person_ids):
        profile = profiles[person_id]
        apply_contact_features(
            profile.row,
            has_email=profile.has_email,
            has_phone=profile.has_phone,
            has_linkedin=profile.has_linkedin,
        )
        apply_count_features(
            profile.row,
            skill_count=profile.skill_count,
            ability_count=profile.ability_count,
            experience_count=profile.experience_count,
            education_count=profile.education_count,
            experience_years=round(profile.experience_months / 12.0, 2),
        )

        matrix[row_index] = profile.row
        labels.append(infer_label_from_row(profile.row))

    return matrix, np.array(labels, dtype=object), person_ids


def roc_auc_score_manual(y_true: np.ndarray, y_score: np.ndarray) -> float:
    positives = int(np.sum(y_true == 1))
    negatives = int(np.sum(y_true == 0))
    if positives == 0 or negatives == 0:
        return 0.5

    order = np.argsort(y_score)
    ranks = np.empty_like(order, dtype=np.float64)
    ranks[order] = np.arange(1, len(y_score) + 1, dtype=np.float64)
    positive_rank_sum = np.sum(ranks[y_true == 1])
    return float((positive_rank_sum - positives * (positives + 1) / 2.0) / (positives * negatives))


def precision_recall_accuracy(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    tp = int(np.sum((y_true == 1) & (y_pred == 1)))
    fp = int(np.sum((y_true == 0) & (y_pred == 1)))
    tn = int(np.sum((y_true == 0) & (y_pred == 0)))
    fn = int(np.sum((y_true == 1) & (y_pred == 0)))

    precision = tp / max(tp + fp, 1)
    recall = tp / max(tp + fn, 1)
    accuracy = (tp + tn) / max(tp + tn + fp + fn, 1)
    return {
        'accuracy': round(float(accuracy), 4),
        'precision': round(float(precision), 4),
        'recall': round(float(recall), 4),
        'tp': tp,
        'fp': fp,
        'tn': tn,
        'fn': fn,
    }


def train_logistic_regression(
    train_x: np.ndarray,
    train_y: np.ndarray,
    *,
    epochs: int = 900,
    learning_rate: float = 0.08,
    l2_penalty: float = 0.0008,
) -> tuple[np.ndarray, float]:
    weights = np.zeros(train_x.shape[1], dtype=np.float32)
    bias = 0.0

    positives = max(int(np.sum(train_y == 1)), 1)
    negatives = max(int(np.sum(train_y == 0)), 1)
    total = len(train_y)
    sample_weights = np.where(
        train_y == 1,
        total / (2.0 * positives),
        total / (2.0 * negatives),
    ).astype(np.float32)

    for epoch in range(epochs):
        logits = train_x @ weights + bias
        probabilities = sigmoid(logits)
        errors = (probabilities - train_y) * sample_weights

        grad_w = (train_x.T @ errors) / len(train_y) + l2_penalty * weights
        grad_b = float(np.mean(errors))

        step = learning_rate * (0.985 ** (epoch / 25.0))
        weights -= step * grad_w
        bias -= step * grad_b

    return weights, float(bias)


def save_model(
    *,
    weights: np.ndarray,
    bias: float,
    mean: np.ndarray,
    scale: np.ndarray,
    metrics: dict[str, Any],
    label_counts: dict[str, int],
) -> None:
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        MODEL_WEIGHTS_PATH,
        weights=weights.astype(np.float32),
        bias=np.array([bias], dtype=np.float32),
        mean=mean.astype(np.float32),
        scale=scale.astype(np.float32),
    )

    coefficient_pairs = list(zip(FEATURE_NAMES, weights.tolist()))
    positive_features = [name for name, _ in sorted(coefficient_pairs, key=lambda item: item[1], reverse=True)[:12]]
    negative_features = [name for name, _ in sorted(coefficient_pairs, key=lambda item: item[1])[:12]]

    metadata = {
        'version': DEFAULT_MODEL_VERSION,
        'industry': 'Technology',
        'feature_names': FEATURE_NAMES,
        'metrics': metrics,
        'label_counts': label_counts,
        'top_positive_features': positive_features,
        'top_negative_features': negative_features,
    }
    MODEL_METADATA_PATH.write_text(json.dumps(metadata, indent=2))
    TRAINING_REPORT_PATH.write_text(json.dumps(metadata, indent=2))


def choose_benchmark_people(
    person_ids: list[int],
    labels: np.ndarray,
    probabilities: np.ndarray,
    *,
    max_people: int = 2200,
) -> list[int]:
    candidates = [
        (person_id, float(probability))
        for person_id, label, probability in zip(person_ids, labels, probabilities)
        if label == 1 and probability >= 0.72
    ]
    candidates.sort(key=lambda item: item[1], reverse=True)
    return [person_id for person_id, _ in candidates[:max_people]]


def build_benchmark_file(selected_people: list[int]) -> None:
    if not selected_people:
        return

    selected_ids = set(selected_people)
    benchmark_profiles = {
        person_id: {
            'target_industries': ['Technology'],
            'resume_json': {
                'name': '',
                'email': '',
                'phone': '',
                'summary': '',
                'skills': {'Core': []},
                'experience': [],
                'education': [],
                'projects': [],
            },
            '_ability_snippets': [],
        }
        for person_id in selected_people
    }

    with CSV_PATHS['people'].open(newline='', encoding='utf-8', errors='replace') as csv_file:
        reader = csv.DictReader(csv_file)
        for row in reader:
            person_id = int(row['person_id'])
            if person_id not in selected_ids:
                continue
            record = benchmark_profiles[person_id]['resume_json']
            record['name'] = str(row.get('name') or '').strip()
            record['email'] = str(row.get('email') or '').strip()
            record['phone'] = str(row.get('phone') or '').strip()

    with CSV_PATHS['education'].open(newline='', encoding='utf-8', errors='replace') as csv_file:
        reader = csv.DictReader(csv_file)
        for row in reader:
            person_id = int(row['person_id'])
            if person_id not in selected_ids:
                continue
            record = benchmark_profiles[person_id]['resume_json']['education']
            if len(record) >= 2:
                continue
            dates = ' - '.join(part for part in [row.get('start_date') or '', ''] if part).strip(' -')
            record.append({
                'school': str(row.get('institution') or '').strip(),
                'degree': str(row.get('program') or '').strip(),
                'dates': dates,
                'details': [],
            })

    with CSV_PATHS['experience'].open(newline='', encoding='utf-8', errors='replace') as csv_file:
        reader = csv.DictReader(csv_file)
        for row in reader:
            person_id = int(row['person_id'])
            if person_id not in selected_ids:
                continue
            record = benchmark_profiles[person_id]['resume_json']['experience']
            if len(record) >= 4:
                continue
            start = str(row.get('start_date') or '').strip()
            end = str(row.get('end_date') or '').strip()
            dates = f'{start} - {end}'.strip(' -')
            record.append({
                'title': str(row.get('title') or '').strip(),
                'company': str(row.get('firm') or '').strip(),
                'dates': dates,
                'highlights': [],
            })

    with CSV_PATHS['person_skills'].open(newline='', encoding='utf-8', errors='replace') as csv_file:
        reader = csv.DictReader(csv_file)
        for row in reader:
            person_id = int(row['person_id'])
            if person_id not in selected_ids:
                continue
            record = benchmark_profiles[person_id]['resume_json']['skills']['Core']
            skill = str(row.get('skill') or '').strip()
            if not skill or skill in record or len(record) >= 18:
                continue
            record.append(skill)

    with CSV_PATHS['abilities'].open(newline='', encoding='utf-8', errors='replace') as csv_file:
        reader = csv.DictReader(csv_file)
        for row in reader:
            person_id = int(row['person_id'])
            if person_id not in selected_ids:
                continue
            snippets = benchmark_profiles[person_id]['_ability_snippets']
            ability = str(row.get('ability') or '').strip()
            if not ability or ability in snippets or len(snippets) >= 3:
                continue
            snippets.append(ability)

    with BENCHMARK_OUTPUT_PATH.open('w', encoding='utf-8') as output_file:
        for person_id in selected_people:
            profile = benchmark_profiles[person_id]
            summary = '. '.join(profile.pop('_ability_snippets'))
            if summary:
                profile['resume_json']['summary'] = summary[:320]
            output_file.write(json.dumps(profile) + '\n')


def main() -> None:
    missing_paths = [path for path in CSV_PATHS.values() if not path.exists()]
    if missing_paths:
        raise SystemExit(f'Missing raw archive files: {missing_paths}')

    profiles: dict[int, Profile] = {}

    with CSV_PATHS['people'].open(newline='', encoding='utf-8', errors='replace') as csv_file:
        reader = csv.DictReader(csv_file)
        for row in reader:
            person_id = int(row['person_id'])
            profile = get_profile(profiles, person_id)
            profile.has_email = bool(str(row.get('email') or '').strip())
            profile.has_phone = bool(str(row.get('phone') or '').strip())
            profile.has_linkedin = bool(str(row.get('linkedin') or '').strip())

    with CSV_PATHS['education'].open(newline='', encoding='utf-8', errors='replace') as csv_file:
        reader = csv.DictReader(csv_file)
        for row in reader:
            person_id = int(row['person_id'])
            profile = get_profile(profiles, person_id)
            profile.education_count += 1
            apply_text_signal(profile.row, row.get('institution') or '')
            apply_text_signal(profile.row, row.get('program') or '')

    with CSV_PATHS['experience'].open(newline='', encoding='utf-8', errors='replace') as csv_file:
        reader = csv.DictReader(csv_file)
        for row in reader:
            person_id = int(row['person_id'])
            profile = get_profile(profiles, person_id)
            profile.experience_count += 1
            profile.experience_months += estimate_months(row.get('start_date') or '', row.get('end_date') or '')
            apply_text_signal(profile.row, row.get('title') or '')
            apply_text_signal(profile.row, row.get('firm') or '')

    with CSV_PATHS['abilities'].open(newline='', encoding='utf-8', errors='replace') as csv_file:
        reader = csv.DictReader(csv_file)
        for row in reader:
            person_id = int(row['person_id'])
            profile = get_profile(profiles, person_id)
            profile.ability_count += 1
            apply_text_signal(profile.row, row.get('ability') or '')

    with CSV_PATHS['person_skills'].open(newline='', encoding='utf-8', errors='replace') as csv_file:
        reader = csv.DictReader(csv_file)
        for row in reader:
            person_id = int(row['person_id'])
            profile = get_profile(profiles, person_id)
            profile.skill_count += 1
            apply_text_signal(profile.row, row.get('skill') or '')

    matrix, weak_labels, person_ids = finalize_profiles(profiles)
    labeled_mask = weak_labels != None
    labeled_x = matrix[labeled_mask]
    labeled_y = weak_labels[labeled_mask].astype(np.float32)
    labeled_person_ids = [person_id for person_id, keep in zip(person_ids, labeled_mask) if keep]

    if len(labeled_x) < 500:
        raise SystemExit(f'Not enough labeled examples to train. Found {len(labeled_x)}.')

    rng = np.random.default_rng(7)
    permutation = rng.permutation(len(labeled_x))
    split_index = int(len(permutation) * 0.8)
    train_indices = permutation[:split_index]
    test_indices = permutation[split_index:]

    train_x_raw = labeled_x[train_indices].astype(np.float32)
    test_x_raw = labeled_x[test_indices].astype(np.float32)
    train_y = labeled_y[train_indices]
    test_y = labeled_y[test_indices]

    mean = train_x_raw.mean(axis=0)
    scale = train_x_raw.std(axis=0)
    scale[scale < 1e-6] = 1.0

    train_x = (train_x_raw - mean) / scale
    test_x = (test_x_raw - mean) / scale

    weights, bias = train_logistic_regression(train_x, train_y)
    test_probabilities = sigmoid(test_x @ weights + bias)
    test_predictions = (test_probabilities >= 0.5).astype(np.float32)

    metrics = precision_recall_accuracy(test_y.astype(int), test_predictions.astype(int))
    metrics['roc_auc'] = round(roc_auc_score_manual(test_y.astype(int), test_probabilities), 4)
    metrics['labeled_examples'] = int(len(labeled_y))
    metrics['train_examples'] = int(len(train_y))
    metrics['test_examples'] = int(len(test_y))

    positive_count = int(np.sum(labeled_y == 1))
    negative_count = int(np.sum(labeled_y == 0))
    label_counts = {'positive': positive_count, 'negative': negative_count}

    save_model(
        weights=weights,
        bias=bias,
        mean=mean,
        scale=scale,
        metrics=metrics,
        label_counts=label_counts,
    )

    all_labeled_scaled = (labeled_x.astype(np.float32) - mean) / scale
    all_probabilities = sigmoid(all_labeled_scaled @ weights + bias)
    benchmark_people = choose_benchmark_people(labeled_person_ids, labeled_y.astype(int), all_probabilities)
    build_benchmark_file(benchmark_people)

    print(json.dumps({
        'metrics': metrics,
        'label_counts': label_counts,
        'benchmark_profiles_written': len(benchmark_people),
        'model_path': str(MODEL_WEIGHTS_PATH),
        'metadata_path': str(MODEL_METADATA_PATH),
        'benchmark_path': str(BENCHMARK_OUTPUT_PATH),
    }, indent=2))


if __name__ == '__main__':
    main()
