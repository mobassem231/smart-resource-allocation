# Smart Resource Allocation & Optimization — Project Documentation

**Course:** Algorithm Design & Analysis (Practical Exam)  
**Stack:** Python 3.10 · NumPy · Flask · HTML5 / CSS3 / Vanilla JS  
**Storage Model:** 100% In-Memory (No Database)

---

## 1. Project Overview

A company manages a large catalog of products and needs an algorithmic system to analyze inventory, sort items by multiple criteria, retrieve ranked items without sorting the full catalog, and choose the most profitable subset of items without exceeding a carrying capacity $W$.

Each product has five attributes generated synthetically using `numpy.random.randint`:

| Attribute | Key | Type | Inclusive Range | Description |
|---|---|---|---|---|
| Product ID | `id` | `int` | `1 .. n` | Sequential identifier |
| Price | `price` | `int` | `10 .. 1,000` | Unit price of the product |
| Weight | `weight` | `int` | `1 .. 50` | Carrying weight $w_i$ |
| Priority | `priority` | `int` | `1 .. 5` | Business priority level |
| Expected Profit | `profit` | `int` | `5 .. 500` | Expected return $p_i$ |

All core algorithms are implemented from scratch in pure Python inside `algorithms/`. No database is used: generated products live in an in-memory dictionary (`STATE`) inside the Flask process (or in local variables during CLI execution).

---

## 2. System Architecture & Project Structure

```text
aad/
├── algorithms/
│   ├── __init__.py       # Package marker
│   ├── data.py           # np.random.randint sample generator & histogram summaries
│   ├── sorting.py        # Task 1: Merge Sort & 3-way Randomized QuickSort
│   ├── selection.py      # Task 2: Randomized Quickselect & Median of Medians (BFPRT)
│   ├── knapsack.py       # Task 4: 0/1 Knapsack DP, backtracking & greedy baseline
│   └── benchmark.py      # Multi-size timing harness (100 → 100,000) & verification
├── static/
│   ├── index.html        # Single-page app with 5 views (Inventory, Sorting, Selection, Knapsack, Report)
│   ├── style.css         # Legora dark editorial theme, frosted glass panels, responsive layout
│   └── app.js            # API client, SVG charts, DP heatmap, & 5 full-page kinetic canvas scenes
├── app.py                # Flask web server & JSON REST API (in-memory state)
├── main.py               # Standalone CLI runner for Tasks 1, 2, and 4
├── REPORT.md             # Concise technical report (Tasks 3 & 5)
├── DOCUMENTATION.md      # Complete project documentation (this file)
├── DOCUMENTATION.pdf     # Printable PDF version of this documentation
├── README.md             # Quick-start guide
└── requirements.txt      # Python dependencies (numpy>=1.24, flask>=3.0)
```

### Data Flow
1. **Sample Generation:** `algorithms/data.py` calls `np.random.randint(lo, hi + 1, size=n)` for each attribute and assembles a Python list of product dicts.
2. **Algorithm Execution:** Both `app.py` (via HTTP JSON endpoints) and `main.py` (via CLI) invoke the exact same algorithm functions in `algorithms/`.
3. **Frontend Rendering:** `static/app.js` fetches JSON results from Flask and renders paginated tables, interactive SVG histograms/charts, and an HTML5 Canvas DP heatmap with hover tooltips.

---

## 3. Algorithmic Tasks & Complexity Analysis

### 3.1 Task 1 — Sorting Algorithms (`algorithms/sorting.py`)

Both algorithms accept a list of product dicts and a sort key (`"price"` or `"profit"`), returning a **new** list in ascending order without mutating the input.

#### Merge Sort (`merge_sort`)
- **Strategy:** Divide & Conquer. Allocates a single reusable auxiliary buffer of size $n$ (`buf = [None] * n`), splits `a[lo:hi]` at `mid = (lo + hi) // 2`, recursively sorts both halves, and merges in linear time using `<=` to preserve **stability**.
- **Complexity:** $\Theta(n \log n)$ time in best, average, and worst cases; $\Theta(n)$ auxiliary space.

#### Randomized QuickSort (`randomized_quicksort`)
- **Strategy:** Picks a uniformly random pivot from `a[lo..hi]` and applies **Dijkstra's 3-way partition** (`partition3`), splitting elements into `< pivot`, `== pivot`, and `> pivot`. Recurses on the smaller partition and loops on the larger one (tail-call elimination) so stack depth is guaranteed $O(\log n)$.
- **Why 3-way partitioning matters:** Because `np.random.randint` draws from bounded integer ranges (991 distinct prices, 496 distinct profits), large inputs contain many duplicates. Standard 2-way partitioning degrades on duplicates; 3-way partitioning places all equal keys in their final positions in one pass.
- **Complexity:** $\Theta(n \log n)$ expected time, $\Theta(n^2)$ worst case (negligible probability), $O(\log n)$ stack space, not stable.

#### Experimental Benchmark Results (`python main.py`, Python 3.10)

| Input Size $n$ | Key | Merge Sort (ms) | Randomized QuickSort (ms) | Python `sorted()` (ms) | Merge ns / ($n \log_2 n$) | Quick ns / ($n \log_2 n$) | Verified |
|---:|---|---:|---:|---:|---:|---:|:---:|
| 100 | price | 0.279 | 0.294 | 0.018 | 419.8 | 442.7 | Yes |
| 100 | profit | 0.279 | 0.301 | 0.013 | 420.1 | 452.4 | Yes |
| 1,000 | price | 3.999 | 3.928 | 0.250 | 401.3 | 394.1 | Yes |
| 1,000 | profit | 4.027 | 3.615 | 0.248 | 404.0 | 362.8 | Yes |
| 10,000 | price | 54.978 | 37.435 | 3.468 | 413.7 | 281.7 | Yes |
| 10,000 | profit | 54.936 | 32.194 | 3.307 | 413.4 | 242.3 | Yes |
| 100,000 | price | 774.731 | 497.074 | 43.229 | 466.4 | 299.3 | Yes |
| 100,000 | profit | 741.507 | 439.327 | 39.842 | 446.4 | 264.5 | Yes |

*Observation:* For $n \ge 10{,}000$, Randomized QuickSort outperforms Merge Sort by **1.5×–1.7×** because it operates in place and collapses duplicate keys in one pass, whereas Merge Sort copies every element into and out of the auxiliary buffer at every recursion level.

---

### 3.2 Task 2 — Selection Algorithms (`algorithms/selection.py`)

To find a single ranked item without sorting all $n$ products, two linear-time selection algorithms are implemented (1-based rank $k$):

1. **Randomized Quickselect (`randomized_select`)** — Main algorithm: partitions with a random pivot (`partition3`) and continues **only** into the side containing index $k - 1$. Records the shrinking candidate count per round in an optional `trace` list.
   - Expected time: $T(n) = T(n/2) + \Theta(n) \implies \Theta(n)$. Worst case: $\Theta(n^2)$.
2. **Median of Medians / BFPRT (`median_of_medians`)** — Deterministic comparison algorithm: splits elements into groups of 5, finds the median of each group, and recursively selects the median of medians as pivot, guaranteeing at least 30% elimination per step.
   - Worst-case time: $T(n) \le T(n/5) + T(7n/10) + \Theta(n) = \Theta(n)$.

#### Supported Queries
- **$k$-th cheapest product:** `kth_cheapest(items, k)` → `randomized_select(items, k, "price")`
- **Median product price:** `median_price(items)` → selects rank $\lfloor n/2 \rfloor + 1$ (and averages with $\lfloor n/2 \rfloor$ when $n$ is even)
- **$k$-th most profitable product:** `kth_most_profitable(items, k)` → `randomized_select(items, n - k + 1, "profit")`

#### Why Selection Beats Full Sorting
Any comparison-based sorting algorithm requires $\Omega(n \log n)$ comparisons because it must determine the total order of all $n$ elements. When only one order statistic is needed, Quickselect discards roughly half of the remaining elements on each partition ($n + n/2 + n/4 + \dots \le 2n$), completing in $\Theta(n)$ expected time. In testing on $n = 100{,}000$ products, Quickselect located the 5th cheapest product in only **9 partition rounds**.

---

### 3.3 Task 3 — Divide & Conquer and Complexity Analysis

#### Merge Sort Recurrence & Solution
Merge Sort splits an array of size $n$ into two sub-problems of size $n/2$ and combines them in linear time $cn$:

```text
T(n) = 2 T(n/2) + c n,    T(1) = c
```

- **Recursion Tree Method:** At depth $j$, there are $2^j$ sub-problems each of size $n / 2^j$, costing $2^j \cdot c(n / 2^j) = cn$ per level. Across $\log_2 n + 1$ levels:
  $$T(n) = cn(\log_2 n + 1) = \Theta(n \log n)$$
- **Master Theorem:** With $a = 2, b = 2, f(n) = \Theta(n)$ and $n^{\log_b a} = n^{\log_2 2} = n$, Case 2 applies directly:
  $$T(n) = \Theta(n \log n)$$

#### Expected Time Complexity of Randomized QuickSort
Let $z_1 < z_2 < \dots < z_n$ be the keys in sorted order. Elements $z_i$ and $z_j$ are compared if and only if either $z_i$ or $z_j$ is the first pivot chosen from $\{z_i, \dots, z_j\}$, which occurs with probability $2 / (j - i + 1)$. By linearity of expectation:

$$E[\text{comparisons}] = \sum_{i=1}^{n-1} \sum_{j=i+1}^{n} \frac{2}{j - i + 1} \le 2n \sum_{k=2}^{n} \frac{1}{k} = 2n (H_n - 1) = O(n \log n)$$

Because pivots are chosen uniformly at random, expected $\Theta(n \log n)$ performance holds for **every** input distribution.

#### Theoretical vs. Experimental Comparison
If runtime scales as $\Theta(n \log n)$, the normalized ratio $T(n) / (n \log_2 n)$ should remain roughly constant as $n$ grows:
- From $n = 1{,}000$ to $n = 100{,}000$ (100× more items), $n \log_2 n$ increases by **166×**.
- Measured Merge Sort time increased **194×** (4.00 ms → 774.73 ms), with $T(n)/(n \log_2 n)$ staying steady around 401–466 ns.
- Measured Randomized QuickSort time increased **127×** (3.93 ms → 497.07 ms), with its ratio dropping from 394 ns to 299 ns due to 3-way duplicate collapsing.
- Both curves track parallel to the theoretical $c \cdot n \log_2 n$ reference line and diverge dramatically from quadratic $\Theta(n^2)$ growth (which would increase 10,000×).

---

### 3.4 Task 4 — Dynamic Programming: 0/1 Knapsack (`algorithms/knapsack.py`)

#### Mathematical Formulation
Given $n$ products with weights $w_i$ and profits $p_i$, and capacity $W$:

$$\max \sum_{i=1}^{n} p_i x_i \quad \text{subject to} \quad \sum_{i=1}^{n} w_i x_i \le W, \quad x_i \in \{0, 1\}$$

#### DP State & Recurrence
- **State:** `DP[i][w]` = maximum achievable profit using only the first $i$ products with remaining capacity $w$.
- **Base case:** `DP[0][w] = 0` for all $0 \le w \le W$.
- **Recurrence:**
  ```text
  DP[i][w] = DP[i-1][w]                               if w_i > w
           = max(DP[i-1][w], p_i + DP[i-1][w - w_i])  otherwise
  ```
- **Reconstruction:** Starting at $(n, W)$, if `DP[i][w] != DP[i-1][w]`, product $i$ was selected, so we record product $i$ and move to $(i - 1, w - w_i)$; otherwise we move to $(i - 1, w)$. Every run asserts `total_weight <= W` and `sum(selected profits) == DP[n][W]`.
- **Complexity:** $\Theta(n \cdot W)$ time and $\Theta(n \cdot W)$ space (pseudo-polynomial in $W$).

#### Why Dynamic Programming Is Suitable (and Greedy Fails)
- **Optimal Substructure:** An optimal solution for $(i, w)$ builds directly from optimal solutions to $(i-1, w)$ and $(i-1, w - w_i)$.
- **Overlapping Subproblems:** Naive recursion evaluates $2^n$ subsets and recomputes identical $(i, w)$ states repeatedly; bottom-up tabulation computes each of the $(n+1)(W+1)$ states once.
- **Greedy Suboptimality:** In the CLI demo (`n = 8, W = 40, seed = 7`), DP finds optimal profit **779** (weight 38, products `#1` and `#4`), whereas sorting greedily by $p_i / w_i$ only achieves **772** (weight 36).

---

### 3.5 Task 5 — Evaluation, Limitations & Possible Improvements

| Aspect | Current Implementation | Limitation | Possible Improvement |
|---|---|---|---|
| Runtime constant | Pure Python loops & dict lookups | ~15× slower than C Timsort (`sorted()`) | Operate on NumPy arrays / Cython / compiled extension |
| Merge Sort | Top-down recursive down to size 1 | Extra copying & recursion overhead on tiny slices | Switch to Insertion Sort for $n \le 24$; skip merge if already ordered |
| QuickSort | 3-way randomized | Theoretical $\Theta(n^2)$ worst case | Use **Introsort** (fallback to Heapsort if depth $> 2 \log_2 n$) |
| Knapsack Memory | Full $(n+1) \times (W+1)$ table | High RAM for large $W$ | Use a 1-D rolling array ($\Theta(W)$ space) + Hirschberg reconstruction |
| Knapsack Scaling | Pseudo-polynomial $\Theta(nW)$ | Slow if $W$ is very large | Branch & Bound, profit-indexed DP, or an FPTAS |
| Constraints | Single constraint (weight $W$) | Does not simultaneously cap budget $B$ | Extend to 2-D Knapsack `DP[i][w][b]` in $\Theta(n \cdot W \cdot B)$ |

---

## 4. REST API Reference (`app.py`)

All endpoints return JSON and operate on the in-memory `STATE` dictionary. Invalid inputs return HTTP `400` with `{"error": "..."}`.

| Method | Endpoint | Request Body / Query Params | Response Highlights |
|---|---|---|---|
| `GET` | `/` | — | Serves `static/index.html` |
| `POST` | `/api/generate` | `{"n": 1000, "seed": 42}` (`1 ≤ n ≤ 200,000`) | `summary` (stats + histograms), `seed`, `ms` |
| `GET` | `/api/summary` | — | Current inventory `summary` and `seed` |
| `GET` | `/api/products` | `?which=original\|sorted&offset=0&limit=25` | `total`, `offset`, `rows` (paginated) |
| `POST` | `/api/sort` | `{"key": "price"\|"profit", "order": "asc"\|"desc", "algorithms": ["merge","quick"]}` | Per-algorithm `ms`, `correct`, `preview` |
| `POST` | `/api/benchmark` | `{"sizes": [100, 1000, 10000, 100000]}` | `rows` (timings & `ns_per_nlogn`), `total_s` |
| `POST` | `/api/select` | `{"k_cheap": 5, "k_profit": 3}` | `cheap`, `median`, `profit` results, `trace`, timings & verification |
| `POST` | `/api/knapsack` | `{"n": 12, "capacity": 60, "seed": 7, "source": "random"\|"inventory"}` | `max_profit`, `selected`, `total_weight`, `grid`, `path`, `greedy`, `ms` |

---

## 5. Frontend Design & Interactive Visuals (`static/`)

The web interface uses a **Legora-inspired dark editorial theme** (`#0a0c10` obsidian base, frosted translucent glass cards with `backdrop-filter: blur(14px)`, `1px` hairlines, deep forest green `#005032` / lime `#d0f289` / amber `#e68846` accents, `Inter` + `Fragment Mono` typography).

### Views & Per-Page Full-Screen Animated Backgrounds
A single responsive 60fps HTML5 `<canvas>` (`#bgCanvas`) covers 100% of the viewport behind every page and smoothly cross-fades to a distinct visual scene per tab (with a **`Live · Pause`** toggle in the navbar and `prefers-reduced-motion` support):

| Page | Interactive Features | Full-Page Animated Background Scene |
|---|---|---|
| **Inventory** | Generate 100–200,000 products, seed control, SVG price/profit histograms, paginated table | **Architectural Constellation:** perforated glass dot-matrix, vertical mullions & 2D luminous node mesh |
| **Sorting** | Sort by price/profit (asc/desc), live verification, log-log benchmark chart vs. $c \cdot n \log n$ | **Divide & Conquer Cascade:** full-screen sorting bars sweeping between waves & sorted order + pivot beam |
| **Selection** | Find $k$-th cheapest, median, $k$-th most profitable; round-by-round shrink chart; timing bars | **Quickselect Targeting Field:** pulsing concentric rank rings, narrowing `[lo..hi]` brackets & candidate dots |
| **Knapsack** | Sliders for $n$ & $W$, 4-cell Bento stats, interactive DP canvas heatmap with hover tooltips, numeric table | **Dynamic Programming Lattice:** full-page DP grid with diagonal emerald waves & glowing lime backtracking path |
| **Report** | Complete Tasks 3 & 5 write-up with live tables populated from the Sorting benchmark | **Asymptotic Ribbons:** calm floating $O(n)$, $O(n \log n)$, and $O(n^2)$ curves |

### Responsive Breakpoints
- **Desktop (`> 1120px`):** Two-column workspace (fluid canvas + sticky 320px inspector).
- **Tablet (`≤ 1120px`):** Single-column flow with inspector panels arranged horizontally at top.
- **Mobile (`≤ 960px` / `≤ 720px`):** Compact header + sticky 5-tab bottom navigation bar, stacked metric grids, and horizontally scrollable tables.

---

## 6. Setup, Running & Verification

### Installation
```powershell
pip install -r requirements.txt
```

### Run the Web Application
```powershell
python app.py
# Open http://127.0.0.1:5000 in your browser
```

### Run the Console Exam Suite
```powershell
python main.py          # Full run including n = 100,000 benchmark
python main.py --quick  # Fast run (up to n = 10,000)
```

### Verification Checklist
- [x] All product attributes generated with `np.random.randint`; zero database usage.
- [x] Merge Sort & Randomized QuickSort verified identical to `sorted()` across 100 → 100,000 products on both `price` and `profit`.
- [x] Randomized Quickselect & Median of Medians verified exact against sorted positions across $n = 11, 1{,}000, 100{,}000$.
- [x] 0/1 Knapsack DP verified for weight constraint ($\sum w_i \le W$), optimal profit reconstruction, and outperforming greedy-by-ratio.
- [x] All Flask API endpoints tested (200 OK on valid requests, 400 on invalid parameters).
- [x] Responsive dark UI & all 5 per-page animated backgrounds visually verified on desktop (`1440px`) and mobile (`520px`).
