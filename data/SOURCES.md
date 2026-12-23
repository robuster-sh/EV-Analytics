# EV Analytics data notes

The project uses a frozen snapshot downloaded on **17 December 2026**. Historical observations cover 2010–2025. The 2026 model scenarios come from this project. No published projection enters the experiment.

## Sales and market share

The International Energy Agency (IEA) supplies the underlying data. Our World in Data (OWID) processes the series and publishes the Grapher downloads. Each adjacent JSON file preserves the corresponding Grapher metadata response.

| Input | Measure | Source and files |
| --- | --- | --- |
| [share.csv](share.csv) | Electric cars as a percentage of all new cars sold in a market that year, on a 0–100 scale | [OWID chart](https://ourworldindata.org/grapher/electric-car-sales-share) · [CSV](https://ourworldindata.org/grapher/electric-car-sales-share.csv) · [metadata](https://ourworldindata.org/grapher/electric-car-sales-share.metadata.json) saved as [share.json](share.json) · [indicator 820022](https://api.ourworldindata.org/v1/indicators/820022.metadata.json) |
| [sales.csv](sales.csv) | Number of new electric cars sold that year | [OWID chart](https://ourworldindata.org/grapher/electric-car-sales) · [CSV](https://ourworldindata.org/grapher/electric-car-sales.csv) · [metadata](https://ourworldindata.org/grapher/electric-car-sales.metadata.json) saved as [sales.json](sales.json) · [indicator 820028](https://api.ourworldindata.org/v1/indicators/820028.metadata.json) |

Electric cars include battery-electric and plug-in hybrid cars. Sales measure an annual flow. The share uses all new car sales in that market as its denominator. Neither series describes the total fleet on the road.

**Edition discrepancy.** Both saved files cite *Global EV Outlook 2026* under `chart.citation`. Their column-level `citationShort` and `citationLong` fields cite *Global EV Outlook 2025*. Both list a 15 June 2026 update and observations through 2025. The files retain both labels. The chart links, indicator IDs, retrieval date and [checksums](../checksums.json) identify the exact snapshot used here.

## Public charging points

The IEA [Global EV Data Explorer](https://www.iea.org/data-and-statistics/data-tools/global-ev-data-explorer) provides historical records and projections. This project stores 16 historical API responses, [points2010.json](points2010.json) through [points2025.json](points2025.json). For each file, substitute its four-digit year in the [2025 API request](https://api.iea.org/electric-vehicles?year=2025&parameter=EV%20charging%20points&category=Historical).

The 1,403 source records include regions and individual markets. They use mode `EVSE`, category `Historical`, parameter `EV charging points` and unit `charging points`. A site can contain multiple points. The panel sums only published public slow, fast and ultra-fast categories for each market-year. A missing category remains blank. If all are missing, the total is blank. Published figures may be rounded, and category coverage can differ over time.

## Joining the records

1. [build.py](../build.py) groups both OWID series by three-letter market code and year. It keeps the published World series (`OWID_WRL`) separately. Europe, the EU and residual regions are excluded. World values come directly from each provider.
2. Charging records match market name and year after converting `USA` to United States, `Korea` to South Korea, `Viet Nam` to Vietnam and `Turkiye` to Turkey. The EU remains outside the panel. Locations outside the OWID market list, such as Uruguay, do not enter the map.
3. [panel.csv](../results/panel.csv) contains 759 observations across 60 individual markets and 16 World rows. The market rows have 759 sales values, 757 shares and 437 charging totals across 42 markets. Lithuania in 2018 and Bulgaria in 2020 have sales counts but no reported share. In 2025, 59 markets have sales and share data and 42 have charging data. A blank always represents an unavailable value.
4. [models.py](../models.py) reads only the individual market shares. It scores forecasts on the 49 markets with complete 2017–2025 records after fitting through 2022. Clustering requires complete 2020–2025 records. These selections can favor markets with longer reporting histories. The snapshot may include revisions made after 2022.

For a quick audit, the 2025 World records report 21.2 million sales and a 25% share. Adding 4.30 million slow, 1.70 million fast and 0.97 million ultra-fast points yields 6.97 million public charging points.

## Map and reuse

Made with [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) public-domain boundaries. [map.json](map.json) contains low-resolution SVG paths projected to Equal Earth (EPSG:8857) from the Natural Earth fixture in pyogrio 0.12.1. The map omits Antarctica. Singapore and Seychelles use enlarged location dots. Three background areas use local identifiers `XNC`, `XSL` and `XKX` and carry no market data. Boundaries are for orientation.

The IEA explorer page displays [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Retain attribution to the IEA, OWID and Natural Earth and identify the transformations above. Check the [IEA terms](https://www.iea.org/terms) and [OWID reuse guidance](https://ourworldindata.org/faqs) for the specific material before redistributing source files or embedded data. The explorer page label alone does not establish the terms for every upstream dataset.
