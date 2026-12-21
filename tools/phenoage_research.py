"""One explicitly specified PhenoAge variant for reproducible research only.

CRP is supplied in mg/L and converted to mg/dL before ln(CRP). Published
implementations differ in CRP units and transformations; this variant is
not interchangeable with log(1+CRP) or ln(CRP in mg/L) implementations.
It is not a validated estimate of an individual's true biological age.
"""
from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class PhenoAgeInputs:
    age_years: float
    albumin_g_dl: float
    creatinine_mg_dl: float
    glucose_mg_dl: float
    crp_mg_l: float
    lymphocyte_percent: float
    mcv_fl: float
    rdw_percent: float
    alp_u_l: float
    wbc_thousand_ul: float


def phenoage_ln_crp_mg_dl(v: PhenoAgeInputs) -> float:
    """Published ln(CRP mg/dL) version, evaluated in numerically stable form.

    Reference: https://bmjopen.bmj.com/content/13/11/e076746
    Units for albumin, creatinine, glucose and CRP are explicitly converted.
    """
    vals = vars(v)
    if any(not math.isfinite(value) for value in vals.values()):
        raise ValueError('Every input must be finite')
    if not 20 <= v.age_years <= 84:
        raise ValueError('This research implementation is limited to ages 20–84')
    if not 0 <= v.lymphocyte_percent <= 100:
        raise ValueError('Lymphocyte percentage must be between 0 and 100')
    if any(value <= 0 for key, value in vals.items() if key not in ('age_years', 'lymphocyte_percent')):
        raise ValueError('All other biomarkers must be positive; zero CRP cannot be logged')
    xb = (-19.907 - 0.0336 * (v.albumin_g_dl * 10) + 0.0095 * (v.creatinine_mg_dl * 88.4)
          + 0.1953 * (v.glucose_mg_dl / 18.0182) + 0.0954 * math.log(v.crp_mg_l / 10)
          - 0.0120 * v.lymphocyte_percent + 0.0268 * v.mcv_fl + 0.3306 * v.rdw_percent
          + 0.00188 * v.alp_u_l + 0.0554 * v.wbc_thousand_ul + 0.0804 * v.age_years)
    # Equivalent to 141.50225 + ln(-0.00553 * ln(1-M))/0.090165,
    # M = 1-exp(-1.51714*exp(xb)/0.0076927), without under/overflow.
    return 141.50225 + (math.log(0.00553 * 1.51714 / 0.0076927) + xb) / 0.090165
