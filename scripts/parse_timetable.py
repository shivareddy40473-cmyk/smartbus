"""Parse the CBIT student transport timetable PDF into JSON.

Usage:
  python scripts/parse_timetable.py ../STUDENTS-TRANSPORT-TIME-TABLE-2019-20.pdf backend/data/timetable.json frontend/src/data/timetable.json
"""
import json
import re
import sys
from pathlib import Path

import pdfplumber

TIME_TOKEN_RE = re.compile(r"\b(\d{1,2})[.,:](\d{2})\s*(AM|PM)?\b", re.I)
SNO_RE = re.compile(r"^\d+\s*\.?$")


def clean(value):
    if value is None:
        return ""
    return re.sub(r"\s+", " ", str(value).replace("\n", " ")).strip()


def parse_times(text):
    """Return a list of {'label': '7.40 AM', 'time24': '07:40'} for each time token in the text."""
    results = []
    for m in TIME_TOKEN_RE.finditer(clean(text)):
        hour, minute, meridiem = int(m.group(1)), int(m.group(2)), (m.group(3) or "").upper()
        if hour > 23 or minute > 59:
            continue
        # The timetable is a morning pickup schedule. One source cell says "7.40 PM";
        # treat PM entries as AM so the 24h value matches the printed clock time.
        label_bits = f"{hour}.{minute:02d}"
        label = f"{label_bits} {meridiem}" if meridiem else label_bits
        results.append({"label": label, "time24": f"{hour:02d}:{minute:02d}"})
    return results


def parse_time(text):
    results = parse_times(text)
    return results[0] if len(results) == 1 else None


def parse_title(text):
    m = re.match(r"^Route\s*[–\-—]\s*(.+?)\s*\((.+)\)\s*$", clean(text), re.I)
    if not m:
        return None
    raw_numbers, area = m.group(1), m.group(2).strip()
    nums = re.findall(r"\d+", raw_numbers)
    if not nums:
        return None
    route_id = "R" + "-".join(nums)
    return {
        "routeId": route_id,
        "routeNumber": " & ".join(nums) if "&" in raw_numbers else ", ".join(nums),
        "area": area.rstrip("/").strip(),
        "rawTitle": clean(text),
    }


def parse_pdf(pdf_path):
    routes = []
    issues = []
    with pdfplumber.open(pdf_path) as pdf:
        for page_no, page in enumerate(pdf.pages, start=1):
            for table in page.extract_tables():
                # Find the title row and every route title cell in it (two routes per row on most pages).
                title_cells = []
                for row in table:
                    found = []
                    for ci, cell in enumerate(row):
                        title = parse_title(cell)
                        if title:
                            found.append((ci, title))
                    if found:
                        title_cells = found
                        break
                if not title_cells:
                    if any(clean(c) for row in table for c in row):
                        issues.append(f"page {page_no}: table without route title")
                    continue

                starts = title_cells
                for bi, (start_col, meta) in enumerate(starts):
                    end_col = starts[bi + 1][0] if bi + 1 < len(starts) else len(table[0])

                    # Locate header row and columns.
                    header_ri = None
                    stop_col = land_col = time_col = None
                    for ri, row in enumerate(table):
                        cells = {ci: clean(c) for ci, c in enumerate(row) if ci >= start_col and ci < end_col and clean(c)}
                        texts = list(cells.values())
                        if "Stop" in texts and "Time" in texts:
                            header_ri = ri
                            for ci, text in cells.items():
                                low = text.lower()
                                if low == "stop":
                                    stop_col = ci
                                elif low.startswith("land"):
                                    land_col = ci
                                elif low == "time":
                                    time_col = ci
                            break
                    if header_ri is None:
                        issues.append(f"page {page_no}: no header for {meta['rawTitle']}")
                        continue

                    route = {
                        **meta,
                        "routeName": f"Route {meta['routeNumber']} - {meta['area']}",
                        "note": "",
                        "timetablePage": page_no,
                        "stops": [],
                    }

                    def current_stop():
                        return route["stops"][-1] if route["stops"] else None

                    for row in table[header_ri + 1:]:
                        cells = [(ci, clean(c)) for ci, c in enumerate(row) if ci >= start_col and ci < end_col and clean(c)]
                        if not cells:
                            continue

                        first_col, first_text = cells[0]
                        is_new = SNO_RE.match(first_text) is not None and (first_col < stop_col if stop_col is not None else True)
                        if not is_new:
                            # Notes such as "*Bus 12 starts from Uppal Depot at 7.10 AM"
                            if first_text.startswith("*"):
                                route["note"] = (route["note"] + " " + first_text).strip()
                                continue
                            # Continuation row: either wrapped text for the previous stop,
                            # or a merged row that holds the next stop without its S.No.
                            st = current_stop()
                            if st is None:
                                issues.append(f"page {page_no} {meta['rawTitle']}: row without stop: {cells}")
                                continue
                            cand_times = []
                            cand_texts = []
                            for _ci, text in cells:
                                found_times = parse_times(text)
                                if found_times:
                                    cand_times.extend(found_times)
                                else:
                                    cand_texts.append(text)
                            if cand_times and cand_texts and st["timeLabel"]:
                                route["stops"].append({
                                    "seq": len(route["stops"]) + 1,
                                    "stopName": cand_texts[0],
                                    "landmark": " ".join(cand_texts[1:]),
                                    "timeLabel": cand_times[0]["label"],
                                    "time24": cand_times[0]["time24"],
                                })
                                continue
                            for text in cand_texts:
                                if not st["landmark"] and st["stopName"]:
                                    st["landmark"] = (st["landmark"] + " " + text).strip()
                                else:
                                    st["stopName"] = (st["stopName"] + " " + text).strip()
                            for tim in cand_times:
                                if not st["timeLabel"]:
                                    st["timeLabel"] = tim["label"]
                                    st["time24"] = tim["time24"]
                            continue

                        values = cells[1:]
                        stop_name = ""
                        landmark = ""
                        times = []
                        for _ci, text in values:
                            found_times = parse_times(text)
                            if found_times:
                                times.extend(found_times)
                            elif not stop_name:
                                stop_name = text
                            elif len(times) >= 1 and _ci >= time_col:
                                # Stray text in the time column is not part of the landmark.
                                issues.append(f"page {page_no} {meta['rawTitle']}: extra time-column text {text!r}")
                            else:
                                landmark = (landmark + " " + text).strip()

                        def push(name, land, tim):
                            route["stops"].append({
                                "seq": len(route["stops"]) + 1,
                                "stopName": name,
                                "landmark": land,
                                "timeLabel": tim["label"] if tim else "",
                                "time24": tim["time24"] if tim else "",
                            })

                        if len(times) > 1:
                            # A few source rows merge two stops (e.g. "Mehidipatnam CBIT" with times 8.20 and 8.50).
                            m = re.match(r"^(.*\S)\s+CBIT$", stop_name)
                            if m and len(times) == 2:
                                push(m.group(1), landmark, times[0])
                                push("CBIT", "", times[1])
                            else:
                                issues.append(f"page {page_no} {meta['rawTitle']}: multiple times {times} for stop {stop_name!r}")
                                push(stop_name, landmark, times[0])
                        else:
                            push(stop_name, landmark, times[0] if times else None)

                    # Drop empty placeholder rows some routes have (e.g. rows 16-21 in Route 28).
                    route["stops"] = [s for s in route["stops"] if s["stopName"] or s["time24"]]
                    for idx, s in enumerate(route["stops"], start=1):
                        s["seq"] = idx
                    routes.append(route)

    return routes, issues


def main():
    pdf_path = Path(sys.argv[1])
    out_paths = [Path(p) for p in sys.argv[2:]] or [Path("backend/data/timetable.json")]
    routes, issues = parse_pdf(pdf_path)
    payload = {
        "source": pdf_path.name,
        "title": "Student Transport Time Table 2019-20",
        "institution": "CBIT",
        "routes": routes,
    }
    for out in out_paths:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"routes: {len(routes)}, stops: {sum(len(r['stops']) for r in routes)}, issues: {len(issues)}")
    for r in routes:
        missing_time = sum(1 for s in r["stops"] if not s["time24"])
        missing_land = sum(1 for s in r["stops"] if not s["landmark"])
        print(f"{r['routeId']:8} {r['area'][:32]:32} stops={len(r['stops']):2} noTime={missing_time} noLandmark={missing_land} note={r['note'][:40]}")
    for issue in issues:
        print("ISSUE:", issue)


if __name__ == "__main__":
    main()
