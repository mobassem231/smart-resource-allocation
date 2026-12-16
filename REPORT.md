# Technical Report — Smart Resource Allocation & Optimization

All algorithms are implemented from scratch in pure Python (`algorithms/`).
Samples are generated with `np.random.randint`; nothing is stored in a database.
Numbers below come from `python main.py` (Python 3.10, Windows, best-of-N wall time).

| Attribute | Range (randint) |
|---|---|
| Price | 10 – 1000 |
| Weight | 1 – 50 |
| Priority | 1 – 5 |
| Expected profit | 5 – 500 |

---

## Task 1 — Experimental results

| n | Key | Merge Sort (ms) | Randomized QuickSort (ms) | Python `sorted()` (ms) | Merge ns/(n log n) | Quick ns/(n log n) |
|---:|---|---:|---:|---:|---:|---:|
| 100 | price | 0.279 | 0.294 | 0.018 | 419.8 | 442.7 |
| 100 | profit | 0.279 | 0.301 | 0.013 | 420.1 | 452.4 |
| 1,000 | price | 3.999 | 3.928 | 0.250 | 401.3 | 394.1 |
| 1,000 | profit | 4.027 | 3.615 | 0.248 | 404.0 | 362.8 |
| 10,000 | price | 54.978 | 37.435 | 3.468 | 413.7 | 281.7 |
| 10,000 | profit | 54.936 | 32.194 | 3.307 | 413.4 | 242.3 |
| 100,000 | price | 774.731 | 497.074 | 43.229 | 466.4 | 299.3 |
| 100,000 | profit | 741.507 | 439.327 | 39.842 | 446.4 | 264.5 |

Every output was checked against Python's `sorted()`; all runs were correct.

**Discussion.** For 100 elements the two are equal (overhead dominates). From
10,000 elements on, Randomized QuickSort is about 1.5–1.7× faster. Reasons:

* QuickSort partitions in place; Merge Sort copies every element into a buffer
  and back at each of its ⌈log₂ n⌉ levels.
* `randint` over a small range produces many duplicates (100,000 products share
  only 991 distinct prices). The 3-way partition puts all keys equal to the pivot
  in their final place at once, so later recursion works on fewer elements.
  This is why QuickSort's ns/(n log n) ratio actually *falls* as n grows.

> Your exact times will differ by machine; run `python main.py` or the
> benchmark button in the web UI to regenerate them.

---

## Task 3 — Divide & Conquer and complexity analysis

### 3.1 How Merge Sort divides the problem
`_merge_sort(a, lo, hi)` splits `a[lo:hi]` at `mid = (lo+hi)//2` into two halves
of size ⌊n/2⌋ and ⌈n/2⌉ (**divide**), sorts each half recursively (**conquer**)
and merges the two sorted halves with a single linear scan (**combine**). A
sub-array of length ≤ 1 is the base case.

### 3.2 Recurrence

    T(n) = 2·T(n/2) + c·n,     T(1) = c

### 3.3 Solving it
**Recursion tree.** Level *j* has 2ʲ sub-problems of size n/2ʲ; merging them costs
2ʲ · c·n/2ʲ = c·n. There are log₂ n + 1 levels, so

    T(n) = c·n·(log₂ n + 1) = Θ(n log n)

**Master theorem.** a = 2, b = 2, f(n) = Θ(n) = Θ(n^{log_b a}) → case 2 →
T(n) = Θ(n log n). This holds for the best, average and worst case.
Extra space: Θ(n) buffer + Θ(log n) stack.

### 3.4 Expected time of Randomized QuickSort
Let z₁ < z₂ < … < zₙ be the keys in sorted order. zᵢ and zⱼ are compared
only if the first pivot chosen from {zᵢ,…,zⱼ} is zᵢ or zⱼ, with probability
2/(j−i+1). By linearity of expectation

    E[X] = Σ_{i<j} 2/(j−i+1)  ≤  Σ_{i=1}^{n} Σ_{k=2}^{n} 2/k  ≤ 2n·Hₙ = O(n log n)

Equivalently, the expected recurrence T(n) = (1/n)·Σ_q [T(q) + T(n−q−1)] + Θ(n)
solves to Θ(n log n). The randomness is in the algorithm, not the input, so
no input is consistently bad. Worst case Θ(n²) (repeatedly picking an extreme
pivot) has negligible probability. Recursing on the smaller side bounds the
stack at O(log n).

### 3.5 Theory vs experiment
If T(n) = Θ(n log n), then T(n)/(n log₂ n) should be roughly constant.

* Merge Sort: 401 → 414 → 466 ns as n goes 1,000 → 100,000 (×100). Essentially
  flat; the slight rise at 100,000 is cache/memory pressure from list copying.
* QuickSort: 394 → 282 → 299 ns. Flat-to-falling, because duplicate keys
  shrink the effective problem size (with only ~991 distinct keys the 3-way
  version tends towards O(n log d) where d = number of distinct keys).
* Growth check: from 1,000 to 100,000 products, n log n grows 166×. Merge Sort
  grew 194× and QuickSort 127×, both close to the prediction and nowhere
  near the 10,000× a quadratic algorithm would show.

---

## Task 2 — Selection

**Algorithm: Randomized Quickselect** (`algorithms/selection.py`).
Choose a random pivot, 3-way partition, then continue **only** in the part
containing position k.

* k-th cheapest → `randomized_select(items, k, "price")`
* median price → position ⌊n/2⌋+1 (average of the two middle values for even n)
* k-th most profitable → `randomized_select(items, n−k+1, "profit")`

**Complexity.** Expected T(n) = T(n/2) + Θ(n) → n + n/2 + n/4 + … ≤ 2n = Θ(n).
Worst case Θ(n²). For a guaranteed bound, `median_of_medians` (BFPRT) is also
implemented: T(n) ≤ T(n/5) + T(7n/10) + Θ(n) = Θ(n) worst case (larger constant).

**Correctness demo** (`python main.py`, n = 11):

    prices: [884, 674, 259, 653, 962, 978, 266, 799, 669, 724, 885]
    sorted: [259, 266, 653, 669, 674, 724, 799, 884, 885, 962, 978]
    5th cheapest = 674 ✓     median = 724 ✓     (MoM also 674 ✓)

Results also matched the sorted order for n = 1,000 and n = 100,000. The web
UI re-verifies against a full sort on every query.

**Why selection beats sorting for one rank.** Any comparison sort needs
Ω(n log n) comparisons because it must decide the position of every element.
A single rank only needs one position. Quickselect discards on average half of
the remaining elements each round (9 rounds for 100,000 products in the demo),
so total work is linear.

---

## Task 4 — 0/1 Knapsack (Dynamic Programming)

**Formulation.**  maximise Σ pᵢ xᵢ subject to Σ wᵢ xᵢ ≤ W, xᵢ ∈ {0, 1}.

**State.** DP[i][w] = maximum profit using only the first i products with
capacity w.

**Recurrence.**

    DP[0][w] = 0
    DP[i][w] = DP[i−1][w]                                if wᵢ > w
             = max(DP[i−1][w], pᵢ + DP[i−1][w−wᵢ])        otherwise

Answer = DP[n][W].

**Reconstruction.** Start at (n, W). If DP[i][w] ≠ DP[i−1][w], product i was
taken: record it and set w ← w − wᵢ. Move to i−1. The code asserts that the
total weight ≤ W and that the selected profits sum to DP[n][W].

**Example** (8 products, W = 40): max profit **779**, products **{1, 4}**,
weight **38 ≤ 40**. Greedy by profit/weight ratio only reaches 772.

**Complexity.** Time Θ(n·W) (one O(1) cell update per (i, w));
space Θ(n·W) for the full table (needed for reconstruction).

---

## Task 5 — Evaluation

1. **Merge Sort vs Randomized QuickSort.** Both are Θ(n log n) divide & conquer.
   Merge Sort is deterministic, stable, and guaranteed, but uses Θ(n) memory.
   QuickSort is in place and faster in practice (1.5–1.7× here) but not stable,
   with an unlikely Θ(n²) worst case.
2. **Theory vs experiment.** The ratio time/(n log n) stays nearly constant
   over three orders of magnitude, confirming Θ(n log n) (see 3.5).
3. **Selection.** Randomized Quickselect, expected Θ(n); median of medians
   gives worst-case Θ(n). Both verified against full sorting.
4. **Why DP suits knapsack.** *Optimal substructure*: an optimal solution for
   (i, w) consists of an optimal solution for (i−1, w) or (i−1, w−wᵢ).
   *Overlapping sub-problems*: brute force examines 2ⁿ subsets and recomputes
   the same (i, w) pairs repeatedly; the table solves each of the (n+1)(W+1)
   sub-problems once. Greedy choices are not safe for 0/1 items, as the example
   shows.
5. **Limitations and improvements.**
   * Pure-Python recursion and dict access give large constants; built-in Timsort
     (C) is ~15× faster. NumPy key arrays or a compiled language would help.
   * Merge Sort: insertion sort for small runs, skip merge when halves are already
     ordered, alternate buffers to avoid copying back.
   * QuickSort: introsort fallback to heapsort removes the Θ(n²) worst case.
   * Knapsack is pseudo-polynomial: Θ(nW) explodes for large W. Use a single
     row (Θ(W) memory) when only the value is needed; Hirschberg-style divide
     & conquer to reconstruct in Θ(W) memory; branch and bound or an FPTAS for
     very large capacities.
   * Only one constraint (weight) is modelled. Adding the budget as a second
     constraint gives a 2-D knapsack, DP[i][w][b], costing Θ(n·W·B).
