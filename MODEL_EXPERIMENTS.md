# Exploratory NHANES model experiments

These are research experiments, not clinical models and do not establish accuracy for individual patients. The kidney candidate has been installed in the local model directory for research testing; the deployed Render secret bundle is unchanged.

## Reproduce

The existing `nhanes-csv-all/2017-2020_prepandemic` and `nhanes-csv-all/2021-2023` folders are needed for the kidney experiment. Download additional public CDC files and then run:

```sh
.venv/bin/python tools/download_nhanes_experiments.py
.venv/bin/python tools/experiment_kidney.py
.venv/bin/python tools/experiment_heart_mortality.py
.venv/bin/python -m pytest -q tests/test_model_experiments.py
```

Downloads live under ignored `ml/data/`; candidate artifacts and aggregate results live under ignored `ml/models/`. The downloader prints SHA-256 hashes; this run's manifest is `ml/data/nhanes-experiments-sha256.txt`. Existing files are reused; `--check` verifies that they exist but does not compare against an independently supplied official checksum.

## Kidney: 2021–2023 temporal comparison

The baseline and candidate use the same 6,172 later-cycle eligible participants. The previously trained calibrated kidney model obtained AUROC 0.7554; the candidate obtained 0.7814. The original local model is backed up under `ml/models/kidney-baseline-backup`. The local experimental bundle is `.local/healthchain-models-kidney-experimental.b64`; it has not been uploaded. In the subgroup with both blood pressure and diabetes information, AUROC was 0.7564 versus 0.7826 (5,792 people); in the remaining 380 people it was 0.7105 versus 0.7326. These subgroup comparisons are exploratory.

The candidate uses age, sex, systolic and diastolic blood pressure, HbA1c, self-reported diabetes, BMI, creatinine and CKD-EPI 2021 eGFR. Blood pressure is the mean of available positive oscillometric readings 1–3. DIQ010 yes and no are coded as 1 and 0; borderline, refused, unknown and missing are missing. The target is urine ACR ≥30. The 2017–2020 training/holdout split and 2021–2023 test cycle match the existing pipeline. The old test cycle was already examined and is now also used for model selection, so it is not a fresh, untouched final validation set. Neither survey weights nor design-based confidence intervals are used, and performance on actual partial uploads is not established.

The saved candidate's operating threshold still comes from training out-of-fold predictions; it has not been reselected on the earlier holdout. The blood-report frontend does not yet collect blood pressure, diabetes history or BMI, so its candidate predictions are marked limited when these fields are absent. An API request may provide these fields explicitly, but that does not establish clinical validity.

Results: `ml/models/kidney-experiment/comparison.json`. Sources: [2017–2020 BPXO](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_BPXO.htm), [2021–2023 BPXO](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/BPXO_L.htm), [2021–2023 DIQ](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/DIQ_L.htm).

## Heart-disease mortality: separate target and experiment

This is **death with diseases of the heart as the underlying cause within 120 months of the exam**, not all heart attacks, strokes, cardiovascular events, or a replacement lipid-panel predictor. Public-use mortality linkage follows through 2019; later 2022 linkage is restricted to approved projects. Public-use follow-up and underlying cause have been perturbed for some records. The later public cycles are downloaded but excluded from the binary ten-year experiment because many participants lack ten years of follow-up. Participants with unknown outcomes before ten years are excluded; known deaths from other causes within the period are non-events for this endpoint.

Training uses 1999–2004 (15,851 people), early-stopping validation uses 2005–2006 (5,332), and the held-out temporal test is 2007–2008 (5,989; 197 events). The 2007–2008 unweighted results:

| Model | AUROC | Average precision | Brier score |
|---|---:|---:|---:|
| Age-only logistic regression | 0.8601 | 0.1606 | 0.02933 |
| LightGBM: age, sex, blood pressure, smoking, diabetes, eGFR | 0.8675 | 0.1536 | 0.02956 |
| Same plus total cholesterol, HDL, LDL, triglycerides | 0.8720 | 0.1536 | 0.02945 |

The full model's AUROC is 0.0118 above age alone and 0.0044 above the non-lipid model. Ordinary paired participant-bootstrap 95% intervals are 0.0003–0.0235 and 0.0002–0.0087 respectively; these ignore the NHANES sampling design and are not design-based inference. LDL and triglycerides are missing for approximately 55% and 54% of the held-out test set. HDL assay methods changed across cycles. The 1999–2000 and 2005–2006 creatinine values use CDC's cycle-specific corrections; 2001–2002 and 2003–2004 use CDC's published no-correction guidance, and the 2007–2008 release already reflects its instrument adjustment. The candidate is uncalibrated and not independently validated for clinical use.

Results: `ml/models/heart-mortality-experiment/metrics.json`. Sources: [CDC linkage availability and restrictions](https://www.cdc.gov/nchs/linked-data/mortality-files/index.html), [public-use mortality data dictionary](https://www.cdc.gov/nchs/data/datalinkage/public-use-linked-mortality-files-data-dictionary.pdf), [1999–2000 creatinine](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/1999/DataFiles/LAB18.htm), [2005–2006 creatinine](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2005/DataFiles/BIOPRO_D.htm).
