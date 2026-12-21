# Blood report overview: draft format

This is an **incomplete research prototype**, not a clinical decision support system. It uses the confirmed results already stored in the browser, does not send reports elsewhere, and must not be used for diagnosis, triage or treatment. The dashboard shows the overview and its JSON. It does not replace the existing report table or opt-in research model interface.

`buildReportResult(report, history, context)` returns:

```json
{
  "values": [{"code":"HGB","name":"Hemoglobin","value":12,"unit":"g/dL","reference_range":{"low":12,"high":16,"source":"report"},"status":"normal","explanation":"Compare this measurement with the range printed on the report."}],
  "clinical_scores": [{"id":"hba1c","status":"unavailable","note":"A confirmed HbA1c result is needed."}],
  "patterns": [],
  "model_risk": [{"model":"kidney","status":"unavailable","probability":null,"band":null,"limited":true,"drivers":[],"note":"The saved result may use the older kidney model or its version is unknown."}],
  "trends": [],
  "next_steps": [{"urgency":"not_assessed","text":"Discuss the report and any concerns with a qualified clinician."}],
  "confidence": {"missing":["Report-specific clinical context and other tests may be missing."],"unconfirmed_units":[],"note":"Wellness information, not a diagnosis. Discuss with a doctor."}
}
```

- Values and ranges come from reviewed stored data; this prototype does not call generic ranges Indian ranges. An unconfirmed unit or absent report range produces `unknown`. The generic values in `meta.ts` are not a clinician-approved Indian reference table and are not used as fallback. Reports saved before the fixed reader do not generate overview scores, patterns, trends or model outputs until re-uploaded and reviewed.
- Pattern rules in `web/app/lib/report/result-rules.ts` require all listed findings to be abnormal using confirmed, report-provided ranges. They describe co-occurrence, not a diagnosis. This is not a comprehensive clinical pattern engine.
- HbA1c describes test ranges, not a diagnosis. eGFR requires explicitly supplied age at the time of that report and sex; the dashboard currently does not supply these. An eGFR category is not a CKD diagnosis. FIB-4 additionally requires explicit clinician-confirmed eligibility and is restricted here to ages 35–65. Both are unavailable in the dashboard until those inputs and the clinical workflow exist.
- WHO heart risk, anemia classification, lipid treatment targets, critical thresholds, risk bands and specialist urgency are deliberately unavailable. They need a clinician-reviewed specification, appropriate patient context and validation; no values or recommendations are fabricated. The listed patterns are not sufficient to diagnose metabolic syndrome, fatty liver, or a deficiency.
- Model outputs are shown only if previously saved after opt-in. They are research outputs and `limited` is conservatively true. The candidate kidney model is installed for local testing, while its calibration and performance on actual uploaded partial reports have not been established. The live Render bundle remains unchanged. Contributions describe the model score, not medical causation; no risk bands are assigned.
- Trends compare the last earlier report with matching confirmed markers and units. An outside-range warning uses each report's own range and is not a severity or urgency determination. Reports from different people should not be combined.
- Urine ACR is excluded from `values` because this view is blood-only. The existing kidney research model predicts an abnormal urine ACR and is not a blood-only diagnostic test.

## Rules and sources

Prototype thresholds, feature labels, pattern triggers, and their published sources are in `web/app/lib/report/result-rules.ts`. Existing report parsing and API validation have separate technical unit conversions and numerical bounds; these are not clinical thresholds. A clinical reviewer must approve any added ranges, thresholds, age restrictions, patient eligibility, and urgency advice before the overview is used for patient care.

## Historical data and testing

Existing reports are not automatically reparsed or sent for model inference. Saved rows may include manual edits, and silently replacing them can corrupt reviewed values; original PDFs may also be missing. A future migration must re-extract an available original, show differences, preserve manual corrections, and receive the user's permission before sending health data to a model server. Reports on individual users' devices cannot be rerun from this workspace.

Run `node --test tests/report-result.test.cjs` from `web`. The 21 synthetic cases cover pattern triggers, incomplete reports, HbA1c boundaries, input gating, trends, unconfirmed units, legacy reports and the blood-only filter. These tests check software behavior; they do not establish clinical validity.
