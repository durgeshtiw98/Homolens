import numpy as np
import pandas as pd
import pytest

from tools.experiment_heart_mortality import mortality_labels
from tools.experiment_kidney import add_covariates
from train_models import egfr_ckd_epi_2021


def test_ten_year_labels_handle_censoring_competing_deaths_and_missing_causes():
    cases = pd.DataFrame({
        'ELIGSTAT': [1, 1, 1, 1, 1, 1, 3, 1, 1],
        'MORTSTAT': [1, 1, 0, 0, 1, 1, 1, 1, 1],
        'PERMTH_EXM': [60, 60, 120, 119, 60, 121, 50, 120, 30],
        'UCOD_LEADING': pd.Series(['001', '002', None, None, None, None, '001', '001', '999'], dtype='string'),
    })
    values = mortality_labels(cases)
    assert values.iloc[[0, 1, 2, 5, 7]].tolist() == [1, 0, 0, 0, 1]
    assert values.iloc[[3, 4, 6, 8]].isna().all()


def test_kidney_uses_available_bp_readings_and_keeps_unknown_diabetes_missing():
    base = pd.DataFrame({'SEQN': [1, 2, 3]})
    bp = pd.DataFrame({'SEQN': [1, 2], 'BPXOSY1': [120, 0], 'BPXOSY2': [130, np.nan], 'BPXOSY3': [np.nan, np.nan], 'BPXODI1': [70, 0], 'BPXODI2': [80, np.nan], 'BPXODI3': [np.nan, np.nan]})
    diabetes = pd.DataFrame({'SEQN': [1, 2, 3], 'DIQ010': [1, 2, 3]})
    result = add_covariates(base, bp, diabetes).set_index('SEQN')
    assert result.loc[1, 'systolic_bp'] == 125
    assert result.loc[1, 'diastolic_bp'] == 75
    assert result.loc[1, 'diabetes'] == 1
    assert result.loc[2, 'diabetes'] == 0
    assert np.isnan(result.loc[2, 'systolic_bp'])
    assert np.isnan(result.loc[3, 'diabetes'])


@pytest.mark.parametrize('creatinine,age,female', [(0.8, 45, True), (1.2, 60, False), (0.5, 30, True)])
def test_ckd_epi_formula_matches_requested_equation(creatinine, age, female):
    k, a = (0.7, -0.241) if female else (0.9, -0.302)
    r = creatinine / k
    expected = 142 * min(r, 1) ** a * max(r, 1) ** -1.2 * .9938 ** age * (1.012 if female else 1)
    assert egfr_ckd_epi_2021(creatinine, age, female) == pytest.approx(expected)
