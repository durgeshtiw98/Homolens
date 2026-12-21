import json
from pathlib import Path
import unittest

import lightgbm as lgb
import numpy as np
from fastapi.testclient import TestClient
from api.main import app

ROOT = Path(__file__).resolve().parents[1]

class PredictionApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.client.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)

    def test_scores_match_saved_model_and_calibration(self):
        payload = {'age': 45, 'sex': 'female', 'features': {'hemoglobin': 11.6, 'mcv': 79, 'rdw': 15.1, 'creatinine': 0.8}}
        response = self.client.post('/v1/predict', json=payload)
        self.assertEqual(response.status_code, 200, response.text)
        results = {x['model']: x for x in response.json()['results']}
        for name, item in results.items():
            self.assertEqual(item['status'], 'research_prediction')
            metrics = json.loads((ROOT / 'models' / f'{name}_metrics.json').read_text())
            cal = json.loads((ROOT / 'models' / f'{name}_calibrator.json').read_text())
            values = {'age': 45, 'female': 1., **payload['features']}
            ratio = .8 / .7
            values['egfr'] = 142 * min(ratio, 1)**-.241 * max(ratio, 1)**-1.2 * .9938**45 * 1.012
            x = np.array([[values.get(f, np.nan) for f in metrics['features']]])
            p = lgb.Booster(model_file=str(ROOT / 'models' / f'{name}.txt')).predict(x, num_threads=1)[0]
            expected = np.interp(p, cal['x'], cal['y'])
            self.assertAlmostEqual(item['probability'], expected)
            self.assertLessEqual(len(item['feature_contributions']), 3)

    def test_existing_tests_and_known_pregnancy_are_skipped(self):
        body = {'age': 38, 'sex': 'female', 'pregnant': True,
                'features': {'hemoglobin': 11.6, 'hba1c': 5.4, 'hdl': 41}, 'recent_tests': ['uacr']}
        response = self.client.post('/v1/predict', json=body)
        self.assertEqual(response.status_code, 200)
        self.assertEqual([r['status'] for r in response.json()['results']], ['skipped'] * 4)

    def test_invalid_and_demographics_only_input_rejected(self):
        for payload in [
            {'age': 40, 'sex': 'female', 'features': {'bmi': 24}},
            {'age': 40, 'sex': 'female', 'features': {'creatinine': -1}},
            {'age': 12, 'sex': 'female', 'features': {'hemoglobin': 12}},
            {'age': 40, 'sex': 'female', 'features': {'unknown_marker': 1}},
        ]:
            with self.subTest(payload=payload):
                self.assertEqual(self.client.post('/v1/predict', json=payload).status_code, 422)

    def test_health(self):
        response = self.client.get('/health')
        self.assertEqual(response.json()['status'], 'ready')
        self.assertEqual(len(response.json()['models']), 4)

    def test_candidate_kidney_flags_missing_inputs_and_accepts_explicit_covariates(self):
        kidney = self.client.app.state.models['kidney']
        if 'systolic_bp' not in kidney['metrics']['features']:
            self.skipTest('Experimental kidney model is not installed locally')
        body = {'age': 45, 'sex': 'female', 'features': {'creatinine': 0.8}}
        response = self.client.post('/v1/predict', json=body)
        self.assertEqual(response.status_code, 200, response.text)
        item = next(x for x in response.json()['results'] if x['model'] == 'kidney')
        self.assertEqual(item['model_version'], 'kidney_experimental_v1')
        self.assertTrue(item['limited'])
        self.assertEqual(set(item['missing_inputs']), {'systolic_bp', 'diastolic_bp', 'diabetes', 'bmi', 'hba1c'})
        body['features'].update(systolic_bp=120, diastolic_bp=80, diabetes=0, bmi=24, hba1c=5.5)
        response = self.client.post('/v1/predict', json=body)
        self.assertEqual(response.status_code, 200, response.text)
        item = next(x for x in response.json()['results'] if x['model'] == 'kidney')
        self.assertFalse(item['limited'])
        self.assertEqual(item['missing_inputs'], [])
        self.assertEqual(item['status'], 'research_prediction')
        body['features']['diabetes'] = 3
        self.assertEqual(self.client.post('/v1/predict', json=body).status_code, 422)

    def test_frontend_synthetic_report_and_lipid_toggle(self):
        data = json.loads((ROOT / 'web/app/data/sample-report.json').read_text())
        mapping = {'HGB': 'hemoglobin', 'MCV': 'mcv', 'RDW': 'rdw', 'PLT': 'platelets', 'GLU_F': 'glucose_fasting', 'TG': 'triglycerides', 'HDL': 'hdl', 'ALT': 'alt', 'CREA': 'creatinine'}
        features = {mapping[m['code']]: m['value'] / 1000 if m['code'] == 'PLT' else m['value'] for m in data['results'] if m['code'] in mapping}
        request = {**data['demo_patient'], 'features': features, 'recent_tests': []}
        response = self.client.post('/v1/predict', json=request)
        self.assertEqual(response.status_code, 200, response.text)
        results = {item['model']: item for item in response.json()['results']}
        self.assertEqual(results['cholesterol']['status'], 'skipped')
        self.assertTrue(all(results[name]['status'] == 'research_prediction' for name in ('sugar', 'iron', 'kidney')))
        for feature in ('hdl', 'triglycerides'):
            del request['features'][feature]
        response = self.client.post('/v1/predict', json=request)
        self.assertEqual(response.status_code, 200, response.text)
        results = {item['model']: item for item in response.json()['results']}
        self.assertEqual(results['cholesterol']['status'], 'research_prediction')
