"""Sample generation. Every product attribute is drawn with np.random.randint.

No database is used: products live in plain Python lists of dicts, in memory.
"""
import numpy as np

# Inclusive ranges for each attribute (np.random.randint's `high` is exclusive,
# so we pass high + 1 below).
RANGES = {
    "price": (10, 1000),
    "weight": (1, 50),
    "priority": (1, 5),
    "profit": (5, 500),
}


def generate_products(n, seed=None):
    """Return a list of `n` products, each a dict with id/price/weight/priority/profit."""
    if seed is not None:
        np.random.seed(int(seed))

    cols = {
        name: np.random.randint(lo, hi + 1, size=n).tolist()
        for name, (lo, hi) in RANGES.items()
    }
    return [
        {
            "id": i + 1,
            "price": cols["price"][i],
            "weight": cols["weight"][i],
            "priority": cols["priority"][i],
            "profit": cols["profit"][i],
        }
        for i in range(n)
    ]


def summarize(products, bins=20):
    """Basic stats and histograms used by the inventory dashboard."""
    if not products:
        return {"count": 0}
    out = {"count": len(products)}
    for key in ("price", "weight", "profit"):
        arr = np.fromiter((p[key] for p in products), dtype=np.int64, count=len(products))
        counts, edges = np.histogram(arr, bins=bins, range=RANGES[key])
        out[key] = {
            "min": int(arr.min()),
            "max": int(arr.max()),
            "mean": round(float(arr.mean()), 2),
            "sum": int(arr.sum()),
            "hist": counts.tolist(),
            "edges": [round(float(e), 1) for e in edges],
        }
    pr = np.fromiter((p["priority"] for p in products), dtype=np.int64, count=len(products))
    out["priority"] = {str(v): int((pr == v).sum()) for v in range(1, 6)}
    return out
