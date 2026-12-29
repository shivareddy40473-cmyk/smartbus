"""Basic sanity checks for the parsed timetable JSON."""
import json
import sys
from pathlib import Path

data = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
for r in data["routes"]:
    stops = r["stops"]
    problems = []
    if not stops:
        problems.append("no stops")
    prev = None
    for s in stops:
        if not s["stopName"]:
            problems.append(f"empty stop name at {s['seq']}")
        if not s["time24"]:
            problems.append(f"no time at {s['seq']} {s['stopName']}")
        if prev and s["time24"] and s["time24"] < prev:
            problems.append(f"time goes back at {s['seq']} {s['stopName']} ({s['time24']} < {prev})")
        if s["time24"]:
            prev = s["time24"]
        if len(s["stopName"]) > 45 or len(s["landmark"]) > 55:
            problems.append(f"long text at {s['seq']}: {s['stopName']} | {s['landmark']}")
        if s["stopName"].lower().endswith("cbit") is False and s["seq"] == len(stops):
            problems.append(f"last stop is not CBIT: {s['stopName']}")
    print(f"{r['routeId']:8} stops={len(stops):2} {stops[0]['timeLabel'] if stops else '-'} -> {stops[-1]['timeLabel'] if stops else '-'}")
    for p in problems:
        print("   !", p)

ids = [r["routeId"] for r in data["routes"]]
assert len(ids) == len(set(ids)), "duplicate route ids"
print("total routes:", len(ids), "total stops:", sum(len(r["stops"]) for r in data["routes"]))
