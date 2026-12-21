# Liver and phenotypic age experiments

Research only. These results are not clinical diagnoses, validated Indian-population estimates, or a measure of a person's true age. Nothing in this experiment changes the website, API, deployment, or existing model bundle.

## Liver elastography experiments

Run `.venv/bin/python tools/download_liver_experiment.py` and `.venv/bin/python tools/experiment_liver.py`. The latter also requires the existing `nhanes-csv-all` 2017–March 2020 and 2021–2023 CSV files. The download script prints SHA-256 hashes for provenance, not independent authenticity verification. Artifacts and aggregate metrics are written to ignored `ml/models/liver-experiment`.

The experiments predict two separate scan-derived **proxy outcomes**: CAP ≥288 dB/m and liver stiffness ≥8 kPa. These are thresholds, not biopsy-confirmed steatosis or fibrosis. CAP thresholds vary across studies; stiffness is affected by conditions other than fibrosis. [AASLD guidance](https://pmc.ncbi.nlm.nih.gov/articles/PMC10735173/) discusses these limitations and cutoffs.

Eligible observations are adults with NHANES complete elastography exams (`LUAXSTAT == 1`) and a present, positive target value. [CDC](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_LUX.htm) defines a complete exam to include at least three hours fasting, at least ten measurements, and stiffness IQR/median below 30%. Tests use the separate 2021–2023 cycle. The training-cycle 80/20 split provides early stopping; the model is fit on the 80% portion only. No outcome thresholds, clinical decision cutoffs, or model calibration are fitted on the temporal test.

Inputs: age, ALT, AST, GGT, platelets (thousand/uL), serum glucose (mg/dL), triglycerides (mg/dL; fasting-subset assay), HDL (mg/dL), and BMI. Missing values are left missing. Features come from separate NHANES records joined once by SEQN; the targets and FibroScan quality values are not model inputs. Results are unweighted; NHANES survey sampling, item nonresponse and population differences limit generalization. No external Indian cohort was evaluated.

| Scan-derived outcome | Train / validation | Later-cycle test | LightGBM test AUROC | Test average precision |
| --- | ---: | ---: | ---: | ---: |
| CAP ≥288 dB/m | 6,213 / 1,554 | 5,525 | 0.846 | 0.727 |
| Stiffness ≥8 kPa | 6,214 / 1,554 | 5,526 | 0.779 | 0.413 |

On the same 4,939 later-cycle people with complete FIB-4 inputs, stiffness AUROC was 0.784 for LightGBM and 0.601 for FIB-4. The difference was 0.183 (ordinary paired participant bootstrap 95% interval 0.155–0.209). The interval does not account for the NHANES survey design. This is a comparison against an 8 kPa proxy in a general survey population, not proof of superiority for detecting biopsy-confirmed fibrosis or a head-to-head clinical outcome. LightGBM uses extra inputs unavailable to FIB-4.

In the temporal test, triglycerides were missing for about 49% of participants. An illustrative stress test hiding GGT, triglycerides, HDL and BMI for everyone reduced AUROC to 0.720 for CAP and 0.660 for stiffness. This synthetic masking is not an estimate of actual website performance. These models should not be integrated into patient-facing inference until calibration, real upload missingness, external population performance and clinical workflow are evaluated.

## PhenoAge research calculation

`tools/phenoage_research.py` implements a specific, named **ln(CRP in mg/dL)** variant of published phenotypic-age calculations. It requires all nine biomarkers and age, with explicit conversion from conventional report units. It rejects missing, non-finite, nonpositive (including CRP zero), and out-of-scope values. The function is numerically stable and does not infer missing biomarkers. It is not wired into the frontend.

The original [Levine paper](https://databeta.org/Levine-Clock-2018.pdf) lists CRP in mg/dL, while [a later published formula](https://bmjopen.bmj.com/content/13/11/e076746) explicitly uses ln(CRP in mg/dL). Published implementations disagree about CRP units, log transformations and some constants; for example, an available [BioAge preprocessing implementation](https://github.com/dayoonkwon/BioAge/blob/master/data-raw/nhanes_all.R) uses log(1 + CRP). This implementation explicitly records its variant and should not be claimed to be numerically equivalent to every published PhenoAge implementation. Agree on the intended source and verify against source-author test vectors before showing a number to users. The current report reader does not yet support CRP, and age currently is not stored per report.

The output is a mortality-associated research score expressed in years, not a direct measurement of biological age. Acute illness or inflammation can affect the inputs, and population-level prediction does not prove accuracy for an individual. Sharing or clinical claims need independent validation, including relevant Indian cohorts and a clear privacy workflow.

Run `.venv/bin/python -m pytest -q tests/test_liver_phenoage.py` for synthetic tests of labels, eligibility, FIB-4, formula units and invalid-input handling.
