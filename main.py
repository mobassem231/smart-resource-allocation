"""Command-line run of every exam task (no web server needed).

    python main.py            # full run, including the 100,000-product benchmark
    python main.py --quick    # skip the 100,000 size
"""
import argparse
import math

from algorithms import benchmark, data, knapsack, selection, sorting


def line(title):
    print(f"\n{'=' * 72}\n{title}\n{'=' * 72}")


def show(products, limit=10):
    print(f"  {'ID':>6} {'Price':>6} {'Weight':>6} {'Prio':>4} {'Profit':>6}")
    for p in products[:limit]:
        print(f"  {p['id']:>6} {p['price']:>6} {p['weight']:>6} {p['priority']:>4} {p['profit']:>6}")


def task1(sizes):
    line("TASK 1 - Sorting (Merge Sort vs Randomized QuickSort)")
    sample = data.generate_products(15, seed=1)
    for key in ("price", "profit"):
        for algo, (label, fn) in sorting.ALGORITHMS.items():
            out = fn(sample, key)
            print(f"\n{label} by {key}  (sorted: {sorting.is_sorted(out, key)})")
            show(out, 15)

    print("\nExecution times (ms, best of repeats):")
    rows = benchmark.run_benchmark(sizes)
    print(f"  {'n':>8} {'key':>7} {'merge':>10} {'quick':>10} {'sorted()':>10} {'merge/nlogn':>12} {'quick/nlogn':>12} ok")
    for n in sizes:
        for key in ("price", "profit"):
            r = {x["algorithm"]: x for x in rows if x["n"] == n and x["key"] == key}
            print(f"  {n:>8} {key:>7} {r['merge']['ms']:>10.3f} {r['quick']['ms']:>10.3f} {r['builtin']['ms']:>10.3f}"
                  f" {r['merge']['ns_per_nlogn']:>11.1f}ns {r['quick']['ns_per_nlogn']:>11.1f}ns"
                  f" {r['merge']['correct'] and r['quick']['correct']}")
    return rows


def task2():
    line("TASK 2 - Selection (Randomized Quickselect, Median of Medians)")
    for n, seed in ((11, 3), (1000, 4), (100_000, 5)):
        items = data.generate_products(n, seed)
        by_price = sorting.merge_sort(items, "price")
        by_profit = sorting.merge_sort(items, "profit")
        k = min(5, n)
        trace = []
        cheap = selection.kth_cheapest(items, k, trace)
        med, _ = selection.median_price(items)
        prof = selection.kth_most_profitable(items, k)
        mom = selection.median_of_medians(items, k, "price")
        mid = n // 2
        exp_med = by_price[mid]["price"] if n % 2 else (by_price[mid - 1]["price"] + by_price[mid]["price"]) / 2
        print(f"\n n = {n}")
        print(f"  {k}th cheapest price      : {cheap['price']:>6}  (sort says {by_price[k-1]['price']}, MoM says {mom['price']})  rounds={len(trace)}")
        print(f"  median price            : {med:>6}  (sort says {exp_med})")
        print(f"  {k}th most profitable     : {prof['profit']:>6}  (sort says {by_profit[n-k]['profit']})")
        if n <= 11:
            print("  prices:", [p["price"] for p in items])
            print("  sorted:", [p["price"] for p in by_price])


def task4():
    line("TASK 4 - 0/1 Knapsack (Dynamic Programming)")
    items = data.generate_products(8, seed=7)
    W = 40
    res = knapsack.knapsack(items, W)
    print("\n Items:")
    for i, p in enumerate(items, 1):
        print(f"  i={i}  id={p['id']:<3} w={p['weight']:<3} p={p['profit']}")
    print(f"\n Capacity W = {W}")
    print(f" Max profit   = {res['max_profit']}")
    print(f" Selected ids = {[p['id'] for p in res['selected']]}")
    print(f" Total weight = {res['total_weight']} (<= {W})")
    g = knapsack.greedy_by_ratio(items, W)
    print(f" Greedy by ratio would get {g['profit']} (weight {g['weight']})")
    print("\n DP table (rows i = 0..n, columns w = 0..W, every 4th column):")
    cols = list(range(0, W + 1, 4))
    print("     " + "".join(f"{c:>5}" for c in cols))
    for i, row in enumerate(res["table"]):
        print(f"  {i:>2} " + "".join(f"{row[c]:>5}" for c in cols))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--quick", action="store_true", help="skip the 100,000-product size")
    args = ap.parse_args()
    sizes = (100, 1_000, 10_000) if args.quick else benchmark.DEFAULT_SIZES
    task1(sizes)
    task2()
    task4()
    print("\nSee REPORT.md for the written analysis (Tasks 3 and 5).")
