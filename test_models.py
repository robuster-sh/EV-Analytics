"""Numerical and time-split checks. Run with python -m unittest -v test_models."""

import json
import math
import statistics as st
import unittest

import models as m
import numpy as np


class ModelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.panel, cls.names = m.read_panel()
        with m.threadpool_limits(limits=1):
            cls.tables = m.build()
        cls.pred = cls.tables["predictions"]
        cls.test = cls.pred[cls.pred.year <= 2025]

    def test_sample_and_missing_years(self):
        expected = self.panel.loc[:, 2017:].dropna().index
        self.assertEqual(len(self.panel), 60)
        self.assertEqual(len(expected), 49)
        self.assertEqual(set(expected), set(self.pred.code))
        self.assertFalse(self.pred.duplicated(["code", "year"]).any())
        self.assertEqual(self.pred.groupby("year").size().to_dict(),
                         {2023: 49, 2024: 49, 2025: 49, 2026: 49})
        self.assertTrue((self.pred.actual.isna() == (self.pred.year == 2026)).all())
        self.assertTrue(np.isnan(self.panel.at["BGR", 2020]))
        self.assertNotIn("BGR", expected)
        self.assertNotIn("SYC", expected)
        self.assertTrue(self.pred[m.MODELS].apply(lambda x: x.between(0, 100)).all().all())
        for r in self.test.itertuples():
            self.assertEqual(r.actual, self.panel.at[r.code, r.year])

    def test_future_perturbation_does_not_change_frozen_predictions(self):
        # Fill gaps too, including countries absent from the scoring panel.
        altered = self.panel.copy()
        altered.loc[:, 2023:] = np.random.default_rng(9).uniform(0, 100, (60, 3))
        with m.threadpool_limits(limits=1):
            predictions, _, _ = m.forecast(altered, 2022, [1, 2, 3])
        frozen = self.test.set_index(["code", "year"])[m.MODELS]
        check = predictions.set_index(["code", "year"]).loc[frozen.index, m.MODELS]
        np.testing.assert_allclose(check, frozen, atol=1e-10, rtol=0)

    def test_forest_windows(self):
        # With one missing year only the triples 1, 2, 3 and 5, 6, 7 are usable.
        history = m.pd.DataFrame([[1, 2, 3, np.nan, 5, 6, 7, 9]])
        x, y = m.forest_examples(history, 1)
        np.testing.assert_array_equal(x, [[7, 1, 1]])
        np.testing.assert_array_equal(y, [2])
        x, y = m.forest_examples(history, 2)
        np.testing.assert_array_equal(x, [[3, 1, 1]])
        np.testing.assert_array_equal(y, [2])
        self.assertEqual(self.tables["training"].examples.tolist(), [397, 344, 294, 566])

    def test_benchmark_and_curves(self):
        fits = self.tables["fits"].set_index(["code", "origin"])
        self.assertTrue(fits.b.between(0, 3).all())
        for r in self.pred.itertuples():
            origin = 2025 if r.year == 2026 else 2022
            y = self.panel.loc[r.code, origin-5:origin].tolist()
            self.assertEqual(r.flat, y[-1])
            line = st.linear_regression(range(6), y)
            linear = line.intercept + line.slope * (r.year - origin + 5)
            self.assertAlmostEqual(r.linear, min(100, max(0, linear)), places=9)
            fit = fits.loc[r.code, origin]
            predicted = 100 / (1 + math.exp(-(fit.a + fit.b * (r.year - origin))))
            self.assertAlmostEqual(predicted, r.logistic, places=9)
            # A constant curve is allowed, so the training RMSE should be
            # no worse than the deviation around the training mean.
            self.assertLessEqual(fit.logistic_train_rmse, st.pstdev(y) + 1e-6)
        synthetic = 100 / (1 + np.exp(-(-1 + 0.3 * np.arange(-5, 1))))
        np.testing.assert_allclose(m.fit_logistic(synthetic), [-1, 0.3, 0], atol=1e-7)

    def test_error_arithmetic(self):
        records = self.test.to_dict("records")
        self.assertEqual(len(self.tables["scores"]), (1 + 3 + 49) * 4)
        for r in self.tables["scores"].itertuples():
            errors = [d[r.model] - d["actual"] for d in records
                      if r.scope in ("all", d["code"], str(d["year"]))]
            self.assertEqual(r.n, len(errors))
            self.assertAlmostEqual(r.mae, st.mean(map(abs, errors)))
            self.assertAlmostEqual(r.rmse, math.sqrt(st.mean(e*e for e in errors)))
            self.assertAlmostEqual(r.bias, st.mean(errors))
        overall = self.tables["scores"].query("scope == 'all'").set_index("model")
        for r in self.tables["bootstrap"].itertuples():
            self.assertAlmostEqual(r.delta_mae, overall.at[r.model, "mae"] - overall.at["flat", "mae"])
            self.assertLess(r.lower, r.upper)

    def test_clusters(self):
        paths = self.panel.loc[:, 2020:].dropna()
        groups = self.tables["clusters"].set_index("code").cluster
        centers = self.tables["centers"].set_index("cluster")
        self.assertEqual(set(groups.index), set(paths.index))
        self.assertEqual(centers.n.tolist(), [36, 11, 4, 2])
        self.assertTrue(centers.y2025.is_monotonic_increasing)
        for group in centers.index:
            selected = paths.loc[groups[groups == group].index]
            np.testing.assert_allclose(selected.mean(), centers.loc[group].iloc[1:])
        distances = ((paths.to_numpy()[:, None, :] - centers.iloc[:, 1:].to_numpy())**2).sum(axis=2)
        np.testing.assert_array_equal(distances.argmin(axis=1) + 1, groups.loc[paths.index])
        self.assertAlmostEqual(distances.min(axis=1).sum(),
                               self.tables["sensitivity"].set_index("k").at[4, "inertia"])

    def test_leave_one_market_out(self):
        omitted = self.tables["leave_one_out"]
        self.assertEqual(len(omitted), 49 * 4)
        self.assertEqual(set(omitted.excluded), set(self.test.code))
        self.assertTrue((omitted.n == 144).all())
        total = self.tables["scores"].query("scope == 'all'").set_index("model")
        per_country = self.tables["scores"].set_index(["scope", "model"])
        for row in omitted.itertuples():
            full = total.loc[row.model]
            removed = per_country.loc[row.excluded, row.model]
            self.assertAlmostEqual(row.mae * row.n + removed.mae * 3, full.mae * 147)
            self.assertAlmostEqual(row.rmse**2 * row.n + removed.rmse**2 * 3,
                                   full.rmse**2 * 147)

    def test_saved_snapshot(self):
        # The file shipped with the site must match a fresh fit.
        saved = json.loads((m.ROOT / "results" / "models.json").read_text(encoding="utf-8"))
        self.assertEqual(set(saved), set(self.tables))
        for key, table in self.tables.items():
            fresh = table.copy()
            previous = m.pd.DataFrame(saved[key])
            m.pd.testing.assert_frame_equal(fresh, previous, check_dtype=False,
                                            check_exact=False, rtol=1e-6, atol=1e-6)


if __name__ == "__main__":
    unittest.main()
