"""Train the four HealthChain "suggest a test" models with LightGBM.

Each model predicts whether a follow-up test that is NOT on the report would
come back abnormal. Values that ARE on the report are handled by plain rules
in the app, so no model learns its own label (no label leakage).

Train:  NHANES 2017 to March 2020 (pre-pandemic files, prefix P_), 80% of people
Test 1: the other 20% of 2017 to 2020 people, held out before any training
Test 2: NHANES August 2021 to August 2023 (suffix _L), touched once at the end

Data: put the NHANES files in ./data/nhanes as .xpt (from download_nhanes.py)
or as .csv (same names, e.g. P_DEMO.csv), or point --data at another folder.

Usage:
  python train_models.py                    # train all four, write ./models
  python train_models.py --only sugar       # one model
  python train_models.py --onnx             # also export ONNX for the browser
  python train_models.py --xgboost          # also train XGBoost and compare test AUROC
  python train_models.py --data nhanes-csv/2017-2020_prepandemic --test-data nhanes-csv/2021-2023
"""
import argparse
import json
import pathlib
import pickle
import time

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.isotonic import IsotonicRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.model_selection import StratifiedKFold

DATA = pathlib.Path("data/nhanes")
OUT = pathlib.Path("models")
SEED = 42

# NHANES column -> friendly name used everywhere in the app
COLUMNS = {
    "RIDAGEYR": "age", "RIAGENDR": "sex_code", "RIDRETH3": "ethnicity", "RIDEXPRG": "pregnant",
    "BMXBMI": "bmi", "BMXWAIST": "waist",
    "LBXGH": "hba1c", "LBXGLU": "glucose_fasting", "LBXSGL": "glucose",
    "LBXHGB": "hemoglobin", "LBXRBCSI": "rbc", "LBXHCT": "hematocrit", "LBXMCVSI": "mcv",
    "LBXMCHSI": "mch", "LBXMC": "mchc", "LBXRDW": "rdw", "LBXPLTSI": "platelets",
    "LBXWBCSI": "wbc", "LBXFER": "ferritin",
    "LBXTC": "total_chol", "LBDHDD": "hdl", "LBXTR": "triglycerides", "LBXTLG": "triglycerides",
    "LBXSCR": "creatinine", "LBXSATSI": "alt", "LBXSASSI": "ast", "LBXSAL": "albumin",
    "LBXSUA": "uric_acid", "URDACT": "uacr", "LBXSIR": "serum_iron", "LBXSTP": "total_protein",
}
TRAIN_FILES = ["P_DEMO", "P_BMX", "P_GHB", "P_GLU", "P_CBC", "P_FERTIN",
               "P_TCHOL", "P_HDL", "P_TRIGLY", "P_BIOPRO", "P_ALB_CR"]
TEST_FILES = ["DEMO_L", "BMX_L", "GHB_L", "GLU_L", "CBC_L", "FERTIN_L",
              "TCHOL_L", "HDL_L", "TRIGLY_L", "BIOPRO_L", "ALB_CR_L"]


def egfr_ckd_epi_2021(creat, age, female):
    """CKD-EPI 2021 creatinine equation (no race term). creat in mg/dL."""
    k = np.where(female, 0.7, 0.9)
    a = np.where(female, -0.241, -0.302)
    r = creat / k
    e = 142 * np.minimum(r, 1) ** a * np.maximum(r, 1) ** -1.2 * 0.9938 ** age
    return e * np.where(female, 1.012, 1.0)


def load_cycle(names, folder=None):
    """Read the .xpt or .csv files of one cycle and join them on SEQN."""
    folder = pathlib.Path(folder) if folder else DATA
    df = None
    for name in names:
        path = next((folder / f"{name}{ext}" for ext in (".xpt", ".XPT", ".csv")
                     if (folder / f"{name}{ext}").exists()), None)
        if path is None:
            print(f"  missing {name} in {folder} (skipped)")
            continue
        if path.suffix == ".csv":
            part = pd.read_csv(path)
        else:
            part = pd.read_sas(path, format="xport")
        keep = ["SEQN"] + [c for c in part.columns if c in COLUMNS]
        part = part[keep]
        df = part if df is None else df.merge(part, on="SEQN", how="left")
    if df is None:
        raise SystemExit("No NHANES files found. Run download_nhanes.py first.")
    df = df.rename(columns=COLUMNS)
    df["female"] = (df["sex_code"] == 2).astype(float)
    if {"creatinine", "age"} <= set(df.columns):
        df["egfr"] = egfr_ckd_epi_2021(df["creatinine"], df["age"], df["female"] == 1)
    return df


def col(df, name):
    return df[name] if name in df.columns else pd.Series(np.nan, index=df.index)


# Each target: who is included, how the label is made, which features the model may use.
TARGETS = {
    "sugar": dict(
        suggests="HbA1c test",
        population=lambda d: d["age"] >= 18,
        label=lambda d: col(d, "hba1c") >= 5.7,  # prediabetes or diabetes range
        needs="hba1c",
        features=["age", "female", "bmi", "waist", "glucose_fasting", "glucose", "triglycerides",
                  "hdl", "alt", "ast", "uric_acid", "hemoglobin", "wbc"],
    ),
    "iron": dict(
        suggests="iron studies (ferritin)",
        # Excludes known pregnancies; pregnancy status is not available for everyone.
        population=lambda d: (d["age"] >= 18) & (col(d, "pregnant") != 1),
        label=lambda d: col(d, "ferritin") < 15,
        needs="ferritin",
        features=["age", "female", "hemoglobin", "rbc", "hematocrit", "mcv", "mch", "mchc", "rdw", "platelets", "wbc"],
    ),
    "cholesterol": dict(
        suggests="lipid panel",
        population=lambda d: d["age"] >= 18,
        label=lambda d: (col(d, "total_chol") - col(d, "hdl")) >= 160,  # non-HDL cholesterol
        needs=["total_chol", "hdl"],
        features=["age", "female", "bmi", "waist", "glucose_fasting", "glucose", "hba1c", "alt",
                  "ast", "uric_acid", "creatinine"],
    ),
    "kidney": dict(
        suggests="urine albumin-to-creatinine ratio",
        population=lambda d: d["age"] >= 18,
        label=lambda d: col(d, "uacr") >= 30,  # albuminuria
        needs="uacr",
        features=["age", "female", "bmi", "egfr", "creatinine", "glucose_fasting", "glucose",
                  "hba1c", "albumin", "uric_acid"],
    ),
}

PARAMS = dict(
    objective="binary", learning_rate=0.03, num_leaves=15, min_child_samples=50,
    feature_fraction=0.8, bagging_fraction=0.8, bagging_freq=1, lambda_l2=1.0,
    n_estimators=3000, random_state=SEED, verbose=-1, n_jobs=4, metric="auc",
)


def make_xy(df, spec):
    needs = spec["needs"] if isinstance(spec["needs"], list) else [spec["needs"]]
    have_label = np.logical_and.reduce([col(df, n).notna() for n in needs])
    d = df[spec["population"](df) & have_label].copy()
    y = spec["label"](d).astype(int).to_numpy()
    feats = [f for f in spec["features"] if f in d.columns]
    return d, d[feats].astype(float), y, feats


def mask_features(X, y, rng, copies=2, p=0.3):
    """Add copies of the rows with random values hidden, so the model works on partial reports."""
    parts_x, parts_y = [X], [y]
    for _ in range(copies):
        m = X.copy()
        hide = rng.random(m.shape) < p
        hide[:, 0] = False  # keep age, it is always known
        m[hide] = np.nan
        parts_x.append(m)
        parts_y.append(y)
    return np.vstack(parts_x), np.concatenate(parts_y)


def sens_spec(y, p, thr):
    pred = p >= thr
    sens = (pred & (y == 1)).sum() / max((y == 1).sum(), 1)
    spec = (~pred & (y == 0)).sum() / max((y == 0).sum(), 1)
    return float(sens), float(spec)


def auroc_ci(y, p, rng, reps=500):
    stats = []
    n = len(y)
    for _ in range(reps):
        i = rng.integers(0, n, n)
        if y[i].min() != y[i].max():
            stats.append(roc_auc_score(y[i], p[i]))
    return [float(np.percentile(stats, 2.5)), float(np.percentile(stats, 97.5))]


def evaluate(yte, p, thr, test_rows, rng):
    """Metrics on one test set, using the threshold picked on training data."""
    s, sp = sens_spec(yte, p, thr)
    out = {
        "test_rows": int(len(yte)), "test_positive_rate": float(yte.mean()),
        "test_auroc": float(roc_auc_score(yte, p)), "test_auroc_95ci": auroc_ci(yte, p, rng),
        "test_auprc": float(average_precision_score(yte, p)),
        "test_brier": float(brier_score_loss(yte, p)),
        "test_sensitivity": s, "test_specificity": sp, "subgroups": {},
    }
    groups = {
        "female": test_rows["female"] == 1, "male": test_rows["female"] == 0,
        "age_18_44": test_rows["age"] < 45, "age_45_plus": test_rows["age"] >= 45,
        "nhanes_asian": col(test_rows, "ethnicity") == 6,  # Non-Hispanic Asian
    }
    for g, mask in groups.items():
        mask = mask.to_numpy()
        if mask.sum() >= 50 and yte[mask].min() != yte[mask].max():
            out["subgroups"][g] = {"rows": int(mask.sum()),
                                   "auroc": float(roc_auc_score(yte[mask], p[mask]))}
    return out


def train_one(name, spec, train_df, test_sets, onnx, xgb=False):
    """test_sets: {"holdout_2017_2020": df, "test_2021_2023": df}"""
    rng = np.random.default_rng(SEED)
    _, Xtr_df, ytr, feats = make_xy(train_df, spec)
    Xtr = Xtr_df.to_numpy()
    tests = {}
    for tname, tdf in test_sets.items():
        rows, Xte_df, yte, _ = make_xy(tdf, spec)
        tests[tname] = (rows, Xte_df.reindex(columns=feats).to_numpy(), yte)
    sizes = ", ".join(f"{t} {len(v[2])} rows ({v[2].mean() if len(v[2]) else 0:.1%} positive)"
                      for t, v in tests.items())
    print(f"\n[{name}] train {len(ytr)} rows ({ytr.mean():.1%} positive), {sizes}")

    # 5-fold cross-validation on the training cycle only: early stopping + out-of-fold predictions
    oof = np.zeros(len(ytr))
    best_iters = []
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    for fold, (a, b) in enumerate(skf.split(Xtr, ytr)):
        xa, ya = mask_features(Xtr[a], ytr[a], rng)
        m = lgb.LGBMClassifier(**PARAMS)
        m.fit(xa, ya, eval_set=[(Xtr[b], ytr[b])], eval_metric="auc",
              callbacks=[lgb.early_stopping(100, verbose=False)])
        best_iters.append(m.best_iteration_ or PARAMS["n_estimators"])
        oof[b] = m.predict_proba(Xtr[b])[:, 1]
    cv_auc = roc_auc_score(ytr, oof)

    # Calibration and threshold come from out-of-fold predictions, never from the test cycle
    iso = IsotonicRegression(out_of_bounds="clip").fit(oof, ytr)
    oof_cal = iso.predict(oof)
    pos = np.sort(oof_cal[ytr == 1])
    thr = float(pos[int(0.15 * len(pos))])  # about 85% sensitivity

    # Final model on the full training cycle
    n_iter = int(np.mean(best_iters))
    final = lgb.LGBMClassifier(**{**PARAMS, "n_estimators": n_iter})
    xa, ya = mask_features(Xtr, ytr, rng)
    final.fit(xa, ya)

    metrics = {"model": name, "suggests": spec["suggests"], "features": feats,
               "train_rows": int(len(ytr)), "train_positive_rate": float(ytr.mean()),
               "cv_auroc": float(cv_auc), "n_trees": n_iter, "threshold": thr}
    print(f"  CV AUROC (training data) {cv_auc:.3f}")
    metrics["tests"] = {}
    for tname, (rows, Xte, yte) in tests.items():
        if len(yte) and yte.min() != yte.max():
            p = iso.predict(final.predict_proba(Xte)[:, 1])
            m = evaluate(yte, p, thr, rows, rng)
            metrics["tests"][tname] = m
            print(f"  {tname}: AUROC {m['test_auroc']:.3f} "
                  f"(95% CI {m['test_auroc_95ci'][0]:.3f} to {m['test_auroc_95ci'][1]:.3f}) "
                  f"| sensitivity {m['test_sensitivity']:.2f} specificity {m['test_specificity']:.2f}")
        else:
            print(f"  {tname}: no usable rows")

    if xgb and metrics["tests"]:
        # Optional comparison: XGBoost with small trees on the same masked training rows
        from xgboost import XGBClassifier
        xm = XGBClassifier(n_estimators=n_iter, learning_rate=0.03, max_depth=4, subsample=0.8,
                           colsample_bytree=0.8, random_state=SEED, eval_metric="auc")
        t0 = time.time()
        xm.fit(xa, ya)
        metrics["xgboost_train_seconds"] = round(time.time() - t0, 2)
        for tname in metrics["tests"]:
            _, Xte, yte = tests[tname]
            auc = float(roc_auc_score(yte, xm.predict_proba(Xte)[:, 1]))
            metrics["tests"][tname]["xgboost_test_auroc"] = auc
            print(f"  XGBoost {tname} AUROC {auc:.3f}")

    OUT.mkdir(exist_ok=True)
    final.booster_.save_model(str(OUT / f"{name}.txt"))
    with open(OUT / f"{name}_calibrator.pkl", "wb") as f:
        pickle.dump(iso, f)
    (OUT / f"{name}_calibrator.json").write_text(json.dumps({
        "x": iso.X_thresholds_.tolist(), "y": iso.y_thresholds_.tolist()
    }, indent=2))
    (OUT / f"{name}_metrics.json").write_text(json.dumps(metrics, indent=2))

    if onnx:
        try:
            from onnxmltools import convert_lightgbm
            from onnxmltools.convert.common.data_types import FloatTensorType
            model = convert_lightgbm(final, initial_types=[("input", FloatTensorType([None, len(feats)]))],
                                     zipmap=False, target_opset=15)
            (OUT / f"{name}.onnx").write_bytes(model.SerializeToString())
            print(f"  ONNX saved ({name}.onnx)")
        except Exception as e:  # ONNX is optional
            print(f"  ONNX export skipped: {e}")
    return metrics


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=list(TARGETS))
    ap.add_argument("--onnx", action="store_true")
    ap.add_argument("--xgboost", action="store_true", help="also train XGBoost and compare")
    ap.add_argument("--data", help="folder with the 2017-2020 files (default data/nhanes)")
    ap.add_argument("--test-data", help="folder with the 2021-2023 files (default: same as --data)")
    ap.add_argument("--holdout", type=float, default=0.2,
                    help="share of 2017-2020 people held out as a second test set")
    args = ap.parse_args()
    print("Loading training cycle (2017 to March 2020)")
    full_df = load_cycle(TRAIN_FILES, args.data)
    # Hold out people (not rows) before any training, with a fixed seed so the split repeats
    held = np.random.default_rng(SEED).random(len(full_df)) < args.holdout
    train_df, holdout_df = full_df[~held].copy(), full_df[held].copy()
    print(f"  {len(train_df)} people for training, {len(holdout_df)} held out")
    print("Loading test cycle (2021 to 2023)")
    test_df = load_cycle(TEST_FILES, args.test_data or args.data)
    test_sets = {"holdout_2017_2020": holdout_df, "test_2021_2023": test_df}
    summary = {}
    for name, spec in TARGETS.items():
        if args.only and name != args.only:
            continue
        summary[name] = train_one(name, spec, train_df, test_sets, args.onnx, args.xgboost)
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2))
    print("\nSaved models and metrics in", OUT)


if __name__ == "__main__":
    main()
