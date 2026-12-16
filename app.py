"""Flask server - all state is kept in memory (no database)."""
from operator import itemgetter
from time import perf_counter

from flask import Flask, jsonify, request, send_from_directory

from algorithms import benchmark, data, knapsack, selection, sorting

app = Flask(__name__, static_folder="static", static_url_path="/static")

# The whole "database": plain Python objects living in this process.
STATE = {"products": data.generate_products(1000, 42), "sorted": [], "sorted_meta": None, "seed": 42}

MAX_PRODUCTS = 200_000


def clamp_int(value, default, lo, hi):
    try:
        v = int(value)
    except (TypeError, ValueError):
        return default
    return max(lo, min(hi, v))


def opt_seed(value):
    if value in (None, ""):
        return None
    return clamp_int(value, None, 0, 2**32 - 1)


def page(rows):
    offset = clamp_int(request.args.get("offset"), 0, 0, max(len(rows) - 1, 0))
    limit = clamp_int(request.args.get("limit"), 25, 1, 500)
    return {"total": len(rows), "offset": offset, "rows": rows[offset:offset + limit]}


@app.errorhandler(ValueError)
def bad_value(err):
    return jsonify(error=str(err)), 400


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/slides")
def slides():
    return send_from_directory(app.static_folder, "slides.html")


# ---------------------------------------------------------------- inventory
@app.post("/api/generate")
def generate():
    body = request.get_json(silent=True) or {}
    n = clamp_int(body.get("n"), 1000, 1, MAX_PRODUCTS)
    seed = opt_seed(body.get("seed"))
    t0 = perf_counter()
    STATE["products"] = data.generate_products(n, seed)
    elapsed = (perf_counter() - t0) * 1000
    STATE.update(sorted=[], sorted_meta=None, seed=seed)
    return jsonify(summary=data.summarize(STATE["products"]), seed=seed, ms=round(elapsed, 2))


@app.get("/api/summary")
def summary():
    return jsonify(summary=data.summarize(STATE["products"]), seed=STATE["seed"])


@app.get("/api/products")
def products():
    which = request.args.get("which", "original")
    rows = STATE["sorted"] if which == "sorted" else STATE["products"]
    return jsonify(page(rows))


# ---------------------------------------------------------------- task 1
@app.post("/api/sort")
def sort_products():
    body = request.get_json(silent=True) or {}
    key = body.get("key", "price")
    if key not in ("price", "profit"):
        raise ValueError("key must be 'price' or 'profit'")
    algos = body.get("algorithms") or ["merge", "quick"]
    descending = body.get("order") == "desc"
    items = STATE["products"]
    if not items:
        raise ValueError("Generate products first")

    reference = [p[key] for p in sorted(items, key=itemgetter(key))]
    results, last = [], None
    for algo in algos:
        if algo not in sorting.ALGORITHMS:
            raise ValueError(f"unknown algorithm '{algo}'")
        label, fn = sorting.ALGORITHMS[algo]
        t0 = perf_counter()
        out = fn(items, key)
        ms = (perf_counter() - t0) * 1000
        results.append({
            "algorithm": algo, "label": label, "ms": round(ms, 3),
            "correct": [p[key] for p in out] == reference,
        })
        last = out

    if descending:
        last = last[::-1]
    STATE["sorted"] = last
    STATE["sorted_meta"] = {"key": key, "order": "desc" if descending else "asc"}
    return jsonify(n=len(items), key=key, order=STATE["sorted_meta"]["order"],
                   results=results, preview=last[:25])


@app.post("/api/benchmark")
def run_benchmark():
    body = request.get_json(silent=True) or {}
    sizes = body.get("sizes") or list(benchmark.DEFAULT_SIZES)
    sizes = [clamp_int(s, 100, 2, MAX_PRODUCTS) for s in sizes][:6]
    t0 = perf_counter()
    rows = benchmark.run_benchmark(sizes)
    return jsonify(rows=rows, sizes=sizes, total_s=round(perf_counter() - t0, 2))


# ---------------------------------------------------------------- task 2
def _timed(fn, *args):
    t0 = perf_counter()
    out = fn(*args)
    return out, round((perf_counter() - t0) * 1000, 3)


@app.post("/api/select")
def select():
    body = request.get_json(silent=True) or {}
    items = STATE["products"]
    n = len(items)
    if not n:
        raise ValueError("Generate products first")
    k_cheap = clamp_int(body.get("k_cheap"), 1, 1, n)
    k_profit = clamp_int(body.get("k_profit"), 1, 1, n)

    # Full sorts, used as the baseline and to verify correctness.
    by_price, sort_price_ms = _timed(sorting.merge_sort, items, "price")
    by_profit, sort_profit_ms = _timed(sorting.merge_sort, items, "profit")

    def run(kind):
        trace = []
        if kind == "cheap":
            prod, ms = _timed(selection.kth_cheapest, items, k_cheap, trace)
            _, mom_ms = _timed(selection.median_of_medians, items, k_cheap, "price")
            expected = by_price[k_cheap - 1]["price"]
            return dict(k=k_cheap, product=prod, value=prod["price"], expected=expected,
                        quickselect_ms=ms, mom_ms=mom_ms, sort_ms=sort_price_ms, trace=trace)
        if kind == "median":
            (value, prod), ms = _timed(selection.median_price, items, trace)
            _, mom_ms = _timed(selection.median_of_medians, items, n // 2 + 1, "price")
            mid = n // 2
            expected = by_price[mid]["price"] if n % 2 else (by_price[mid - 1]["price"] + by_price[mid]["price"]) / 2
            return dict(k=mid + 1, product=prod, value=value, expected=expected,
                        quickselect_ms=ms, mom_ms=mom_ms, sort_ms=sort_price_ms, trace=trace)
        prod, ms = _timed(selection.kth_most_profitable, items, k_profit, trace)
        _, mom_ms = _timed(selection.median_of_medians, items, n - k_profit + 1, "profit")
        expected = by_profit[n - k_profit]["profit"]
        return dict(k=k_profit, product=prod, value=prod["profit"], expected=expected,
                    quickselect_ms=ms, mom_ms=mom_ms, sort_ms=sort_profit_ms, trace=trace)

    out = {kind: run(kind) for kind in ("cheap", "median", "profit")}
    for r in out.values():
        r["correct"] = r["value"] == r["expected"]
    return jsonify(n=n, **out)


# ---------------------------------------------------------------- task 4
MAX_COLS = 400


@app.post("/api/knapsack")
def solve_knapsack():
    body = request.get_json(silent=True) or {}
    n = clamp_int(body.get("n"), 12, 1, 300)
    W = clamp_int(body.get("capacity"), 60, 1, 5000)
    seed = opt_seed(body.get("seed"))
    source = body.get("source", "random")

    if source == "inventory" and STATE["products"]:
        items = STATE["products"][:n]
    else:
        items = data.generate_products(n, seed)

    res, ms = _timed(knapsack.knapsack, items, W)
    greedy = knapsack.greedy_by_ratio(items, W)

    # Send the full DP table when it is small; otherwise sample the columns.
    table = res.pop("table")
    if W + 1 <= MAX_COLS:
        cols = list(range(W + 1))
    else:
        step = W / (MAX_COLS - 1)
        cols = sorted({round(j * step) for j in range(MAX_COLS)})
    grid = [[row[c] for c in cols] for row in table]

    selected_ids = {p["id"] for p in res["selected"]}
    return jsonify(
        items=items, ms=ms, greedy=greedy, cells=(len(items) + 1) * (W + 1),
        grid=grid, cols=cols, sampled=len(cols) != W + 1,
        selected_ids=sorted(selected_ids), **res,
    )


if __name__ == "__main__":
    app.run(debug=False, port=5000)
