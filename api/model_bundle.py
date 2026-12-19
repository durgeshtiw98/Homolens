"""Load the bounded, data-only model bundle used by the research deployment."""
import base64
import gzip
import io
import json
from pathlib import Path

import lightgbm as lgb

NAMES = ('sugar', 'iron', 'cholesterol', 'kidney')
MAX_ENCODED = 1_000_000
MAX_DECOMPRESSED = 10_000_000


def load_bundle(path: Path):
    encoded = path.read_bytes()
    if len(encoded) > MAX_ENCODED:
        raise ValueError('Model bundle exceeds the size limit.')
    compressed = base64.b64decode(encoded, validate=True)
    with gzip.GzipFile(fileobj=io.BytesIO(compressed)) as stream:
        raw = stream.read(MAX_DECOMPRESSED + 1)
    if len(raw) > MAX_DECOMPRESSED:
        raise ValueError('Model bundle exceeds the expanded size limit.')
    files = json.loads(raw)
    expected = {f'{name}{suffix}' for name in NAMES for suffix in ('.txt', '_metrics.json', '_calibrator.json')}
    if not isinstance(files, dict) or set(files) != expected or not all(isinstance(v, str) for v in files.values()):
        raise ValueError('Model bundle contains unexpected files or values.')
    models = {}
    for name in NAMES:
        booster = lgb.Booster(model_str=files[f'{name}.txt'])
        metrics = json.loads(files[f'{name}_metrics.json'])
        calibration = json.loads(files[f'{name}_calibrator.json'])
        if len(metrics['features']) != booster.num_feature() or len(calibration['x']) < 2 or len(calibration['x']) != len(calibration['y']):
            raise ValueError(f'Invalid model bundle: {name}')
        models[name] = {'booster': booster, 'metrics': metrics, 'calibration': calibration}
    return models
