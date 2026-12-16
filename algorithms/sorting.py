"""Task 1 - Merge Sort and Randomized QuickSort, implemented from scratch.

Both functions take a list of product dicts and the attribute to sort by,
and return a NEW list sorted in ascending order (the input is not modified).
"""
import random


# --------------------------------------------------------------------------- #
# Merge Sort  -  T(n) = 2T(n/2) + Θ(n)  =>  Θ(n log n) in every case, stable
# --------------------------------------------------------------------------- #
def merge_sort(items, key):
    a = list(items)
    n = len(a)
    if n < 2:
        return a
    buf = [None] * n          # one auxiliary buffer reused by every merge -> Θ(n) extra space
    _merge_sort(a, buf, 0, n, key)
    return a


def _merge_sort(a, buf, lo, hi, key):
    """Sort a[lo:hi]."""
    if hi - lo < 2:                      # base case: 0 or 1 element is already sorted
        return
    mid = (lo + hi) // 2                 # DIVIDE into two halves of size ~n/2
    _merge_sort(a, buf, lo, mid, key)    # CONQUER left half
    _merge_sort(a, buf, mid, hi, key)    # CONQUER right half
    _merge(a, buf, lo, mid, hi, key)     # COMBINE in linear time


def _merge(a, buf, lo, mid, hi, key):
    i, j, k = lo, mid, lo
    while i < mid and j < hi:
        if a[i][key] <= a[j][key]:       # `<=` keeps equal keys in original order (stable)
            buf[k] = a[i]
            i += 1
        else:
            buf[k] = a[j]
            j += 1
        k += 1
    while i < mid:
        buf[k] = a[i]
        i += 1
        k += 1
    while j < hi:
        buf[k] = a[j]
        j += 1
        k += 1
    a[lo:hi] = buf[lo:hi]


# --------------------------------------------------------------------------- #
# Randomized QuickSort  -  expected Θ(n log n), worst case Θ(n²) (very unlikely)
# --------------------------------------------------------------------------- #
def randomized_quicksort(items, key):
    a = list(items)
    _quicksort(a, 0, len(a) - 1, key)
    return a


def partition3(a, lo, hi, key, pivot):
    """Dijkstra 3-way partition of a[lo..hi] around `pivot`.

    Afterwards:  a[lo..lt-1] < pivot,  a[lt..gt] == pivot,  a[gt+1..hi] > pivot.
    The 3-way split matters here because np.random.randint produces many
    duplicate prices/profits; a 2-way partition would degrade on them.
    """
    lt, i, gt = lo, lo, hi
    while i <= gt:
        v = a[i][key]
        if v < pivot:
            a[lt], a[i] = a[i], a[lt]
            lt += 1
            i += 1
        elif v > pivot:
            a[i], a[gt] = a[gt], a[i]
            gt -= 1
        else:
            i += 1
    return lt, gt


def _quicksort(a, lo, hi, key):
    # Recurse on the smaller side and loop on the larger one, so the
    # recursion depth is O(log n) even in unlucky runs.
    while lo < hi:
        pivot = a[random.randint(lo, hi)][key]      # uniformly random pivot
        lt, gt = partition3(a, lo, hi, key, pivot)
        if lt - lo < hi - gt:
            _quicksort(a, lo, lt - 1, key)
            lo = gt + 1
        else:
            _quicksort(a, gt + 1, hi, key)
            hi = lt - 1


ALGORITHMS = {
    "merge": ("Merge Sort", merge_sort),
    "quick": ("Randomized QuickSort", randomized_quicksort),
}


def is_sorted(items, key):
    return all(items[i][key] <= items[i + 1][key] for i in range(len(items) - 1))
