// Display information for each catalog test (codes match catalog.json, copied from api/catalog.json).
// Fallback ranges are typical adult ranges in the canonical unit. They are only used when the
// uploaded report does not print its own range, and the UI says so.

export type Category =
  | 'Blood count'
  | 'Sugar'
  | 'Lipids'
  | 'Liver'
  | 'Kidney'
  | 'Iron'
  | 'Thyroid'
  | 'Vitamins & minerals'
  | 'Electrolytes';

export type Meta = {
  short: string; // short display name
  cat: Category;
  about: string; // plain-language description, not advice
  low: number | null; // fallback range, canonical unit
  high: number | null;
  extra?: string[]; // extra name aliases seen on real reports
  dec: number; // display decimals
};

export const META: Record<string, Meta> = {
  HGB: { short: 'Hemoglobin', cat: 'Blood count', about: 'The protein in red blood cells that carries oxygen.', low: 12, high: 17, dec: 1, extra: ['Haemoglobin (Hb)', 'Hemoglobin (Hb)', 'HB'] },
  RBC: { short: 'Red blood cells', cat: 'Blood count', about: 'How many red blood cells are in a set volume of blood.', low: 4, high: 5.9, dec: 2, extra: ['Red Blood Cell Count', 'Total RBC count', 'RBC Count', 'Erythrocyte count'] },
  HCT: { short: 'Hematocrit', cat: 'Blood count', about: 'The share of your blood volume made up of red cells.', low: 36, high: 50, dec: 1, extra: ['Haematocrit (PCV)', 'Hematocrit (HCT)', 'HCT'] },
  MCV: { short: 'MCV', cat: 'Blood count', about: 'The average size of your red blood cells.', low: 80, high: 100, dec: 1, extra: ['Mean Corpuscular Volume', 'Mean Cell Volume'] },
  MCH: { short: 'MCH', cat: 'Blood count', about: 'The average amount of hemoglobin in each red cell.', low: 27, high: 33, dec: 1, extra: ['Mean Corpuscular Hemoglobin', 'Mean Cell Hemoglobin'] },
  MCHC: { short: 'MCHC', cat: 'Blood count', about: 'How concentrated hemoglobin is inside red cells.', low: 32, high: 36, dec: 1, extra: ['Mean Corpuscular Hemoglobin Concentration', 'Mean Cell Hemoglobin Concentration'] },
  RDW: { short: 'RDW', cat: 'Blood count', about: 'How much red cell sizes vary from one another.', low: 11.5, high: 14.5, dec: 1, extra: ['Red Cell Distribution Width', 'RDW CV', 'R.D.W'] },
  PLT: { short: 'Platelets', cat: 'Blood count', about: 'Cell fragments that help blood clot.', low: 150000, high: 450000, dec: 0, extra: ['Platelet Count', 'Platelet'] },
  WBC: { short: 'White blood cells', cat: 'Blood count', about: 'Cells of the immune system that help fight infection.', low: 4000, high: 11000, dec: 0, extra: ['White Blood Cell Count', 'Total WBC count', 'WBC Count', 'Leucocyte count', 'Leukocyte count', 'Total Leukocyte Count (TLC)'] },
  NEUT: { short: 'Neutrophils', cat: 'Blood count', about: 'The most common white blood cell, often first to respond to infection.', low: 40, high: 75, dec: 0, extra: ['Neutrophils', 'Neutrophil', 'Polymorphs'] },
  LYMPH: { short: 'Lymphocytes', cat: 'Blood count', about: 'White blood cells involved in longer-term immune responses.', low: 20, high: 45, dec: 0, extra: ['Lymphocytes', 'Lymphocyte'] },
  MONO: { short: 'Monocytes', cat: 'Blood count', about: 'White blood cells that clear debris and help fight infection.', low: 2, high: 10, dec: 0, extra: ['Monocytes', 'Monocyte'] },
  EOS: { short: 'Eosinophils', cat: 'Blood count', about: 'White blood cells linked with allergies and some infections.', low: 1, high: 6, dec: 0, extra: ['Eosinophils', 'Eosinophil'] },
  BASO: { short: 'Basophils', cat: 'Blood count', about: 'A small group of white blood cells involved in inflammation.', low: 0, high: 2, dec: 0, extra: ['Basophils', 'Basophil'] },
  GLU_F: { short: 'Fasting glucose', cat: 'Sugar', about: 'Blood sugar measured after not eating, usually for 8 hours or more.', low: 70, high: 99, dec: 0, extra: ['Glucose Fasting', 'Glucose, Fasting', 'Fasting Plasma Glucose (FPG)', 'Plasma Glucose Fasting', 'Glucose (Fasting)'] },
  GLU_R: { short: 'Random glucose', cat: 'Sugar', about: 'Blood sugar measured at any time of day.', low: 70, high: 140, dec: 0, extra: ['Glucose Random', 'Glucose, Random', 'Glucose (Random)', 'Glucose', 'Blood Glucose', 'Plasma Glucose'] },
  HBA1C: { short: 'HbA1c', cat: 'Sugar', about: 'Average blood sugar over roughly the last 2 to 3 months.', low: 4, high: 5.6, dec: 1, extra: ['Hemoglobin A1c', 'Haemoglobin A1c', 'Glycated Haemoglobin', 'A1c'] },
  CHOL: { short: 'Total cholesterol', cat: 'Lipids', about: 'All the cholesterol carried in your blood.', low: null, high: 200, dec: 0, extra: ['Total Cholesterol', 'Cholesterol, Total', 'Cholesterol'] },
  HDL: { short: 'HDL', cat: 'Lipids', about: 'Often called good cholesterol; it carries cholesterol away to the liver.', low: 40, high: null, dec: 0, extra: ['HDL Cholesterol', 'HDL-Cholesterol', 'Cholesterol HDL', 'HDL Cholesterol Direct'] },
  LDL: { short: 'LDL', cat: 'Lipids', about: 'Often called bad cholesterol; higher levels are linked to heart risk.', low: null, high: 100, dec: 0, extra: ['LDL Cholesterol', 'LDL-Cholesterol', 'Cholesterol LDL', 'LDL Cholesterol Direct', 'LDL Cholesterol (Calculated)'] },
  TG: { short: 'Triglycerides', cat: 'Lipids', about: 'A type of fat in the blood that rises after meals.', low: null, high: 150, dec: 0, extra: ['Triglycerides'] },
  VLDL: { short: 'VLDL', cat: 'Lipids', about: 'A lipoprotein that mainly carries triglycerides.', low: 5, high: 40, dec: 0, extra: ['VLDL Cholesterol', 'Cholesterol VLDL'] },
  ALT: { short: 'ALT', cat: 'Liver', about: 'A liver enzyme; higher levels can show liver cells are stressed.', low: 7, high: 56, dec: 0, extra: ['SGPT/ALT', 'ALT (SGPT)', 'Alanine Transaminase'] },
  AST: { short: 'AST', cat: 'Liver', about: 'An enzyme found in the liver, heart and muscles.', low: 10, high: 40, dec: 0, extra: ['SGOT/AST', 'AST (SGOT)', 'Aspartate Transaminase'] },
  ALP: { short: 'ALP', cat: 'Liver', about: 'An enzyme from the liver and bones.', low: 44, high: 147, dec: 0, extra: ['Alkaline Phosphatase'] },
  GGT: { short: 'GGT', cat: 'Liver', about: 'A liver enzyme often read alongside ALP.', low: 0, high: 60, dec: 0, extra: ['Gamma GT', 'Gamma-Glutamyl Transferase'] },
  BILI_T: { short: 'Total bilirubin', cat: 'Liver', about: 'A yellow substance made when old red cells break down.', low: 0.1, high: 1.2, dec: 2, extra: ['Bilirubin Total', 'Bilirubin, Total', 'Total Bilirubin', 'Serum Bilirubin Total'] },
  BILI_D: { short: 'Direct bilirubin', cat: 'Liver', about: 'The part of bilirubin already processed by the liver.', low: 0, high: 0.3, dec: 2, extra: ['Bilirubin Direct', 'Bilirubin, Direct', 'Direct Bilirubin', 'Bilirubin Conjugated'] },
  ALB: { short: 'Albumin', cat: 'Liver', about: 'The main protein made by the liver.', low: 3.5, high: 5, dec: 1, extra: ['Serum Albumin'] },
  PROT: { short: 'Total protein', cat: 'Liver', about: 'All the protein in your blood, including albumin.', low: 6, high: 8.3, dec: 1, extra: ['Total Protein', 'Protein, Total'] },
  CREA: { short: 'Creatinine', cat: 'Kidney', about: 'A waste product filtered by the kidneys.', low: 0.6, high: 1.3, dec: 2, extra: ['Creatinine, Serum'] },
  UREA: { short: 'Urea', cat: 'Kidney', about: 'A waste product from protein breakdown, cleared by the kidneys.', low: 15, high: 45, dec: 0, extra: ['Blood Urea'] },
  BUN: { short: 'BUN', cat: 'Kidney', about: 'The nitrogen part of urea in the blood.', low: 7, high: 20, dec: 0, extra: ['Blood Urea Nitrogen', 'Urea Nitrogen'] },
  URIC: { short: 'Uric acid', cat: 'Kidney', about: 'A waste product from purines in food and cells.', low: 3.5, high: 7.2, dec: 1, extra: ['Uric Acid'] },
  EGFR: { short: 'eGFR', cat: 'Kidney', about: 'An estimate of how well the kidneys filter blood.', low: 60, high: null, dec: 0, extra: ['Estimated GFR', 'GFR'] },
  UACR: { short: 'Urine ACR', cat: 'Kidney', about: 'Albumin in urine compared with creatinine.', low: null, high: 30, dec: 1, extra: ['Microalbumin/Creatinine Ratio', 'Urine Albumin/Creatinine Ratio'] },
  FERR: { short: 'Ferritin', cat: 'Iron', about: 'A protein that stores iron; it reflects your iron reserves.', low: 20, high: 300, dec: 0 },
  IRON: { short: 'Serum iron', cat: 'Iron', about: 'Iron currently circulating in the blood.', low: 60, high: 170, dec: 0, extra: ['Iron, Serum'] },
  TIBC: { short: 'TIBC', cat: 'Iron', about: 'How much iron the blood could carry.', low: 250, high: 450, dec: 0, extra: ['Total Iron Binding Capacity'] },
  TSH: { short: 'TSH', cat: 'Thyroid', about: 'A hormone from the pituitary that tells the thyroid how hard to work.', low: 0.4, high: 4, dec: 2, extra: ['Thyroid Stimulating Hormone', 'TSH Ultrasensitive', 'TSH (Ultrasensitive)'] },
  T3: { short: 'T3', cat: 'Thyroid', about: 'An active thyroid hormone.', low: 80, high: 200, dec: 0, extra: ['Triiodothyronine', 'Triiodothyronine (T3)', 'T3 Total'] },
  T4: { short: 'T4', cat: 'Thyroid', about: 'The main hormone made by the thyroid.', low: 5, high: 12, dec: 1, extra: ['Thyroxine', 'Thyroxine (T4)', 'T4 Total'] },
  VITD: { short: 'Vitamin D', cat: 'Vitamins & minerals', about: 'Helps the body absorb calcium and supports bones and muscles.', low: 30, high: 100, dec: 1, extra: ['25-Hydroxy Vitamin D', '25 Hydroxy Vitamin D', 'Vitamin D Total', 'Vitamin D3', '25(OH) Vitamin D', 'Vitamin D, 25-Hydroxy'] },
  B12: { short: 'Vitamin B12', cat: 'Vitamins & minerals', about: 'Needed for nerves and for making red blood cells.', low: 200, high: 900, dec: 0, extra: ['Vitamin B-12', 'Vit B12', 'Vitamin B 12', 'Cyanocobalamin'] },
  CALC: { short: 'Calcium', cat: 'Vitamins & minerals', about: 'A mineral for bones, muscles, nerves and the heart.', low: 8.5, high: 10.5, dec: 1, extra: ['Calcium, Serum', 'Calcium Total'] },
  SODIUM: { short: 'Sodium', cat: 'Electrolytes', about: 'A salt that helps control fluid balance and nerves.', low: 135, high: 145, dec: 0, extra: ['Sodium (Na+)', 'Na+'] },
  POTASSIUM: { short: 'Potassium', cat: 'Electrolytes', about: 'A salt that keeps nerves, muscles and the heart working.', low: 3.5, high: 5, dec: 1, extra: ['Potassium (K+)', 'K+'] },
};

export const CATEGORIES: Category[] = ['Blood count', 'Sugar', 'Lipids', 'Liver', 'Kidney', 'Iron', 'Thyroid', 'Vitamins & minerals', 'Electrolytes'];
