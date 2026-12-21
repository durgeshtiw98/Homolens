"""Exploratory 10-year heart-disease mortality experiment; never serves clinical predictions.

Uses 2019 public-use linkage: cycles 1999–2008 have a full ten-year window.
Training is 1999–2004, validation 2005–2006, and temporal test 2007–2008.
Data and model artifacts stay in ignored ml/data and ml/models directories.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from train_models import egfr_ckd_epi_2021  # noqa: E402

DATA = ROOT / 'ml/data/heart-mortality'
OUT = ROOT / 'ml/models/heart-mortality-experiment'
CYCLES = [
    (1999, 2000, '', 'Lab13', None, 'LAB13AM', 'LAB18'),
    (2001, 2002, '_B', 'L13_B', None, 'L13AM_B', 'L40_B'),
    (2003, 2004, '_C', 'L13_C', None, 'L13AM_C', 'L40_C'),
    (2005, 2006, '_D', 'TCHOL_D', 'HDL_D', 'TRIGLY_D', 'BIOPRO_D'),
    (2007, 2008, '_E', 'TCHOL_E', 'HDL_E', 'TRIGLY_E', 'BIOPRO_E'),
]
NONLIPID = ['age', 'female', 'systolic_bp', 'diastolic_bp', 'current_smoker', 'diabetes', 'egfr']
LIPIDS = ['total_cholesterol', 'hdl', 'ldl', 'triglycerides']


def read_file(name: str, columns: list[str]) -> pd.DataFrame:
    frame = pd.read_sas(DATA / f'{name}.xpt', format='xport')
    available = [c for c in columns if c in frame.columns]
    if not available:
        raise ValueError(f'{name}: none of the expected columns {columns} found')
    return frame[['SEQN', *available]]


def mortality_labels(frame: pd.DataFrame) -> pd.Series:
    """Exclude unknown cause or follow-up before 10 years; competing death is a non-event."""
    eligible = frame['ELIGSTAT'].eq(1) & frame['MORTSTAT'].isin([0, 1]) & frame['PERMTH_EXM'].notna() & frame['PERMTH_EXM'].ge(0)
    died_early = frame['MORTSTAT'].eq(1) & frame['PERMTH_EXM'].le(120)
    known_cause = frame['UCOD_LEADING'].isin([f'{code:03d}' for code in range(1, 11)])
    observed = eligible & ((frame['PERMTH_EXM'] >= 120) | (died_early & known_cause))
    observed &= ~(died_early & ~known_cause)
    outcome = pd.Series(np.nan, index=frame.index)
    outcome.loc[observed] = (died_early & frame['UCOD_LEADING'].eq('001')).loc[observed].astype(int)
    return outcome


def load_cycle(year: int, end: int, suffix: str, total_name: str, hdl_name: str | None, trig_name: str, bio_name: str) -> pd.DataFrame:
    demo = read_file(f'DEMO{suffix}', ['RIDAGEYR', 'RIAGENDR'])
    files = [
        (f'BPX{suffix}', [f'BPX{kind}{i}' for kind in ('SY', 'DI') for i in (1, 2, 3)]),
        (f'SMQ{suffix}', ['SMQ020', 'SMQ040']), (f'DIQ{suffix}', ['DIQ010']),
        (total_name, ['LBXTC', 'LBDHDL', 'LBXHDD']),
        (trig_name, ['LBDLDL', 'LBXTR']), (bio_name, ['LBXSCR', 'LBDSCR']),
    ]
    if hdl_name:
        files.append((hdl_name, ['LBDHDD']))
    for name, columns in files:
        part = read_file(name, columns)
        duplicate = (set(part.columns) & set(demo.columns)) - {'SEQN'}
        if duplicate:
            raise ValueError(f'Duplicate fields in {name}: {duplicate}')
        demo = demo.merge(part, on='SEQN', how='left', validate='one_to_one')
    mortality = pd.read_fwf(DATA / f'NHANES_{year}_{end}_MORT_2019_PUBLIC.dat', colspecs=[(0, 6), (14, 15), (15, 16), (16, 19), (45, 48)], names=['SEQN', 'ELIGSTAT', 'MORTSTAT', 'UCOD_LEADING', 'PERMTH_EXM'], dtype={'UCOD_LEADING': 'string'})
    for field in ('SEQN', 'ELIGSTAT', 'MORTSTAT', 'PERMTH_EXM'):
        mortality[field] = pd.to_numeric(mortality[field], errors='coerce')
    demo = demo.merge(mortality, on='SEQN', how='left', validate='one_to_one')
    demo['target'] = mortality_labels(demo)
    demo['age'] = demo['RIDAGEYR'].clip(upper=80)
    demo['female'] = demo['RIAGENDR'].map({1: 0.0, 2: 1.0})
    for kind, target in (('SY', 'systolic_bp'), ('DI', 'diastolic_bp')):
        cols = [f'BPX{kind}{i}' for i in (1, 2, 3)]
        demo[target] = demo[cols].where((demo[cols] > 0) & (demo[cols] <= 300)).mean(axis=1)
    demo['diabetes'] = demo['DIQ010'].map({1: 1.0, 2: 0.0})
    demo['current_smoker'] = np.select([demo['SMQ020'].eq(2), demo['SMQ020'].eq(1) & demo['SMQ040'].isin([1, 2]), demo['SMQ020'].eq(1) & demo['SMQ040'].eq(3)], [0.0, 1.0, 0.0], default=np.nan)
    demo['total_cholesterol'] = demo['LBXTC']
    hdl = next(col for col in ('LBDHDD', 'LBXHDD', 'LBDHDL') if col in demo)
    demo['hdl'] = demo[hdl]
    demo['ldl'] = demo['LBDLDL']
    demo['triglycerides'] = demo['LBXTR']
    scr = demo['LBDSCR'] if year == 2001 else demo['LBXSCR']
    if year == 1999: scr = 1.013 * scr + 0.147
    if year == 2005: scr = 0.978 * scr - 0.016
    scr = scr.where(scr > 0)
    demo['egfr'] = egfr_ckd_epi_2021(scr, demo['age'], demo['female'].eq(1))
    demo['cycle'] = f'{year}-{end}'
    return demo[(demo['age'] >= 18) & demo['female'].notna() & demo['target'].notna()].copy()


def scores(y: np.ndarray, predicted: np.ndarray) -> dict:
    return {'rows': int(len(y)), 'events': int(y.sum()), 'event_rate': float(y.mean()), 'auroc': float(roc_auc_score(y, predicted)), 'auprc': float(average_precision_score(y, predicted)), 'brier': float(brier_score_loss(y, predicted))}


def paired_auroc_difference(y: np.ndarray, a: np.ndarray, b: np.ndarray, repetitions: int = 1000) -> dict:
    rng = np.random.default_rng(42)
    differences = []
    for _ in range(repetitions):
        index = rng.integers(0, len(y), len(y))
        if np.unique(y[index]).size == 2:
            differences.append(roc_auc_score(y[index], a[index]) - roc_auc_score(y[index], b[index]))
    return {'difference': float(roc_auc_score(y, a) - roc_auc_score(y, b)), 'bootstrap_95ci': [float(v) for v in np.percentile(differences, [2.5, 97.5])], 'bootstrap_type': 'unweighted participant-level; does not account for NHANES survey design'}


def main() -> None:
    data = pd.concat([load_cycle(*cycle) for cycle in CYCLES], ignore_index=True)
    train = data[data.cycle.isin(['1999-2000', '2001-2002', '2003-2004'])]
    valid = data[data.cycle.eq('2005-2006')]
    test = data[data.cycle.eq('2007-2008')]
    for name, subset in [('training', train), ('validation', valid), ('test', test)]:
        if subset.empty or subset.target.nunique() < 2: raise ValueError(f'{name} set has insufficient outcomes')
    outcome = test.target.to_numpy(dtype=int)
    metrics = {}
    predictions = {}
    age = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
    age.fit(train[['age']], train.target)
    predictions['age_only'] = age.predict_proba(test[['age']])[:, 1]
    metrics['age_only'] = scores(outcome, predictions['age_only'])
    OUT.mkdir(parents=True, exist_ok=True)
    for name, features in [('no_lipids', NONLIPID), ('with_lipids', NONLIPID + LIPIDS)]:
        model = lgb.LGBMClassifier(objective='binary', n_estimators=1500, learning_rate=.03, num_leaves=15, min_child_samples=75, lambda_l2=2, random_state=42, n_jobs=4, verbose=-1)
        model.fit(train[features], train.target, eval_set=[(valid[features], valid.target)], eval_metric='auc', callbacks=[lgb.early_stopping(75, verbose=False)])
        predicted = model.predict_proba(test[features])[:, 1]
        predictions[name] = predicted
        metrics[name] = {**scores(outcome, predicted), 'best_iteration': int(model.best_iteration_), 'features': features}
        model.booster_.save_model(str(OUT / f'{name}.txt'))
    comparisons = {'full_vs_age_only': paired_auroc_difference(outcome, predictions['with_lipids'], predictions['age_only']), 'full_vs_no_lipids': paired_auroc_difference(outcome, predictions['with_lipids'], predictions['no_lipids'])}
    result = {'endpoint': 'Underlying cause heart disease (UCOD_LEADING=001) within 120 months of MEC exam; competing known causes before 10 years are non-events.', 'linkage': '2019 public-use; follow-up and cause may be perturbed', 'train_cycles': ['1999-2000', '2001-2002', '2003-2004'], 'validation_cycle': '2005-2006', 'test_cycle': '2007-2008', 'cycle_counts': {str(k): {'rows': int(len(v)), 'events': int(v.target.sum())} for k, v in data.groupby('cycle')}, 'missing_fraction_test': test[NONLIPID + LIPIDS].isna().mean().to_dict(), 'test_metrics': metrics, 'paired_auroc_comparisons': comparisons, 'limitation': 'Exploratory unweighted evaluation, not calibrated or validated for clinical use. Full vs no-lipid comparison estimates incremental discrimination, not causality. Public-use mortality data are perturbed. Excluded later cycles because public follow-up ends in 2019.'}
    (OUT / 'metrics.json').write_text(json.dumps(result, indent=2))
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
