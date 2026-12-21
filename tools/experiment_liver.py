"""Explore prediction of NHANES FibroScan measurements, not clinical diagnoses.

Train on 2017–March 2020 and evaluate on 2021–2023. Outputs are local,
ignored research artifacts and are never loaded by the deployed API.
"""
from __future__ import annotations

import json
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'nhanes-csv-all'
LUX = ROOT / 'ml/data/liver'
OUT = ROOT / 'ml/models/liver-experiment'
SEED = 42
FEATURES = ['age', 'alt', 'ast', 'ggt', 'platelets', 'glucose', 'triglycerides', 'hdl', 'bmi']
GROUPS = {
    'DEMO': {'RIDAGEYR': 'age'},
    'BIOPRO': {'LBXSATSI': 'alt', 'LBXSASSI': 'ast', 'LBXSGTSI': 'ggt', 'LBXSGL': 'glucose'},
    'CBC': {'LBXPLTSI': 'platelets'},
    'HDL': {'LBDHDD': 'hdl'},
    'TRIGLY': {'LBXTR': 'triglycerides'},
    'BMX': {'BMXBMI': 'bmi'},
}
TARGETS = {'cap_288': ('LUXCAPM', 288), 'stiffness_8': ('LUXSMED', 8)}


def load_cycle(folder: Path, prefix: str, suffix: str, lux_path: Path) -> pd.DataFrame:
    frame = None
    for stem, mapping in GROUPS.items():
        if stem == 'TRIGLY' and suffix == '_L':
            mapping = {'LBXTLG': 'triglycerides'}
        path = folder / f'{prefix}{stem}{suffix}.csv'
        part = pd.read_csv(path, usecols=['SEQN', *mapping]).rename(columns=mapping)
        frame = part if frame is None else frame.merge(part, on='SEQN', how='left', validate='one_to_one')
    scan = pd.read_sas(lux_path, format='xport')[['SEQN', 'LUAXSTAT', 'LUXCAPM', 'LUXSMED']]
    return frame.merge(scan, on='SEQN', how='left', validate='one_to_one')


def eligible(frame: pd.DataFrame, target_column: str, threshold: float) -> tuple[pd.DataFrame, np.ndarray]:
    if target_column not in ('LUXCAPM', 'LUXSMED'):
        raise ValueError('Unsupported FibroScan target')
    df = frame.loc[(frame.age >= 18) & (frame.LUAXSTAT == 1) & frame[target_column].notna() & (frame[target_column] > 0)].copy()
    return df, (df[target_column].to_numpy() >= threshold).astype(int)


def fib4(frame: pd.DataFrame) -> pd.Series:
    denominator = frame.platelets * np.sqrt(frame.alt.where(frame.alt > 0))
    return frame.age * frame.ast.where(frame.ast > 0) / denominator.where(denominator > 0)


def metrics(y: np.ndarray, scores: np.ndarray) -> dict:
    if len(np.unique(y)) < 2:
        raise ValueError('Both outcome classes are needed')
    return {'rows': len(y), 'positive': int(y.sum()), 'positive_rate': float(y.mean()),
            'auroc': float(roc_auc_score(y, scores)), 'average_precision': float(average_precision_score(y, scores)),
            'brier': float(brier_score_loss(y, scores))}


def paired_difference(y: np.ndarray, first: np.ndarray, second: np.ndarray, repeats: int = 500) -> dict:
    rng = np.random.default_rng(SEED)
    stats = []
    for _ in range(repeats):
        sample = rng.integers(0, len(y), len(y))
        if len(np.unique(y[sample])) == 2:
            stats.append(roc_auc_score(y[sample], first[sample]) - roc_auc_score(y[sample], second[sample]))
    return {'difference': float(roc_auc_score(y, first) - roc_auc_score(y, second)),
            'ordinary_bootstrap_95ci': np.quantile(stats, [0.025, 0.975]).tolist(),
            'note': 'Participant bootstrap; ignores NHANES survey design.'}


def main() -> None:
    earlier = load_cycle(DATA / '2017-2020_prepandemic', 'P_', '', LUX / 'P_LUX.xpt')
    later = load_cycle(DATA / '2021-2023', '', '_L', LUX / 'LUX_L.xpt')
    OUT.mkdir(parents=True, exist_ok=True)
    summary = {'warning': 'Exploratory, unweighted; FibroScan thresholds are proxy outcomes, not diagnoses. Not validated for clinical use or Indian patients.',
               'features': FEATURES, 'outcomes': {}}
    for name, (column, cutoff) in TARGETS.items():
        training, y = eligible(earlier, column, cutoff)
        test, yt = eligible(later, column, cutoff)
        train_idx, val_idx = train_test_split(np.arange(len(training)), test_size=0.2, random_state=SEED, stratify=y)
        x = training[FEATURES]
        model = lgb.LGBMClassifier(n_estimators=1500, learning_rate=0.03, num_leaves=15, min_child_samples=50,
                                   lambda_l2=1, random_state=SEED, n_jobs=4, verbosity=-1)
        model.fit(x.iloc[train_idx], y[train_idx], eval_set=[(x.iloc[val_idx], y[val_idx])], eval_metric='auc',
                  callbacks=[lgb.early_stopping(80, verbose=False)])
        scores = model.predict_proba(test[FEATURES])[:, 1]
        out = {'threshold': cutoff, 'target_field': column, 'training_rows': len(train_idx), 'validation_rows': len(val_idx),
               'validation': metrics(y[val_idx], model.predict_proba(x.iloc[val_idx])[:, 1]),
               'temporal_test': metrics(yt, scores), 'n_trees': model.best_iteration_,
               'test_feature_missing_fraction': {k: float(test[k].isna().mean()) for k in FEATURES}}
        # An illustrative partial-report mask; this is not a validated deployment distribution.
        partial = test[FEATURES].copy()
        partial[['ggt', 'triglycerides', 'hdl', 'bmi']] = np.nan
        out['illustrative_partial_test'] = metrics(yt, model.predict_proba(partial)[:, 1])
        if name == 'stiffness_8':
            f = fib4(test)
            ok = f.notna() & np.isfinite(f)
            fy, fs, ms = yt[ok.to_numpy()], f[ok].to_numpy(), scores[ok.to_numpy()]
            out['fib4_comparison'] = {'same_rows': len(fy), 'fib4_auroc': float(roc_auc_score(fy, fs)),
                                       'lightgbm_auroc': float(roc_auc_score(fy, ms)),
                                       'paired_auroc_difference': paired_difference(fy, ms, fs)}
        model.booster_.save_model(str(OUT / f'{name}.txt'))
        summary['outcomes'][name] = out
    (OUT / 'metrics.json').write_text(json.dumps(summary, indent=2) + '\n')
    print(json.dumps(summary, indent=2))


if __name__ == '__main__':
    main()
