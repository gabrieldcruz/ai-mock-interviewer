from __future__ import annotations

import csv
import json
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np

from backend.industry_resume_model import (
    ALL_INDUSTRIES,
    FEATURE_NAMES,
    FEATURE_INDEX,
    INDUSTRY_MODEL_METADATA_PATH,
    INDUSTRY_MODEL_WEIGHTS_PATH,
    DEFAULT_MODEL_VERSION,
    MODEL_DIR,
    apply_shared_features,
    apply_text_signals,
    empty_feature_row,
    infer_industry_label,
    sigmoid,
)


RAW_ARCHIVE_DIR = Path(__file__).resolve().parent / 'data' / 'raw' / 'archive'
TRAINING_REPORT_PATH = MODEL_DIR / 'industry_logreg_training_report.json'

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
    if person_id not in profiles:
        profiles[person_id] = Profile(person_id=person_id)
    return profiles[person_id]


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
        now = datetime.now(timezone.utc)
        end = (now.year, now.month)
    else:
        end = parse_month_year(end_text)
    if not end:
        return 0
    return max((end[0] - start[0]) * 12 + (end[1] - start[1]), 0)


def load_profiles() -> dict[int, Profile]:
    profiles: dict[int, Profile] = {}

    print('Loading people...')
    with CSV_PATHS['people'].open(newline='', encoding='utf-8', errors='replace') as f:
        for row in csv.DictReader(f):
            pid = int(row['person_id'])
            p = get_profile(profiles, pid)
            p.has_email = bool(str(row.get('email') or '').strip())
            p.has_phone = bool(str(row.get('phone') or '').strip())
            p.has_linkedin = bool(str(row.get('linkedin') or '').strip())

    print('Loading education...')
    with CSV_PATHS['education'].open(newline='', encoding='utf-8', errors='replace') as f:
        for row in csv.DictReader(f):
            pid = int(row['person_id'])
            p = get_profile(profiles, pid)
            p.education_count += 1
            apply_text_signals(p.row, row.get('institution') or '')
            apply_text_signals(p.row, row.get('program') or '')

    print('Loading experience...')
    with CSV_PATHS['experience'].open(newline='', encoding='utf-8', errors='replace') as f:
        for row in csv.DictReader(f):
            pid = int(row['person_id'])
            p = get_profile(profiles, pid)
            p.experience_count += 1
            p.experience_months += estimate_months(
                row.get('start_date') or '', row.get('end_date') or '',
            )
            apply_text_signals(p.row, row.get('title') or '')
            apply_text_signals(p.row, row.get('firm') or '')

    print('Loading abilities...')
    with CSV_PATHS['abilities'].open(newline='', encoding='utf-8', errors='replace') as f:
        for row in csv.DictReader(f):
            pid = int(row['person_id'])
            p = get_profile(profiles, pid)
            p.ability_count += 1
            apply_text_signals(p.row, row.get('ability') or '')

    print('Loading skills...')
    with CSV_PATHS['person_skills'].open(newline='', encoding='utf-8', errors='replace') as f:
        for row in csv.DictReader(f):
            pid = int(row['person_id'])
            p = get_profile(profiles, pid)
            p.skill_count += 1
            apply_text_signals(p.row, row.get('skill') or '')

    return profiles


def finalize_profiles(
    profiles: dict[int, Profile],
) -> tuple[np.ndarray, list[str | None], list[int]]:
    person_ids = sorted(profiles.keys())
    matrix = np.zeros((len(person_ids), len(FEATURE_NAMES)), dtype=np.float32)
    labels: list[str | None] = []

    for i, pid in enumerate(person_ids):
        p = profiles[pid]
        apply_shared_features(
            p.row,
            has_email=p.has_email,
            has_phone=p.has_phone,
            has_linkedin=p.has_linkedin,
            skill_count=p.skill_count,
            ability_count=p.ability_count,
            experience_count=p.experience_count,
            education_count=p.education_count,
            experience_years=round(p.experience_months / 12.0, 2),
        )
        matrix[i] = p.row
        labels.append(infer_industry_label(p.row))

    return matrix, labels, person_ids


def roc_auc_manual(y_true: np.ndarray, y_score: np.ndarray) -> float:
    positives = int(np.sum(y_true == 1))
    negatives = int(np.sum(y_true == 0))
    if positives == 0 or negatives == 0:
        return 0.5
    order = np.argsort(y_score)
    ranks = np.empty_like(order, dtype=np.float64)
    ranks[order] = np.arange(1, len(y_score) + 1, dtype=np.float64)
    pos_rank_sum = np.sum(ranks[y_true == 1])
    return float((pos_rank_sum - positives * (positives + 1) / 2.0) / (positives * negatives))


def train_binary_logreg(
    train_x: np.ndarray,
    train_y: np.ndarray,
    *,
    epochs: int = 800,
    learning_rate: float = 0.08,
    l2_penalty: float = 0.001,
) -> tuple[np.ndarray, float]:
    weights = np.zeros(train_x.shape[1], dtype=np.float32)
    bias = 0.0

    pos = max(int(np.sum(train_y == 1)), 1)
    neg = max(int(np.sum(train_y == 0)), 1)
    total = len(train_y)
    sample_weights = np.where(
        train_y == 1,
        total / (2.0 * pos),
        total / (2.0 * neg),
    ).astype(np.float32)

    for epoch in range(epochs):
        logits = train_x @ weights + bias
        probs = sigmoid(logits)
        errors = (probs - train_y) * sample_weights

        grad_w = (train_x.T @ errors) / total + l2_penalty * weights
        grad_b = float(np.mean(errors))

        step = learning_rate * (0.985 ** (epoch / 25.0))
        weights -= step * grad_w
        bias -= step * grad_b

    return weights, float(bias)


def main() -> None:
    missing = [p for p in CSV_PATHS.values() if not p.exists()]
    if missing:
        raise SystemExit(f'Missing files: {missing}')

    profiles = load_profiles()
    print(f'Loaded {len(profiles)} profiles')

    matrix, labels, person_ids = finalize_profiles(profiles)
    print(f'Finalized {len(person_ids)} profiles')

    # Count labels per industry
    label_counts: dict[str, int] = defaultdict(int)
    for label in labels:
        if label:
            label_counts[label] += 1
    print(f'Label distribution: {dict(label_counts)}')

    # Build labeled set: people with a clear industry label
    labeled_mask = np.array([label is not None for label in labels])
    labeled_x = matrix[labeled_mask]
    labeled_labels = [label for label in labels if label is not None]
    labeled_ids = [pid for pid, lab in zip(person_ids, labels) if lab is not None]

    print(f'Labeled examples: {len(labeled_x)}')
    if len(labeled_x) < 200:
        raise SystemExit(f'Not enough labeled examples: {len(labeled_x)}')

    # Split 80/20
    rng = np.random.default_rng(42)
    perm = rng.permutation(len(labeled_x))
    split = int(len(perm) * 0.8)
    train_idx = perm[:split]
    test_idx = perm[split:]

    train_x_raw = labeled_x[train_idx].astype(np.float32)
    test_x_raw = labeled_x[test_idx].astype(np.float32)
    train_labels = [labeled_labels[i] for i in train_idx]
    test_labels = [labeled_labels[i] for i in test_idx]

    # Normalize
    mean = train_x_raw.mean(axis=0)
    scale = train_x_raw.std(axis=0)
    scale[scale < 1e-6] = 1.0

    train_x = (train_x_raw - mean) / scale
    test_x = (test_x_raw - mean) / scale

    # Train one-vs-rest for each industry
    all_weights: dict[str, np.ndarray] = {}
    all_biases: dict[str, float] = {}
    all_metrics: dict[str, Any] = {}
    industries_trained: list[str] = []

    for industry in ALL_INDUSTRIES:
        train_y = np.array([1.0 if lab == industry else 0.0 for lab in train_labels], dtype=np.float32)
        test_y = np.array([1.0 if lab == industry else 0.0 for lab in test_labels], dtype=np.float32)

        pos_count = int(np.sum(train_y == 1))
        if pos_count < 10:
            print(f'  Skipping {industry}: only {pos_count} positive examples in training set')
            continue

        print(f'  Training {industry} ({pos_count} positive, {int(np.sum(train_y == 0))} negative)...')
        weights, bias = train_binary_logreg(train_x, train_y)

        test_probs = sigmoid(test_x @ weights + bias)
        test_preds = (test_probs >= 0.5).astype(np.float32)

        tp = int(np.sum((test_y == 1) & (test_preds == 1)))
        fp = int(np.sum((test_y == 0) & (test_preds == 1)))
        tn = int(np.sum((test_y == 0) & (test_preds == 0)))
        fn = int(np.sum((test_y == 1) & (test_preds == 0)))

        accuracy = (tp + tn) / max(tp + tn + fp + fn, 1)
        precision = tp / max(tp + fp, 1)
        recall = tp / max(tp + fn, 1)
        auc = roc_auc_manual(test_y.astype(int), test_probs)

        metrics = {
            'accuracy': round(accuracy, 4),
            'precision': round(precision, 4),
            'recall': round(recall, 4),
            'roc_auc': round(auc, 4),
            'tp': tp, 'fp': fp, 'tn': tn, 'fn': fn,
            'train_positive': pos_count,
            'test_positive': int(np.sum(test_y == 1)),
        }

        print(f'    accuracy={accuracy:.3f} precision={precision:.3f} recall={recall:.3f} auc={auc:.3f}')

        all_weights[industry] = weights
        all_biases[industry] = bias
        all_metrics[industry] = metrics
        industries_trained.append(industry)

    if not industries_trained:
        raise SystemExit('No industries had enough data to train')

    # Save model
    MODEL_DIR.mkdir(parents=True, exist_ok=True)

    save_data = {
        'mean': mean.astype(np.float32),
        'scale': scale.astype(np.float32),
    }
    for i, industry in enumerate(industries_trained):
        save_data[f'weights_{i}'] = all_weights[industry].astype(np.float32)
        save_data[f'bias_{i}'] = np.array([all_biases[industry]], dtype=np.float32)

    np.savez_compressed(INDUSTRY_MODEL_WEIGHTS_PATH, **save_data)

    metadata = {
        'version': DEFAULT_MODEL_VERSION,
        'industries': industries_trained,
        'feature_names': FEATURE_NAMES,
        'metrics': all_metrics,
        'label_counts': {k: v for k, v in label_counts.items()},
        'total_labeled': len(labeled_x),
        'train_size': len(train_idx),
        'test_size': len(test_idx),
    }
    INDUSTRY_MODEL_METADATA_PATH.write_text(json.dumps(metadata, indent=2))
    TRAINING_REPORT_PATH.write_text(json.dumps(metadata, indent=2))

    print(f'\nModel saved to {INDUSTRY_MODEL_WEIGHTS_PATH}')
    print(f'Metadata saved to {INDUSTRY_MODEL_METADATA_PATH}')
    print(f'Industries trained: {industries_trained}')
    print(json.dumps({k: v for k, v in all_metrics.items()}, indent=2))


if __name__ == '__main__':
    main()
