/** Research summary rules. Thresholds must be clinically reviewed before patient use. */
export const RESULT_RULES = {
  hba1c: {
    prediabetes: 5.7, diabetes: 6.5,
    source: 'NIDDK: Diabetes & Prediabetes Tests',
    url: 'https://www.niddk.nih.gov/health-information/professionals/clinical-tools-patient-management/diabetes/diabetes-prediabetes',
  },
  egfr: {
    source: 'National Kidney Foundation: CKD-EPI creatinine equation (2021)',
    url: 'https://www.kidney.org/ckd-epi-creatinine-equation-2021',
    adultAge: 18, maximumAge: 120, coefficient: 142, ageFactor: 0.9938, highExponent: -1.2,
    female: { k: 0.7, exponent: -0.241, factor: 1.012 }, male: { k: 0.9, exponent: -0.302, factor: 1 },
    bands: [{ min: 90, label: 'G1' }, { min: 60, label: 'G2' }, { min: 45, label: 'G3a' }, { min: 30, label: 'G3b' }, { min: 15, label: 'G4' }, { min: 0, label: 'G5' }],
  },
  fib4: {
    source: 'AASLD: Noninvasive Assessment of Patients with MASLD',
    url: 'https://www.aasld.org/liver-fellow-network/core-series/clinical-pearls/spare-me-jab-noninvasive-assessment-patients-masld',
    minAge: 35, maxAge: 65, low: 1.3, high: 2.67,
  },
  patterns: [
    { id: 'iron_pattern', title: 'Low hemoglobin, MCV and ferritin', required: [['HGB','low'],['MCV','low'],['FERR','low']], source: 'NHLBI: Iron-deficiency anemia', url: 'https://www.nhlbi.nih.gov/health/anemia/iron-deficiency-anemia' },
    { id: 'b12_pattern', title: 'Low hemoglobin, high MCV and low B12', required: [['HGB','low'],['MCV','high'],['B12','low']], source: 'NHLBI: Anemia', url: 'https://www.nhlbi.nih.gov/health/anemia' },
    { id: 'kidney_values', title: 'Raised creatinine and urea', required: [['CREA','high'],['UREA','high']], source: 'NIDDK: Kidney Tests', url: 'https://www.niddk.nih.gov/health-information/kidney-disease/kidney-tests' },
    { id: 'thyroid_lipid_values', title: 'Raised TSH and cholesterol', required: [['TSH','high'],['CHOL','high']], source: 'NIDDK: Hypothyroidism', url: 'https://www.niddk.nih.gov/health-information/endocrine-diseases/hypothyroidism' },
    { id: 'metabolic_values', title: 'Raised glucose and triglycerides with low HDL', required: [['GLU_F','high'],['TG','high'],['HDL','low']], source: 'NHLBI: Metabolic Syndrome', url: 'https://www.nhlbi.nih.gov/health/metabolic-syndrome' },
  ] as { id: string; title: string; required: string[][]; source: string; url: string }[],
  featureNames: { age: 'Age', female: 'Sex used by the model', bmi: 'Body mass index', systolic_bp: 'Systolic blood pressure', diastolic_bp: 'Diastolic blood pressure', diabetes: 'Diabetes status', waist: 'Waist', glucose_fasting: 'Fasting glucose', glucose: 'Glucose', hba1c: 'HbA1c', triglycerides: 'Triglycerides', hdl: 'HDL', alt: 'ALT', ast: 'AST', uric_acid: 'Uric acid', hemoglobin: 'Hemoglobin', rbc: 'Red blood cells', hematocrit: 'Hematocrit', mcv: 'MCV', mch: 'MCH', mchc: 'MCHC', rdw: 'RDW', platelets: 'Platelets', wbc: 'White blood cells', creatinine: 'Creatinine', albumin: 'Albumin', egfr: 'Estimated GFR' } as Record<string, string>,
} as const;
