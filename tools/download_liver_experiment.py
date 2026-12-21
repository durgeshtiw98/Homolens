"""Download the public NHANES elastography files used by the liver experiment."""
import hashlib
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'ml/data/liver'


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for year, name in ((2017, 'P_LUX'), (2021, 'LUX_L')):
        path = OUT / f'{name}.xpt'
        if not path.exists():
            url = f'https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/{year}/DataFiles/{name}.xpt'
            with urlopen(url, timeout=60) as response:
                data = response.read(20_000_001)
            if not data or len(data) > 20_000_000 or not data.startswith(b'HEADER RECORD'):
                raise ValueError(f'Unexpected download contents for {name}')
            temp = path.with_suffix('.tmp')
            temp.write_bytes(data)
            temp.replace(path)
        print(f'{path.relative_to(ROOT)} sha256={hashlib.sha256(path.read_bytes()).hexdigest()}')


if __name__ == '__main__':
    main()
