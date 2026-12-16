import random


def merge_sort(items, key):
    a = list(items)
    n = len(a)
    if n < 2:
        return a
    buf = [None] * n
    _merge_sort(a, buf, 0, n, key)
    return a


def _merge_sort(a, buf, lo, hi, key):

    if hi - lo < 2:
        return
    mid = (lo + hi) // 2
    _merge_sort(a, buf, lo, mid, key)
    _merge_sort(a, buf, mid, hi, key)
    _merge(a, buf, lo, mid, hi, key)


def _merge(a, buf, lo, mid, hi, key):
    i, j, k = lo, mid, lo
    while i < mid and j < hi:
        if a[i][key] <= a[j][key]:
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


def randomized_quicksort(items, key):
    a = list(items)
    _quicksort(a, 0, len(a) - 1, key)
    return a


def partition3(a, lo, hi, key, pivot):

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


    while lo < hi:
        pivot = a[random.randint(lo, hi)][key]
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
