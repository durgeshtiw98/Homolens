# HealthChain research demo

The frontend is a synthetic-data prototype. The FastAPI prediction endpoint is an **unauthenticated, local research demo**: do not deploy it publicly, submit real patient data, or use its predictions for clinical decisions. It does not upload or store inputs; it runs the model on the API host, so this is not browser-only inference.

## Train

With the supplied `nhanes-csv-all` files in the project root:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python train_models.py --data nhanes-csv-all/2017-2020_prepandemic --test-data nhanes-csv-all/2021-2023
```

The script holds out approximately 20% of people from the older cycle before training and uses the later cycle for temporal testing. Each model uses cross-validation, randomly masked training features, and an isotonic calibrator fitted on out-of-fold predictions. It writes model files, calibration tables, metrics, and `summary.json` to `models/`, which is excluded from version control. Input NHANES files are also ignored. The API loads the JSON calibration tables; it does not load pickle files.

The ferritin model excludes known pregnancies; some participants' pregnancy status is unavailable. Its 2021–23 evaluation covers adult women 18–49 only. No model has Indian validation. Metrics are unweighted and confidence intervals are ordinary participant bootstraps, not design-based NHANES estimates. Missingness, selection into NHANES lab subsamples, differences between patients and survey participants, and calibration on partial reports all limit interpretation. The later-cycle ferritin and other test populations differ; the model results do not establish clinical usefulness. The output thresholds were selected on training-cycle out-of-fold predictions, and may not achieve their intended sensitivity in other populations. Feature contributions are model log-odds attributions, not causal explanations. Do not tune on the 2021–23 cycle after examining these results.

## API

```bash
source .venv/bin/activate
uvicorn api.main:app --host 127.0.0.1 --port 8000
```

Visit `http://127.0.0.1:8000/docs` for the schema. `GET /health` reports loaded models. Test with synthetic data:

```bash
curl -X POST http://127.0.0.1:8000/v1/predict \
  -H 'Content-Type: application/json' \
  -d '{"age":45,"sex":"female","features":{"hemoglobin":11.6,"mcv":79,"rdw":15.1,"creatinine":0.8},"recent_tests":[]}'
```

Input units must match the API schema: for example hemoglobin g/dL, platelets and WBC in thousands/uL, creatinine mg/dL, and MCV fL. The catalog stores platelet/WBC counts per uL; divide those catalog values by 1,000 before using this endpoint. BMI is kg/m², waist is cm, glucose/lipids are mg/dL, albumin is g/dL, and liver enzymes are U/L. The API computes CKD-EPI 2021 eGFR from creatinine, age and sex. Age is restricted to 18–80 because NHANES top-codes age at 80. Use `recent_tests` to report a recent HbA1c, ferritin, lipid panel or urine ACR. HbA1c and lipid values provided in `features` also suppress their corresponding suggestions. Known pregnancy suppresses the ferritin model. The API returns research scores and feature contributions; it does not make diagnoses, assign clinical risk bands, or prescribe tests. Browser origins default to localhost:3000 and 127.0.0.1:3000; `HEALTHCHAIN_ALLOWED_ORIGINS` is a comma-separated override.

Run checks with `python -m pytest -q`. The frontend remains a separate synthetic-data prototype; see `web/README.md`. Its Your Insights panel calls the API using only the bundled synthetic example report.
