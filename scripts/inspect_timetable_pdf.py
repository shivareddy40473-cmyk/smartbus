"""Print the structure of the student transport timetable PDF for inspection."""
import sys
import pdfplumber

pdf_path = sys.argv[1]
pages = [int(x) for x in sys.argv[2:]] if len(sys.argv) > 2 else None

with pdfplumber.open(pdf_path) as pdf:
    print("pages:", len(pdf.pages))
    for i, page in enumerate(pdf.pages, start=1):
        if pages and i not in pages:
            continue
        print(f"\n===== PAGE {i} size={page.width:.0f}x{page.height:.0f} =====")
        tables = page.extract_tables()
        print("tables:", len(tables))
        for ti, table in enumerate(tables):
            print(f"--- table {ti}: {len(table)} rows x {max(len(r) for r in table)} cols ---")
            for row in table[:6]:
                print(row)
        if not tables:
            print(page.extract_text())
