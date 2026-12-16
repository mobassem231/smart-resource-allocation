---
title: Smart Resource Allocation
emoji: 📊
colorFrom: green
colorTo: gray
sdk: docker
app_port: 7860
---

# Allocate — Smart Resource Allocation & Optimization

Algorithm Design & Analysis practical exam. Python + Flask, no database.
Products are generated with `np.random.randint` and kept in memory.

## Run

```bash
pip install -r requirements.txt
python app.py          # web UI at http://127.0.0.1:5000
python main.py         # console run of every task (add --quick to skip n = 100,000)
```

## Structure

```
algorithms/
  data.py        sample generation (np.random.randint) + summary stats
  sorting.py     Merge Sort, Randomized QuickSort (3-way partition)
  selection.py   Randomized Quickselect, Median of Medians, k-th cheapest / median / k-th profitable
  knapsack.py    0/1 knapsack DP table + reconstruction, greedy baseline
  benchmark.py   timing for 100 / 1,000 / 10,000 / 100,000 products
app.py           Flask JSON API, in-memory state
main.py          console version of all tasks
static/          responsive front end (HTML / CSS / vanilla JS)
REPORT.md        written analysis (Tasks 3 and 5)
```

## Web UI

| Page | What it does |
|---|---|
| Inventory | Generate 100 – 200,000 products, histograms, paged table |
| Sorting | Sort by price/profit with either algorithm, verified output, benchmark chart (log-log) against c·n log n |
| Selection | k-th cheapest, median price, k-th most profitable; quickselect vs median of medians vs full sort; round-by-round trace |
| Knapsack | DP solve with capacity/size sliders, DP heat map with reconstruction path, numeric table for small cases, greedy comparison |
| Report | Recurrences, complexity analysis, live benchmark tables |
