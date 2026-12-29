"""Dump non-empty table cells with column indexes for chosen PDF pages."""
import sys
import pdfplumber

pdf_path = sys.argv[1]
pages = [int(x) for x in sys.argv[2:]] if len(sys.argv) > 2 else None

with pdfplumber.open(pdf_path) as pdf:
    for i, page in enumerate(pdf.pages, start=1):
        if pages and i not in pages:
            continue
        print(f"\n===== PAGE {i} =====")
        for table in page.extract_tables():
            for ri, row in enumerate(table):
                cells = [(ci, (c or "").strip().replace("\n", " ")) for ci, c in enumerate(row) if c and c.strip()]
                print(f"r{ri:02d}: {cells}")
