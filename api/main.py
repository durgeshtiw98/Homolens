"""Research-only prediction API. Do not submit real health information."""
from contextlib import asynccontextmanager
import json
import math
import os
from pathlib import Path
import secrets
from typing import Literal

import lightgbm as lgb
import numpy as np
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from api.model_bundle import load_bundle

MODEL_DIR = Path(os.environ.get('HEALTHCHAIN_MODEL_DIR', Path(__file__).resolve().parent.parent / 'models'))
MODEL_NAMES = ('sugar', 'iron', 'cholesterol', 'kidney')
DISCLAIMERS = [
    'Research demonstration only; not a diagnosis, medical advice, or a clinical decision tool.',
    'Models were trained on US NHANES data and have not been validated in Indian populations.',
    'The iron model was evaluated on the later cycle only in adult women aged 18–49.',
    'Metrics are unweighted and do not account for NHANES survey design; calibration on partial reports is unverified.',
]

class Features(BaseModel):
    """Canonical units: mg/dL, g/dL, fL, pg, 10^6/uL, 10^3/uL, U/L, cm, or %."""
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    bmi: float | None = Field(default=None, gt=0, le=100)
    systolic_bp: float | None = Field(default=None, gt=0, le=300, description='mmHg')
    diastolic_bp: float | None = Field(default=None, gt=0, le=300, description='mmHg')
    diabetes: Literal[0, 1] | None = Field(default=None, description='Self-reported diabetes: 1 yes, 0 no')
    waist: float | None = Field(default=None, gt=0, le=300, description='cm')
    glucose_fasting: float | None = Field(default=None, gt=0, le=2000, description='mg/dL')
    glucose: float | None = Field(default=None, gt=0, le=2000, description='mg/dL')
    hba1c: float | None = Field(default=None, gt=0, le=30, description='%')
    triglycerides: float | None = Field(default=None, gt=0, le=10000, description='mg/dL')
    hdl: float | None = Field(default=None, gt=0, le=500, description='mg/dL')
    alt: float | None = Field(default=None, ge=0, le=10000, description='U/L')
    ast: float | None = Field(default=None, ge=0, le=10000, description='U/L')
    uric_acid: float | None = Field(default=None, gt=0, le=100, description='mg/dL')
    hemoglobin: float | None = Field(default=None, gt=0, le=30, description='g/dL')
    rbc: float | None = Field(default=None, gt=0, le=20, description='million/uL')
    hematocrit: float | None = Field(default=None, gt=0, le=100, description='%')
    mcv: float | None = Field(default=None, gt=0, le=250, description='fL')
    mch: float | None = Field(default=None, gt=0, le=100, description='pg')
    mchc: float | None = Field(default=None, gt=0, le=80, description='g/dL')
    rdw: float | None = Field(default=None, gt=0, le=100, description='%')
    platelets: float | None = Field(default=None, gt=0, le=3000, description='10^3/uL')
    wbc: float | None = Field(default=None, gt=0, le=500, description='10^3/uL')
    creatinine: float | None = Field(default=None, gt=0, le=30, description='mg/dL')
    albumin: float | None = Field(default=None, gt=0, le=10, description='g/dL')

class PredictionRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    age: int = Field(ge=18, le=80, description='Years; NHANES records age 80 and older as 80.')
    sex: Literal['female', 'male'] = Field(description='NHANES sex variable used for research model inputs')
    pregnant: bool | None = None
    features: Features
    recent_tests: set[Literal['hba1c', 'ferritin', 'lipid_panel', 'uacr']] = Field(default_factory=set)


def load_models():
    bundle = os.environ.get('HEALTHCHAIN_MODEL_BUNDLE')
    if bundle:
        try:
            return load_bundle(Path(bundle))
        except FileNotFoundError:
            return {}
    models = {}
    for name in MODEL_NAMES:
        try:
            metrics = json.loads((MODEL_DIR / f'{name}_metrics.json').read_text())
            calibration = json.loads((MODEL_DIR / f'{name}_calibrator.json').read_text())
            booster = lgb.Booster(model_file=str(MODEL_DIR / f'{name}.txt'))
            if len(metrics['features']) != booster.num_feature() or len(calibration['x']) < 2:
                raise ValueError(f'Invalid model bundle: {name}')
            models[name] = {'booster': booster, 'metrics': metrics, 'calibration': calibration}
        except FileNotFoundError:
            continue
    return models

@asynccontextmanager
async def lifespan(app: FastAPI):
    if os.environ.get('RENDER') == 'true' and len(os.environ.get('HEALTHCHAIN_API_TOKEN', '')) < 32:
        raise RuntimeError('Render deployment requires a HEALTHCHAIN_API_TOKEN of at least 32 characters.')
    app.state.models = load_models()
    yield
    app.state.models.clear()

app = FastAPI(title='HealthChain research model API', version='0.1.0', lifespan=lifespan,
              description='Synthetic data only. Not for patient care.')
origins = [o.strip() for o in os.environ.get('HEALTHCHAIN_ALLOWED_ORIGINS', 'http://localhost:3000,http://127.0.0.1:3000').split(',') if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=['GET', 'POST'], allow_headers=['Content-Type', 'Authorization'])

def authorize(authorization: str | None = Header(default=None)):
    token = os.environ.get('HEALTHCHAIN_API_TOKEN', '')
    if token:
        supplied = authorization[7:] if authorization and authorization.startswith('Bearer ') else ''
        if not secrets.compare_digest(supplied.encode('utf-8'), token.encode('utf-8')):
            raise HTTPException(status_code=401, detail='Invalid or missing API token.', headers={'WWW-Authenticate': 'Bearer'})
    elif os.environ.get('RENDER') == 'true':
        raise HTTPException(status_code=503, detail='API authentication is not configured.')

@app.get('/health')
def health():
    names = sorted(app.state.models)
    return {'status': 'ready' if len(names) == len(MODEL_NAMES) else 'models_missing', 'models': names}

@app.get('/ready')
def ready():
    if len(app.state.models) != len(MODEL_NAMES):
        raise HTTPException(status_code=503, detail='Model bundles are not available.')
    return {'status': 'ready'}

@app.post('/v1/predict', dependencies=[Depends(authorize)])
def predict(request: PredictionRequest):
    if len(app.state.models) != len(MODEL_NAMES):
        raise HTTPException(status_code=503, detail='Model bundles are not available; train all four models first.')
    features = request.features.model_dump(exclude_none=True)
    if not any(k not in {'bmi', 'waist', 'systolic_bp', 'diastolic_bp', 'diabetes'} for k in features):
        raise HTTPException(status_code=422, detail='Provide at least one laboratory measurement for this research demonstration.')
    features.update(age=request.age, female=float(request.sex == 'female'))
    if 'creatinine' in features:
        creat = features['creatinine']
        k, alpha, sex_factor = (0.7, -0.241, 1.012) if request.sex == 'female' else (0.9, -0.302, 1.0)
        ratio = creat / k
        features['egfr'] = 142 * min(ratio, 1)**alpha * max(ratio, 1)**-1.2 * 0.9938**request.age * sex_factor
    skip = {'sugar': 'hba1c', 'iron': 'ferritin', 'cholesterol': 'lipid_panel', 'kidney': 'uacr'}
    recent = set(request.recent_tests)
    if request.features.hba1c is not None:
        recent.add('hba1c')
    # A supplied lipid measurement indicates at least a partial lipid panel; do not suggest it.
    if request.features.hdl is not None or request.features.triglycerides is not None:
        recent.add('lipid_panel')
    results = []
    for name in MODEL_NAMES:
        bundle = app.state.models[name]
        metrics, booster, cal = bundle['metrics'], bundle['booster'], bundle['calibration']
        item = {'model': name, 'test': metrics['suggests']}
        is_new_kidney = name == 'kidney' and {'systolic_bp', 'diastolic_bp', 'diabetes'} <= set(metrics['features'])
        if is_new_kidney:
            missing = [f for f in ('systolic_bp', 'diastolic_bp', 'diabetes', 'bmi', 'hba1c', 'creatinine') if f not in features]
            item.update(model_version='kidney_experimental_v1', limited=bool(missing), missing_inputs=missing)
        if skip[name] in recent:
            results.append({**item, 'status': 'skipped', 'reason': 'Test or panel already present or reported as recent.'})
            continue
        if name == 'iron' and request.pregnant:
            results.append({**item, 'status': 'skipped', 'reason': 'Known pregnancy was excluded from training.'})
            continue
        labs = [f for f in metrics['features'] if f in features and f not in {'age', 'female', 'bmi', 'waist', 'egfr'}]
        if not labs:
            results.append({**item, 'status': 'insufficient_data', 'reason': 'No relevant laboratory features provided.'})
            continue
        vector = np.array([[features.get(f, math.nan) for f in metrics['features']]], dtype=float)
        raw_probability = float(booster.predict(vector, num_threads=1)[0])
        probability = float(np.interp(raw_probability, cal['x'], cal['y']))
        contributions = booster.predict(vector, pred_contrib=True, num_threads=1)[0][:-1]
        ranked = sorted(((abs(float(contributions[i])), f, float(contributions[i])) for i, f in enumerate(metrics['features']) if f in features), reverse=True)[:3]
        results.append({**item, 'status': 'research_prediction', 'probability': probability,
                        'threshold': metrics['threshold'], 'above_training_threshold': probability >= metrics['threshold'],
                        'feature_contributions': [{'feature': f, 'value': features[f], 'log_odds_contribution': c} for _, f, c in ranked],
                        'note': 'Contributions describe this model output, not causes; probability calibration may not transfer.'})
    return {'disclaimers': DISCLAIMERS, 'results': results}
