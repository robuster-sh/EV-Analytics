"""EV Analytics | reproducible forecasting experiment and descriptive clustering.

Run with python models.py. All shares are stored as percentages from 0 to 100.
A change from 20% to 23% is a change of 3 percentage points (pp).
"""

import os
for key in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[key] = "1"

import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import least_squares
from scipy.special import expit
from sklearn.cluster import KMeans
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import adjusted_rand_score, silhouette_score
from threadpoolctl import threadpool_limits

ROOT = Path(__file__).resolve().parent
SEED = 42
MODELS = ["flat", "linear", "logistic", "forest"]
SHARE = "Share of new cars that are electric"


def read_panel(path=ROOT / "data" / "share.csv"):
    """Build one row per country. Keep missing years empty."""
    raw = pd.read_csv(path)
    countries = raw.loc[raw.Code.str.fullmatch("[A-Z]{3}", na=False)].copy()
    if countries.duplicated(["Code", "Year"]).any():
        raise ValueError("Duplicate market/year in the source")
    if not countries[SHARE].between(0, 100).all():
        raise ValueError("Missing or invalid reported share")
    if countries.groupby("Code").Entity.nunique().max() != 1:
        raise ValueError("A market code has more than one name")
    names = countries.set_index("Code").Entity.to_dict()
    panel = countries.pivot(index="Code", columns="Year", values=SHARE)
    return panel.reindex(columns=range(2010, 2026)), names


def fit_logistic(y):
    """Fit 100 / (1 + exp(-(a + b*t))) on the percentage scale, with t=0 today.

    The model assumes monotone growth toward 100%. Bounds on b rule out
    arbitrarily sharp steps. An observed fall can therefore be hard to fit.
    """
    t = np.arange(1 - len(y), 1)
    a0 = np.log((y[-1] + 0.001) / (100 - y[-1] + 0.001))

    def residuals(params):
        a, b = params
        return 100 * expit(a + b * t) - y

    # Several initial slopes guard against a poor numerical starting point.
    fits = [least_squares(residuals, x0=[a0, b0], bounds=([-30, 0], [30, 3]),
                          max_nfev=1000) for b0 in (0.1, 0.6, 1.5)]
    good = [f for f in fits if f.success and np.isfinite(f.cost)]
    if not good:
        raise RuntimeError("Logistic fit did not converge")
    winner = min(good, key=lambda fit: fit.cost)
    a, b = winner.x
    return a, b, np.sqrt(np.mean(winner.fun**2))


def features(triple):
    """Three consecutive annual shares -> latest level and two annual changes."""
    a, b, c = triple
    return [c, c - b, b - a]


def forest_examples(history, h):
    """Train a separate change model for each horizon h, across markets.

    A feature window ending in year t needs its target at t+h. That target
    must already be known at the forecast origin. Never fill gaps with zeros.
    """
    x, y = [], []
    for row in history.to_numpy():
        for t in range(2, len(row) - h):
            triple = row[t-2:t+1]
            target = row[t+h]
            if np.isfinite(triple).all() and np.isfinite(target):
                x.append(features(triple))
                y.append(target - row[t])
    return np.array(x), np.array(y)


def forecast(panel, origin, horizons):
    """The only training data available to the four models end at origin."""
    history = panel.loc[:, :origin].copy()
    last_six = history.loc[:, origin-5:origin].dropna()
    if last_six.empty or last_six.shape[1] != 6:
        raise ValueError("Need at least one six-year record")

    # Each linear and logistic curve belongs to a single country.
    coefficients = []
    for code, row in last_six.iterrows():
        y = row.to_numpy()
        slope, intercept = np.polyfit(np.arange(-5, 1), y, 1)
        a, b, rmse = fit_logistic(y)
        coefficients.append(dict(code=code, origin=origin, slope=slope, intercept=intercept,
                                 a=a, b=b, logistic_train_rmse=rmse))
    fits = pd.DataFrame(coefficients).set_index("code")

    # Forest predictions are direct. Even the three-year forecast uses
    # only the last three observations available at the common origin.
    new_x = [features(row[-3:]) for row in last_six.to_numpy()]
    flat = last_six.iloc[:, -1]
    output, training = [], []
    for h in horizons:
        x, y = forest_examples(history, h)
        forest = RandomForestRegressor(n_estimators=300, min_samples_leaf=4,
                                       random_state=SEED, n_jobs=1)
        forest.fit(x, y)
        training.append(dict(origin=origin, horizon=h, examples=len(y)))
        predicted = pd.DataFrame({
            "flat": flat,
            "linear": fits.intercept + h * fits.slope,
            "logistic": 100 * expit(fits.a + h * fits.b),
            "forest": flat + forest.predict(new_x),
        }).clip(lower=0, upper=100)
        predicted.index.name = "code"
        predicted.insert(0, "year", origin + h)
        output.append(predicted.reset_index())
    return pd.concat(output, ignore_index=True), fits.reset_index(), pd.DataFrame(training)


def experiment(panel, names):
    """Score a fixed panel. Refit separately for the unscored 2026 scenario."""
    frozen, fit_a, train_a = forecast(panel, 2022, [1, 2, 3])
    # Apply the completeness criterion only *after* making frozen forecasts.
    codes = panel.loc[:, 2017:2025].dropna().index
    future, fit_b, train_b = forecast(panel, 2025, [1])
    out = pd.concat([frozen, future], ignore_index=True)
    out = out[out.code.isin(codes)].sort_values(["code", "year"]).reset_index(drop=True)
    out.insert(1, "name", out.code.map(names))
    out.insert(3, "actual", [panel.at[c, y] if y <= 2025 else np.nan
                             for c, y in zip(out.code, out.year)])
    fits = pd.concat([fit_a, fit_b], ignore_index=True)
    fits = fits[fits.code.isin(codes)].reset_index(drop=True)
    return out, fits, pd.concat([train_a, train_b], ignore_index=True)


def score(predictions):
    """Positive bias means a forecast was too high on average."""
    test = predictions.dropna(subset=["actual"])
    groups = [("all", test), *test.groupby("year"), *test.groupby("code")]
    rows = []
    for scope, table in groups:
        for model in MODELS:
            err = table[model] - table.actual
            rows.append(dict(scope=str(scope), model=model, n=len(err),
                             mae=err.abs().mean(), rmse=np.sqrt((err**2).mean()),
                             bias=err.mean()))
    return pd.DataFrame(rows)


def bootstrap(predictions):
    """Resample whole markets 5,000 times, keeping the three years together.

    Compare each model with the flat benchmark on the same draws. The interval
    reflects sensitivity to the mix of markets. Common shocks and uncertainty
    over model training or future years are outside this calculation.
    """
    test = predictions.dropna(subset=["actual"])
    losses = test[MODELS].sub(test.actual, axis=0).abs().groupby(test.code).mean()
    rng = np.random.default_rng(SEED)
    draws = rng.integers(len(losses), size=(5000, len(losses)))
    rows = []
    for model in MODELS[1:]:
        diff = (losses[model] - losses["flat"]).to_numpy()
        lo, hi = np.quantile(diff[draws].mean(axis=1), [0.025, 0.975])
        rows.append(dict(model=model, delta_mae=diff.mean(), lower=lo, upper=hi,
                         better=int((diff < 0).sum()), ties=int((diff == 0).sum())))
    return pd.DataFrame(rows)


def leave_one_out(predictions):
    """Check whether one market can change the ranking of frozen forecasts.

    Drop all three outcomes of one market at a time from scoring only. Keep
    the original models, forecasts and full-panel results unchanged.
    """
    test = predictions.dropna(subset=["actual"])
    rows = []
    for code in sorted(test.code.unique()):
        remaining = test[test.code != code]
        for model in MODELS:
            error = remaining[model] - remaining.actual
            rows.append(dict(excluded=code, model=model, n=len(remaining),
                             mae=error.abs().mean(), rmse=np.sqrt((error**2).mean())))
    return pd.DataFrame(rows)


def cluster(panel, names):
    """Compare six-year paths in percentage points, preserving level differences.

    These groups use the full 2020-25 period. They are descriptive and are
    never passed to a forecast. The four-group view is an exploratory choice.
    """
    paths = panel.loc[:, 2020:2025].dropna()
    x = paths.to_numpy()
    checks = []
    for k in range(2, 7):
        reference = KMeans(n_clusters=k, n_init=50, random_state=SEED).fit(x)
        stability = []
        for seed in range(20):
            trial = KMeans(n_clusters=k, n_init=1, random_state=seed).fit_predict(x)
            stability.append(adjusted_rand_score(reference.labels_, trial))
        checks.append(dict(k=k, silhouette=silhouette_score(x, reference.labels_),
                           inertia=reference.inertia_, ari=np.mean(stability)))
        if k == 4:
            # Number groups from the lowest to the highest final-year mean.
            order = np.argsort(reference.cluster_centers_[:, -1])
            labels = np.argsort(order)[reference.labels_] + 1
    groups = pd.DataFrame({"code": paths.index, "name": paths.index.map(names),
                           "cluster": labels})
    centers = paths.add_prefix("y").groupby(labels).mean()
    centers.index.name = "cluster"
    centers.columns.name = None
    centers.insert(0, "n", np.bincount(labels)[1:])
    return groups, centers.reset_index(), pd.DataFrame(checks)


def build():
    panel, names = read_panel()
    predictions, fits, training = experiment(panel, names)
    groups, centers, sensitivity = cluster(panel, names)
    return dict(predictions=predictions, scores=score(predictions), clusters=groups,
                centers=centers, sensitivity=sensitivity, bootstrap=bootstrap(predictions),
                fits=fits, training=training, leave_one_out=leave_one_out(predictions))


def save(tables, output=ROOT / "results"):
    """Keep the browser snapshot and CSVs in sync. Missing actuals become JSON null."""
    output.mkdir(parents=True, exist_ok=True)
    snapshot = {}
    for key, table in tables.items():
        table.to_csv(output / f"{key}.csv", index=False, lineterminator="\n")
        snapshot[key] = json.loads(table.to_json(orient="records", double_precision=12))
    (output / "models.json").write_text(json.dumps(snapshot, indent=2, allow_nan=False),
                                       encoding="utf-8")


if __name__ == "__main__":
    with threadpool_limits(limits=1):
        results = build()
        save(results)
    for table in ("scores", "centers", "sensitivity", "bootstrap", "training"):
        print(results[table].head(16).to_string(index=False), "\n")
