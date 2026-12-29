"""Parse the bus service list (data.txt, tab separated) into JSON.

Usage:
  python scripts/parse_services.py ../data/data.txt backend/data/services.json frontend/src/data/services.json
"""
import json
import re
import sys
from pathlib import Path


def format_clock(time24):
    hour_text, minute = time24.split(":")[:2]
    hour = int(hour_text)
    suffix = "PM" if hour >= 12 else "AM"
    hour12 = hour % 12 or 12
    return f"{hour12}:{minute} {suffix}"


def parse(path):
    services = []
    issues = []
    lines = path.read_text(encoding="utf-8-sig").splitlines()
    for line_no, raw in enumerate(lines, start=1):
        line = raw.strip()
        if not line:
            continue
        parts = [p.strip() for p in raw.split("\t")]
        if line_no == 1 and parts[:3] == ["Service NO", "To Station", "Leaves at"]:
            continue
        if len(parts) != 3:
            parts = [p.strip() for p in re.split(r"\s{2,}", line)]
        if len(parts) != 3:
            issues.append(f"line {line_no}: expected 3 columns, got {parts}")
            continue
        service_field, destination, leaves_at = parts
        m = re.match(r"^(\d+)\s*-\s*(.+)$", service_field)
        t = re.match(r"^(\d{1,2}):(\d{2})(?::(\d{2}))?$", leaves_at)
        if not m or not t:
            issues.append(f"line {line_no}: bad row {parts}")
            continue
        hour, minute = int(t.group(1)), int(t.group(2))
        if hour > 23 or minute > 59:
            issues.append(f"line {line_no}: bad time {leaves_at}")
            continue
        time24 = f"{hour:02d}:{minute:02d}"
        services.append({
            "serviceNo": m.group(1),
            "serviceType": m.group(2).strip(),
            "destination": destination,
            "leavesAt": leaves_at,
            "leavesAt24": time24,
            "leavesAtLabel": format_clock(time24),
        })
    return services, issues


def main():
    src = Path(sys.argv[1])
    out_paths = [Path(p) for p in sys.argv[2:]] or [Path("backend/data/services.json")]
    services, issues = parse(src)
    payload = {
        "source": src.name,
        "title": "Bus Services and Departure Times",
        "services": services,
    }
    for out in out_paths:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    destinations = sorted({s["destination"] for s in services})
    types = sorted({s["serviceType"] for s in services})
    print(f"services: {len(services)}, destinations: {len(destinations)}, types: {types}, issues: {len(issues)}")
    print("destinations:", ", ".join(destinations))
    for issue in issues:
        print("ISSUE:", issue)


if __name__ == "__main__":
    main()
