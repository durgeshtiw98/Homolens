import base64
import gzip
import json
import os
from pathlib import Path
import subprocess
import sys
from unittest.mock import patch

import numpy as np
import pytest
from fastapi.testclient import TestClient

from api.main import app, load_models
from api.model_bundle import load_bundle

ROOT = Path(__file__).resolve().parents[1]
MODEL_DIR = ROOT / 'models'

@pytest.fixture
def bundle(tmp_path):
    if not (MODEL_DIR / 'sugar.txt').exists():
        pytest.skip('Local trained models are not present')
    path = tmp_path / 'models.b64'
    subprocess.run([sys.executable, str(ROOT / 'tools/create_model_bundle.py'), '--models', str(MODEL_DIR), '--output', str(path)], check=True, capture_output=True, text=True)
    return path


def test_bundle_matches_local_model_predictions(bundle):
    bundled = load_bundle(bundle)
    with patch.dict(os.environ, {}, clear=False):
        os.environ.pop('HEALTHCHAIN_MODEL_BUNDLE', None)
        local = load_models()
    assert set(bundled) == set(local) == {'sugar', 'iron', 'cholesterol', 'kidney'}
    for name in local:
        n = len(local[name]['metrics']['features'])
        vector = np.full((1, n), np.nan)
        assert bundled[name]['booster'].predict(vector, num_threads=1) == pytest.approx(local[name]['booster'].predict(vector, num_threads=1))
        assert bundled[name]['calibration'] == local[name]['calibration']


def test_bundle_rejects_unexpected_files(tmp_path):
    path = tmp_path / 'invalid.b64'
    path.write_bytes(base64.b64encode(gzip.compress(json.dumps({'../outside': 'bad'}).encode())))
    with pytest.raises(ValueError, match='unexpected'):
        load_bundle(path)


def test_ready_and_token_authentication(bundle):
    env = {'HEALTHCHAIN_MODEL_BUNDLE': str(bundle), 'HEALTHCHAIN_API_TOKEN': 'a' * 32, 'RENDER': 'true'}
    with patch.dict(os.environ, env):
        with TestClient(app) as client:
            assert client.get('/ready').status_code == 200
            payload = {'age': 45, 'sex': 'female', 'features': {'hemoglobin': 11.6}}
            assert client.post('/v1/predict', json=payload).status_code == 401
            response = client.post('/v1/predict', json=payload, headers={'Authorization': 'Bearer ' + 'a' * 32})
            assert response.status_code == 200
            assert len(response.json()['results']) == 4


def test_readiness_fails_when_bundle_is_missing(tmp_path):
    env = {'HEALTHCHAIN_MODEL_BUNDLE': str(tmp_path / 'missing'), 'HEALTHCHAIN_API_TOKEN': 'a' * 32, 'RENDER': 'true'}
    with patch.dict(os.environ, env):
        with TestClient(app) as client:
            assert client.get('/ready').status_code == 503


def test_render_requires_strong_token():
    with patch.dict(os.environ, {'RENDER': 'true', 'HEALTHCHAIN_API_TOKEN': 'short'}):
        with pytest.raises(RuntimeError, match='at least 32'):
            with TestClient(app):
                pass
