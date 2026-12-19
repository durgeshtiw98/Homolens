// All values are synthetic demo data. Nothing here is a real patient.

export type Tone = 'ok' | 'low' | 'high';

export type HeroCard = { label: string; value: string; unit: string; tone: Tone; spark: number[] };

export const HERO_SETS: { chip: string; question: string; cards: HeroCard[] }[] = [
  {
    chip: 'Vitamin D',
    question: 'Why is my vitamin D low?',
    cards: [
      { label: 'Vitamin D', value: '18.5', unit: 'ng/mL', tone: 'low', spark: [12, 14, 13, 16, 18.5] },
      { label: 'Calcium', value: '9.4', unit: 'mg/dL', tone: 'ok', spark: [9.1, 9.3, 9.2, 9.5, 9.4] },
      { label: 'Vitamin B12', value: '210', unit: 'pg/mL', tone: 'low', spark: [260, 240, 230, 220, 210] },
      { label: 'Hemoglobin', value: '13.8', unit: 'g/dL', tone: 'ok', spark: [13.1, 13.4, 13.3, 13.6, 13.8] },
    ],
  },
  {
    chip: 'Hemoglobin',
    question: 'Is my hemoglobin okay?',
    cards: [
      { label: 'Hemoglobin', value: '13.8', unit: 'g/dL', tone: 'ok', spark: [12.9, 13.2, 13.5, 13.6, 13.8] },
      { label: 'MCV', value: '86', unit: 'fL', tone: 'ok', spark: [84, 85, 85, 86, 86] },
      { label: 'RDW', value: '13.4', unit: '%', tone: 'ok', spark: [14.2, 13.9, 13.7, 13.5, 13.4] },
      { label: 'RBC', value: '4.9', unit: 'mill/µL', tone: 'ok', spark: [4.6, 4.7, 4.8, 4.8, 4.9] },
    ],
  },
  {
    chip: 'What changed',
    question: 'What changed since my last report?',
    cards: [
      { label: 'Vitamin D', value: '+4.1', unit: 'ng/mL', tone: 'ok', spark: [10, 11, 12, 14, 18] },
      { label: 'LDL', value: '−12', unit: 'mg/dL', tone: 'ok', spark: [132, 125, 118, 110, 98] },
      { label: 'HbA1c', value: '−0.2', unit: '%', tone: 'ok', spark: [5.8, 5.7, 5.6, 5.5, 5.4] },
      { label: 'Vitamin B12', value: '−18', unit: 'pg/mL', tone: 'low', spark: [260, 250, 235, 228, 210] },
    ],
  },
];

export const SOURCES = [
  { name: 'City Lab PDF', when: 'Jan', value: '12.1', unit: 'ng/mL', label: 'Vitamin D', spark: [5, 7, 6, 9, 12] },
  { name: 'Phone photo', when: 'Mar', value: '13.2', unit: 'g/dL', label: 'Hemoglobin', spark: [13, 13.4, 12.9, 13.1, 13.2] },
  { name: 'Clinic portal', when: 'Jun', value: '110', unit: 'mg/dL', label: 'LDL', spark: [132, 128, 121, 115, 110] },
  { name: 'Printout', when: 'Sep', value: '5.5', unit: '%', label: 'HbA1c', spark: [5.8, 5.7, 5.7, 5.6, 5.5] },
  { name: 'Email attachment', when: 'Dec', value: '210', unit: 'pg/mL', label: 'Vitamin B12', spark: [260, 245, 238, 222, 210] },
];

export type Series = { key: string; name: string; unit: string; values: number[]; low: number; high: number; dec: number; note: string };

export const REPORT_DATES = ['Jan', 'Mar', 'Jun', 'Sep', 'Dec'];

export const SERIES: Series[] = [
  { key: 'vitd', name: 'Vitamin D', unit: 'ng/mL', values: [12.1, 14.4, 18.5, 24.2, 31.0], low: 30, high: 100, dec: 1, note: 'Rising steadily and entered the reference range in December.' },
  { key: 'hgb', name: 'Hemoglobin', unit: 'g/dL', values: [12.9, 13.2, 13.5, 13.8, 14.0], low: 13, high: 17, dec: 1, note: 'Moved from just under the range to comfortably inside it.' },
  { key: 'ldl', name: 'LDL cholesterol', unit: 'mg/dL', values: [132, 121, 110, 98, 94], low: 0, high: 100, dec: 0, note: 'Fell below the 100 mg/dL line in September and stayed there.' },
];

export type GraphNode = { id: string; name: string; value: string; unit: string; tone: Tone; x: number; y: number; reads: string; links: string[] };

// x / y are percentages inside the graph stage.
export const GRAPH_NODES: GraphNode[] = [
  { id: 'hgb', name: 'Hemoglobin', value: '13.8', unit: 'g/dL', tone: 'ok', x: 22, y: 20, reads: 'Carries oxygen. Often read together with MCV, RDW and iron studies.', links: ['mcv', 'rdw'] },
  { id: 'mcv', name: 'MCV', value: '86', unit: 'fL', tone: 'ok', x: 12, y: 52, reads: 'Average red cell size. Small or large cells point to different follow-up questions.', links: ['b12'] },
  { id: 'rdw', name: 'RDW', value: '13.4', unit: '%', tone: 'ok', x: 30, y: 82, reads: 'How varied red cell sizes are. Rises early when cell production changes.', links: [] },
  { id: 'b12', name: 'Vitamin B12', value: '210', unit: 'pg/mL', tone: 'low', x: 62, y: 86, reads: 'Needed to make red cells and keep nerves healthy. Low B12 can make red cells larger.', links: [] },
  { id: 'vitd', name: 'Vitamin D', value: '18.5', unit: 'ng/mL', tone: 'low', x: 88, y: 58, reads: 'Helps the body use calcium. Usually read alongside calcium.', links: ['ca'] },
  { id: 'ca', name: 'Calcium', value: '9.4', unit: 'mg/dL', tone: 'ok', x: 80, y: 18, reads: 'Mineral for bones, nerves and muscle. Read with vitamin D.', links: [] },
  { id: 'ldl', name: 'LDL', value: '98', unit: 'mg/dL', tone: 'ok', x: 50, y: 6, reads: 'Cholesterol linked to artery buildup. Read with HDL, triglycerides and HbA1c.', links: ['a1c'] },
  { id: 'a1c', name: 'HbA1c', value: '5.4', unit: '%', tone: 'ok', x: 92, y: 88, reads: 'Average blood sugar over about three months.', links: [] },
];

export type Pattern = { id: string; label: string; summary: string; steps: { name: string; dir: 'up' | 'down'; caption: string; order: string }[] };

export const PATTERNS: Pattern[] = [
  {
    id: 'iron',
    label: 'Low iron pattern',
    summary: 'Ferritin low · hemoglobin low · cells smaller · sizes more mixed',
    steps: [
      { name: 'Ferritin', dir: 'down', caption: 'Iron stores run low', order: 'Starts here' },
      { name: 'Hemoglobin', dir: 'down', caption: 'Less oxygen carried', order: 'Then' },
      { name: 'MCV', dir: 'down', caption: 'Red cells get smaller', order: 'Then' },
      { name: 'RDW', dir: 'up', caption: 'Cell sizes vary more', order: 'Often' },
    ],
  },
  {
    id: 'b12',
    label: 'Low B12 pattern',
    summary: 'B12 low · cells larger · hemoglobin low · sizes more mixed',
    steps: [
      { name: 'Vitamin B12', dir: 'down', caption: 'Too little B12', order: 'Starts here' },
      { name: 'MCV', dir: 'up', caption: 'Red cells get larger', order: 'Then' },
      { name: 'Hemoglobin', dir: 'down', caption: 'Fewer working cells', order: 'Then' },
      { name: 'RDW', dir: 'up', caption: 'Cell sizes vary more', order: 'Often' },
    ],
  },
];

export const MEMORY_POINTS = [
  { at: 'Jan', label: 'First report', value: 12.1 },
  { at: 'Mar', label: 'Doctor visit', value: 14.4 },
  { at: 'Jun', label: '+4.1 ng/mL', value: 18.5 },
  { at: 'Sep', label: '+5.7 ng/mL', value: 24.2 },
  { at: 'Dec', label: 'In range', value: 31.0 },
];
