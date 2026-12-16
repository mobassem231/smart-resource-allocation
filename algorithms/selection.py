"""Task 2 - Selection: find the k-th smallest element without sorting everything.

* randomized_select      - Randomized Quickselect, expected Θ(n)  (main algorithm)
* median_of_medians      - deterministic BFPRT select, worst-case Θ(n) (for comparison)

k is 1-based everywhere: k = 1 is the minimum.
"""
import random

from .sorting import partition3


def randomized_select(items, k, key, trace=None):
    """Return the product holding the k-th smallest `key`.

    If `trace` is a list, the size of the active sub-array is appended at
    every round, which shows the n, ~n/2, ~n/4 ... shrinking pattern.
    """
    n = len(items)
    if not 1 <= k <= n:
        raise ValueError(f"k must be between 1 and {n}")
    a = list(items)                 # work on a copy, Θ(n) extra space
    lo, hi, target = 0, n - 1, k - 1
    while True:
        if trace is not None:
            trace.append(hi - lo + 1)
        if lo == hi:
            return a[lo]
        pivot = a[random.randint(lo, hi)][key]
        lt, gt = partition3(a, lo, hi, key, pivot)
        if target < lt:             # answer is among the smaller elements
            hi = lt - 1
        elif target > gt:           # answer is among the larger elements
            lo = gt + 1
        else:                       # answer equals the pivot -> done
            return a[target]


def _insertion_sort(a, key):
    for i in range(1, len(a)):
        x = a[i]
        j = i - 1
        while j >= 0 and a[j][key] > x[key]:
            a[j + 1] = a[j]
            j -= 1
        a[j + 1] = x
    return a


def median_of_medians(items, k, key):
    """Deterministic selection (BFPRT). T(n) <= T(n/5) + T(7n/10) + Θ(n) = Θ(n)."""
    n = len(items)
    if not 1 <= k <= n:
        raise ValueError(f"k must be between 1 and {n}")
    return _mom(list(items), k - 1, key)


def _mom(a, idx, key):
    while True:
        if len(a) <= 10:
            return _insertion_sort(a, key)[idx]
        medians = []
        for i in range(0, len(a), 5):
            group = _insertion_sort(a[i:i + 5], key)
            medians.append(group[len(group) // 2])
        pivot = _mom(medians, len(medians) // 2, key)[key]
        lows = [x for x in a if x[key] < pivot]
        equal = [x for x in a if x[key] == pivot]
        if idx < len(lows):
            a = lows
        elif idx < len(lows) + len(equal):
            return equal[0]
        else:
            idx -= len(lows) + len(equal)
            a = [x for x in a if x[key] > pivot]


def kth_cheapest(items, k, trace=None):
    return randomized_select(items, k, "price", trace)


def kth_most_profitable(items, k, trace=None):
    # k-th largest == (n - k + 1)-th smallest
    return randomized_select(items, len(items) - k + 1, "profit", trace)


def median_price(items, trace=None):
    """Median price. For even n the two middle values are averaged."""
    n = len(items)
    upper = randomized_select(items, n // 2 + 1, "price", trace)
    if n % 2:
        return upper["price"], upper
    lower = randomized_select(items, n // 2, "price")
    return (lower["price"] + upper["price"]) / 2, upper
