import math

import numpy as np
import pandas as pd
import pytest

from tools.experiment_liver import eligible, fib4, paired_difference
from tools.phenoage_research import PhenoAgeInputs, phenoage_ln_crp_mg_dl


def sample(**changes):
    values = dict(age_years=40, albumin_g_dl=4, creatinine_mg_dl=1, glucose_mg_dl=90,
                  crp_mg_l=2, lymphocyte_percent=30, mcv_fl=90, rdw_percent=13,
                  alp_u_l=70, wbc_thousand_ul=6)
    values.update(changes)
    return PhenoAgeInputs(**values)


def test_elastography_eligibility_and_thresholds_are_explicit():
    df = pd.DataFrame({'age': [40, 40, 17, 40, 40], 'LUAXSTAT': [1, 1, 1, 2, 1],
                       'LUXCAPM': [287, 288, 300, 350, np.nan], 'LUXSMED': [7.9, 8, 8, 10, np.nan]})
    cap, labels = eligible(df, 'LUXCAPM', 288)
    assert len(cap) == 2
    assert labels.tolist() == [0, 1]
    stiffness, labels = eligible(df, 'LUXSMED', 8)
    assert len(stiffness) == 2
    assert labels.tolist() == [0, 1]


def test_fib4_uses_thousand_per_microliter_and_excludes_invalid_denominator():
    frame = pd.DataFrame({'age': [40, 40], 'ast': [40, 40], 'alt': [25, 0], 'platelets': [200, 200]})
    scores = fib4(frame)
    assert scores[0] == pytest.approx(1.6)
    assert np.isnan(scores[1])


def test_paired_difference_compares_the_same_participants():
    y = np.array([0, 0, 1, 1])
    first = np.array([.1, .2, .8, .9])
    assert paired_difference(y, first, first, repeats=50)['difference'] == 0


def test_phenoage_matches_direct_published_formula_and_conversions():
    v = sample()
    xb = (-19.907 - .0336*40 + .0095*88.4 + .1953*(90/18.0182)
          + .0954*math.log(.2) - .012*30 + .0268*90 + .3306*13
          + .00188*70 + .0554*6 + .0804*40)
    mortality = 1-math.exp(-1.51714*math.exp(xb)/.0076927)
    expected = 141.50225 + math.log(-.00553*math.log(1-mortality))/.090165
    assert phenoage_ln_crp_mg_dl(v) == pytest.approx(expected)


@pytest.mark.parametrize('changes', [
    {'crp_mg_l': 0}, {'crp_mg_l': -1}, {'albumin_g_dl': float('nan')},
    {'lymphocyte_percent': 101}, {'age_years': 19}, {'age_years': 85},
])
def test_phenoage_rejects_missing_invalid_or_out_of_scope_inputs(changes):
    with pytest.raises(ValueError):
        phenoage_ln_crp_mg_dl(sample(**changes))
