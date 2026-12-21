"""Download the public CDC inputs used by the isolated NHANES experiments."""
from __future__ import annotations

import argparse
import hashlib
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent.parent
HEART = ROOT / 'ml/data/heart-mortality'
KIDNEY = ROOT / 'ml/data/kidney-extra'


def files():
    for year, name in [(2017, 'P_BPXO'), (2017, 'P_DIQ'), (2021, 'BPXO_L'), (2021, 'DIQ_L')]:
        yield KIDNEY / f'hemolens-{name}.xpt', f'https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/{year}/DataFiles/{name}.xpt'
    cycles = [
        (1999, 2000, ['DEMO', 'BPX', 'SMQ', 'DIQ', 'Lab13', 'LAB13AM', 'LAB18']),
        (2001, 2002, ['DEMO_B', 'BPX_B', 'SMQ_B', 'DIQ_B', 'L13_B', 'L13AM_B', 'L40_B']),
        (2003, 2004, ['DEMO_C', 'BPX_C', 'SMQ_C', 'DIQ_C', 'L13_C', 'L13AM_C', 'L40_C']),
        (2005, 2006, ['DEMO_D', 'BPX_D', 'SMQ_D', 'DIQ_D', 'TCHOL_D', 'HDL_D', 'TRIGLY_D', 'BIOPRO_D']),
        (2007, 2008, ['DEMO_E', 'BPX_E', 'SMQ_E', 'DIQ_E', 'TCHOL_E', 'HDL_E', 'TRIGLY_E', 'BIOPRO_E']),
    ]
    for year, _, names in cycles:
        for name in names:
            yield HEART / f'{name}.xpt', f'https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/{year}/DataFiles/{name}.xpt'
    for year in range(1999, 2018, 2):
        name = f'NHANES_{year}_{year + 1}_MORT_2019_PUBLIC.dat'
        yield HEART / name, f'https://ftp.cdc.gov/pub/Health_Statistics/NCHS/datalinkage/linked_mortality/{name}'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true', help='Check existing files without downloading')
    args = parser.parse_args()
    missing = []
    for path, url in files():
        if not path.exists() or path.stat().st_size == 0:
            if args.check:
                missing.append(str(path.relative_to(ROOT)))
                continue
            path.parent.mkdir(parents=True, exist_ok=True)
            with urlopen(url, timeout=60) as response:
                contents = response.read(20_000_001)
            if not contents or len(contents) > 20_000_000:
                raise ValueError(f'Invalid download size for {url}')
            temp = path.with_suffix(path.suffix + '.tmp')
            temp.write_bytes(contents)
            temp.replace(path)
        print(f'{path.relative_to(ROOT)}  sha256={hashlib.sha256(path.read_bytes()).hexdigest()}')
    if missing:
        raise SystemExit('Missing files: ' + ', '.join(missing))


if __name__ == '__main__':
    main()
