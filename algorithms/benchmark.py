"""Experimental comparison of the sorting algorithms (Task 1 / Task 3.5)."""
import math
from operator import itemgetter
from time import perf_counter

from .data import generate_products
from .sorting import ALGORITHMS

DEFAULT_SIZES = (100, 1_000, 10_000, 100_000)


def _repeats(n):
    return 7 if n <= 1_000 else 3 if n <= 10_000 else 1


def time_call(fn, *args, repeats=1):
    """Best-of-`repeats` wall time in seconds, plus the last result."""
    best, out = math.inf, None
    for _ in range(repeats):
        t0 = perf_counter()
        out = fn(*args)
        best = min(best, perf_counter() - t0)
    return best, out


def run_benchmark(sizes=DEFAULT_SIZES, keys=("price", "profit"), seed=2026):
    rows = []
    for n in sizes:
        products = generate_products(n, seed + n)
        reps = _repeats(n)
        nlogn = n * math.log2(n) if n > 1 else 1
        for key in keys:
            reference = [p[key] for p in sorted(products, key=itemgetter(key))]
            for algo_id, (label, fn) in ALGORITHMS.items():
                secs, out = time_call(fn, products, key, repeats=reps)
                rows.append({
                    "n": n,
                    "key": key,
                    "algorithm": algo_id,
                    "label": label,
                    "ms": round(secs * 1000, 4),
                    "ns_per_nlogn": round(secs * 1e9 / nlogn, 3),
                    "correct": [p[key] for p in out] == reference,
                    "repeats": reps,
                })
            # Python's built-in Timsort (C implementation) as a reference line only
            secs, _ = time_call(lambda: sorted(products, key=itemgetter(key)), repeats=reps)
            rows.append({
                "n": n, "key": key, "algorithm": "builtin", "label": "Python sorted() (reference)",
                "ms": round(secs * 1000, 4), "ns_per_nlogn": round(secs * 1e9 / nlogn, 3),
                "correct": True, "repeats": reps,
            })
    return rows
