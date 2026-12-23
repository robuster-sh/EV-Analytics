# EV Analytics

How well can a model forecast the electric share of new car sales? Compare four forecasts in 49 markets, see where they missed, and explore the sales and charging data behind a global atlas.

[简体中文](README.zh-CN.md) · [Research paper](Research.pdf) · [Data sources](data/SOURCES.md) · [Forecasts](results/predictions.csv)

![EV Analytics market atlas with a world map and market trends](assets/preview.png)

## Open the interactive study

Download the repository ZIP, extract it, and open `index.html` in a browser. The page works offline without Python or a server. GitHub's file viewer displays the HTML source. To serve the interactive version with GitHub Pages, use the repository root as the publishing source after reviewing [data reuse](data/SOURCES.md#map-and-reuse).

- **Market atlas** compares annual sales, the share of new cars sold and reported public charging points from 2010 through 2025. Click a metric to recolor the map, select a year on the chart, or zoom to a region. Try China and Norway in 2025. The market with more electric cars sold has the lower sales share.
- **Adoption paths** groups 53 markets by their 2020–2025 sales shares. Select a group to compare its mean with individual trajectories.
- **Forecast lab** shows errors by market and year in a heatmap. Inspect Iceland in 2024, then omit Iceland from the scorecard. The model with the smallest root mean squared error changes even though every forecast stays fixed.
- **Research paper** combines the design, results and limitations in a printable report.

![Forecast analysis comparing model errors across markets and test years](assets/analysis.png)

## What the forecasts show

The random forest had the smallest mean absolute error (MAE) in 2023, at **3.37 percentage points**. Over all three test years the line had the lowest MAE, while carrying forward the 2022 share had the lowest root mean squared error (RMSE). RMSE gives greater weight to large misses.

| Forecast | MAE | RMSE | Mean signed error |
| --- | ---: | ---: | ---: |
| Carry forward 2022 | 6.48 | **8.94** | −5.30 |
| Linear trend | **5.60** | 9.09 | −1.09 |
| Logistic curve | 12.49 | 18.25 | +11.22 |
| Random forest | 10.63 | 14.84 | +8.85 |

[Scores](results/scores.csv) use percentage points and weight all 147 market-years equally. Signed error is forecast minus observed share. A positive value means the forecast was too high.

**How much does the sample matter?** The linear model reduced MAE by 0.88 points relative to carrying forward 2022. Across [5,000 paired bootstrap samples](results/bootstrap.csv) of whole markets, the central 95% interval for linear MAE minus carry-forward MAE ranged from −2.48 to +0.82. The interval crosses zero. Each draw keeps a market's three years together. This check measures sensitivity to market composition and leaves common shocks and model retraining outside its scope.

## How the experiment works

1. **Build the panel.** [build.py](build.py) combines International Energy Agency (IEA) sales and share series processed by Our World in Data with historical IEA charging records. Electric cars include battery-electric and plug-in hybrid cars. The denominator is all new cars sold in the same market and year. Charging totals sum available public slow, fast and ultra-fast categories. Blanks indicate missing values. The [panel](results/panel.csv) covers 60 markets with varying year coverage and keeps the published world series separate.
2. **Freeze forecasts at 2022.** [models.py](models.py) uses sales shares alone. The baseline repeats the 2022 observation. Each market gets its own least-squares line and nondecreasing logistic curve with a 100% ceiling, fitted on 2017–2022. Separate random forests learn one-, two- and three-year changes from all eligible historical windows across markets through 2022. Each forest uses the latest level and two annual changes, 300 trees, at least four samples per leaf and seed 42. All predictions stay within 0–100%.
3. **Score the holdout.** After fitting, the study keeps the 49 markets with complete records from 2017 through 2025. It scores 2023–2025 from one forecast origin. Target year and forecast horizon therefore change together. [Leave-one-out scores](results/leave_one_out.csv) remove one market at a time from evaluation only. A separate fit through 2025 generates an **unscored 2026 scenario**. Model disagreement gives no confidence level.
4. **Explore trajectories separately.** K-means uses six annual shares in percentage points, preserving differences in adoption levels. The four-group view is exploratory. [Sensitivity checks](results/sensitivity.csv) compare two through six groups using silhouette scores, within-group squared distances and agreement across initializations. The [labels](results/clusters.csv) and [group means](results/centers.csv) use later data and stay out of the forecasts.

The snapshot may contain historical revisions made after 2022. Requiring complete records favors markets with longer reporting histories. The results describe one historical test and cannot establish causes of adoption.

## Reproduce the study

Use Python 3.13 with a fresh virtual environment. Activate it and run these commands from the repository root.

```sh
python -m pip install -r requirements.txt
python build.py
python -m unittest -v
```

Only package installation requires a network connection. The build verifies the frozen inputs against [SHA-256 hashes](checksums.json), fits the models, writes [CSV and JSON results](results/), and assembles `index.html`. Inspect [curve coefficients](results/fits.csv) and [forest training counts](results/training.csv) to check the fits. Tests cover source values, market coverage, future-data leakage, score arithmetic, clustering and agreement with a fresh fit. Floating-point results may vary slightly by platform.

After editing [web/](web/), run `python build.py --web-only` to reuse saved fits. A full build replaces generated results and HTML. If the analysis changes, revise the report text and print a new PDF from the paper tab.

## Sources and disclosure

The [data notes](data/SOURCES.md) document the IEA and Our World in Data series, edition labels, transformations, coverage and Natural Earth map boundaries. Keep the attributions and check applicable terms before redistributing source files or the embedded data in `index.html`. Each source may have its own reuse conditions.

AI assisted with code, the interface and written explanations. The analysis uses public data.
