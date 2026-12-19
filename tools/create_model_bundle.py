"""Create a local, compressed text bundle for a Render secret file.

Only model text, calibrator JSON and metrics JSON are included; never NHANES
records or pickle files. The bundle is not encrypted and must not be committed.
"""
import argparse
import base64
import gzip
import json
from pathlib import Path

NAMES = ('sugar', 'iron', 'cholesterol', 'kidney')
SUFFIXES = ('.txt', '_calibrator.json', '_metrics.json')
MAX_BYTES = 1_000_000


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--models', type=Path, default=Path('models'))
    parser.add_argument('--output', type=Path, default=Path('.local/healthchain-models.b64'))
    args = parser.parse_args()
    files = {}
    for name in NAMES:
        for suffix in SUFFIXES:
            filename = f'{name}{suffix}'
            files[filename] = (args.models / filename).read_text(encoding='utf-8')
    payload = json.dumps(files, separators=(',', ':')).encode('utf-8')
    bundle = base64.b64encode(gzip.compress(payload, mtime=0))
    if len(bundle) > MAX_BYTES:
        raise SystemExit(f'Bundle is {len(bundle)} bytes; Render secret files have a 1 MB total limit.')
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(bundle)
    args.output.chmod(0o600)
    print(f'Created {args.output} ({len(bundle):,} bytes). Do not commit or share it publicly.')

if __name__ == '__main__':
    main()
