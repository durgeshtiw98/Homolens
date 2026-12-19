"""Resolve report test names and convert results to catalog units."""

import json
import math
import re
from pathlib import Path


def _normalize(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", text.casefold())


def _normalize_unit(unit: str) -> str:
    # Unit capitalization and symbols carry meaning (mIU is not MIU, and %
    # is not an empty unit), so do not apply test-name normalization here.
    return re.sub(r"\s+", "", unit.replace("µ", "u").replace("μ", "u"))


def _load_catalog():
    with Path(__file__).with_name("catalog.json").open(encoding="utf-8") as file:
        entries = json.load(file)["tests"]
    by_code, aliases = {}, {}
    for entry in entries:
        code = entry["code"]
        if code in by_code:
            raise ValueError(f"Duplicate test code: {code}")
        by_code[code] = entry
        for alias in [code, entry["name"], *entry["aliases"]]:
            key = _normalize(alias)
            if key in aliases and aliases[key] != code:
                raise ValueError(f"Ambiguous test alias: {alias}")
            aliases[key] = code
    return by_code, aliases


TESTS, _ALIASES = _load_catalog()


def resolve_test(name: str) -> dict:
    """Return a catalog entry for an exact, normalized alias.

    Unknown names raise KeyError; fuzzy matching belongs in the extraction step.
    """
    return TESTS[_ALIASES[_normalize(name)]]


def convert_value(code: str, value: float, unit: str) -> float:
    """Convert a finite numeric result from a supported unit to its canonical unit."""
    entry = TESTS[code]
    value = float(value)
    if not math.isfinite(value):
        raise ValueError("Result must be finite")
    key = _normalize_unit(unit)
    for conversion in entry["conversions"]:
        if key in [_normalize_unit(u) for u in conversion["units"]]:
            return value * conversion["factor"] + conversion.get("offset", 0)
    raise ValueError(f"Unsupported unit {unit!r} for {code}")
