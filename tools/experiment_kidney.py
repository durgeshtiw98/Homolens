"""Exploratory kidney model; writes separate artifacts and never replaces deployed models."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import train_models as base  # noqa: E402

EXTRA = ROOT / 'ml/data/kidney-extra'
OUTPUT = ROOT / 'ml/models/kidney-experiment'
FEATURES = ['age', 'female', 'systolic_bp', 'diastolic_bp', 'hba1c', 'diabetes', 'bmi', 'creatinine', 'egfr']


def add_covariates(frame: pd.DataFrame, bp: pd.DataFrame, diq: pd.DataFrame) -> pd.DataFrame:
    """Mean available oscillometric readings; DIQ010 borderline/refused/unknown are missing."""
    sys_cols = [f'BPXOSY{i}' for i in (1, 2, 3)]
    dia_cols = [f'BPXODI{i}' for i in (1, 2, 3)]
    bp = bp[['SEQN', *sys_cols, *dia_cols]].copy()
    for columns, target in ((sys_cols, 'systolic_bp'), (dia_cols, 'diastolic_bp')):
        measurements = bp[columns].where((bp[columns] > 0) & (bp[columns] <= 300))
        bp[target] = measurements.mean(axis=1, skipna=True)
    diabetes = diq[['SEQN', 'DIQ010']].copy()
    diabetes['diabetes'] = diabetes['DIQ010'].map({1.0: 1.0, 2.0: 0.0})
    return frame.merge(bp[['SEQN', 'systolic_bp', 'diastolic_bp']], on='SEQN', how='left', validate='one_to_one').merge(
        diabetes[['SEQN', 'diabetes']], on='SEQN', how='left', validate='one_to_one')


def main() -> None:
    train_dir = ROOT / 'nhanes-csv-all/2017-2020_prepandemic'
    test_dir = ROOT / 'nhanes-csv-all/2021-2023'
    for folder, prefix, suffix in ((train_dir, 'P_', ''), (test_dir, '', '_L')):
        for stem in ('DEMO', 'ALB_CR', 'BIOPRO', 'GHB', 'BMX'):
            if not (folder / f'{prefix}{stem}{suffix}.csv').exists():
                raise FileNotFoundError(f'Missing required NHANES component {prefix}{stem}{suffix}')
    pre = base.load_cycle(base.TRAIN_FILES, train_dir)
    later = base.load_cycle(base.TEST_FILES, test_dir)
    pre = add_covariates(pre, pd.read_sas(EXTRA / 'hemolens-P_BPXO.xpt'), pd.read_sas(EXTRA / 'hemolens-P_DIQ.xpt'))
    later = add_covariates(later, pd.read_sas(EXTRA / 'hemolens-BPXO_L.xpt'), pd.read_sas(EXTRA / 'hemolens-DIQ_L.xpt'))
    held = np.random.default_rng(base.SEED).random(len(pre)) < 0.2
    spec = {**base.TARGETS['kidney'], 'features': FEATURES}
    OUTPUT.mkdir(parents=True, exist_ok=True)
    base.OUT = OUTPUT
    candidate = base.train_one('kidney', spec, pre[~held].copy(), {'holdout_2017_2020': pre[held].copy(), 'test_2021_2023': later}, False)

    rows, X, y, _ = base.make_xy(later, spec)
    baseline = ROOT / 'ml/models/kidney-baseline-backup'
    if not (baseline / 'kidney_metrics.json').exists():
        baseline = ROOT / 'models'
    old_metrics = json.loads((baseline / 'kidney_metrics.json').read_text())
    if 'systolic_bp' in old_metrics['features']:
        raise RuntimeError('Original kidney baseline not found. Restore its files to ml/models/kidney-baseline-backup before comparing.')
    old_cal = json.loads((baseline / 'kidney_calibrator.json').read_text())
    old_model = lgb.Booster(model_file=str(baseline / 'kidney.txt'))
    old_x = rows.reindex(columns=old_metrics['features']).to_numpy(dtype=float)
    old_scores = np.interp(old_model.predict(old_x, num_threads=1), old_cal['x'], old_cal['y'])
    candidate_model = lgb.Booster(model_file=str(OUTPUT / 'kidney.txt'))
    new_cal = json.loads((OUTPUT / 'kidney_calibrator.json').read_text())
    new_scores = np.interp(candidate_model.predict(X.reindex(columns=FEATURES).to_numpy(), num_threads=1), new_cal['x'], new_cal['y'])
    comparisons = {}
    for label, mask in {'all': np.ones(len(rows), dtype=bool), 'bp_and_diabetes_available': rows[['systolic_bp', 'diastolic_bp', 'diabetes']].notna().all(axis=1).to_numpy(), 'missing_bp_or_diabetes': ~rows[['systolic_bp', 'diastolic_bp', 'diabetes']].notna().all(axis=1).to_numpy()}.items():
        comparisons[label] = {'rows': int(mask.sum()), 'old_auroc': float(roc_auc_score(y[mask], old_scores[mask])), 'new_auroc': float(roc_auc_score(y[mask], new_scores[mask]))} if mask.sum() and np.unique(y[mask]).size == 2 else {'rows': int(mask.sum())}
    result = {'features': FEATURES, 'feature_definition': {'bp': 'mean of available positive oscillometric measurements 1–3', 'diabetes': 'DIQ010: yes=1, no=0, all other responses missing', 'egfr': 'CKD-EPI 2021 creatinine'}, 'candidate': candidate, 'comparison_2021_2023': comparisons, 'meets_exploratory_auc_0_80': comparisons['all']['new_auroc'] >= 0.80, 'warning': 'Exploratory, unweighted; the 2021–2023 cycle is used to select the model and is not an untouched final validation set. Do not use for clinical decisions.'}
    (OUTPUT / 'comparison.json').write_text(json.dumps(result, indent=2))
    print(json.dumps({'comparison_2021_2023': comparisons, 'meets_exploratory_auc_0_80': result['meets_exploratory_auc_0_80']}, indent=2))


if __name__ == '__main__':
    main()
