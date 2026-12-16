def knapsack(products, capacity):
    n = len(products)
    W = int(capacity)
    dp = [[0] * (W + 1) for _ in range(n + 1)]

    for i in range(1, n + 1):
        wi = products[i - 1]["weight"]
        pi = products[i - 1]["profit"]
        prev, cur = dp[i - 1], dp[i]
        for w in range(W + 1):
            if wi > w:
                cur[w] = prev[w]
            else:
                skip, take = prev[w], pi + prev[w - wi]
                cur[w] = take if take > skip else skip


    chosen, path = [], []
    w = W
    for i in range(n, 0, -1):
        path.append((i, w))
        if dp[i][w] != dp[i - 1][w]:
            chosen.append(products[i - 1])
            w -= products[i - 1]["weight"]
    path.append((0, w))
    chosen.reverse()

    total_weight = sum(p["weight"] for p in chosen)
    assert total_weight <= W, "capacity violated"
    assert sum(p["profit"] for p in chosen) == dp[n][W]

    return {
        "max_profit": dp[n][W],
        "selected": chosen,
        "total_weight": total_weight,
        "capacity": W,
        "table": dp,
        "path": path,
    }


def greedy_by_ratio(products, capacity):

    order = sorted(products, key=lambda p: p["profit"] / p["weight"], reverse=True)
    left, chosen = capacity, []
    for p in order:
        if p["weight"] <= left:
            chosen.append(p)
            left -= p["weight"]
    return {
        "profit": sum(p["profit"] for p in chosen),
        "weight": sum(p["weight"] for p in chosen),
        "count": len(chosen),
    }
