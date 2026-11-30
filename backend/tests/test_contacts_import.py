"""Contact-list import parser tests. These are pure functions: no DB, no network."""

import io

from openpyxl import Workbook

from app.contacts import parse_contacts


def test_csv_import_normalizes_and_deduplicates():
    data = (
        b"name,phone\n"
        b"Ram,9841234567\n"
        b"Sita,+977 981-234-5678\n"
        b"Duplicate,9841234567\n"
        b"Bad,12345\n"
    )
    parsed = parse_contacts("people.csv", data)
    assert parsed.recipients == ["9779841234567", "9779812345678"]
    assert parsed.invalid and "row 5" in parsed.invalid[0]
    assert parsed.duplicates and "row 4" in parsed.duplicates[0]
    assert parsed.total_rows == 4


def test_single_column_csv_is_supported():
    parsed = parse_contacts("phones.csv", b"phone\n9841234567\n9812345678\n")
    assert parsed.recipients == ["9779841234567", "9779812345678"]


def test_csv_without_phone_column_is_rejected():
    parsed = parse_contacts("people.csv", b"name,email\nRam,r@example.com\n")
    assert parsed.recipients == []
    assert "phone column" in parsed.error.lower()


def test_unsupported_extension_is_rejected():
    parsed = parse_contacts("people.pdf", b"irrelevant")
    assert parsed.error and "unsupported" in parsed.error.lower()


def test_excel_import_reads_named_phone_column():
    workbook = Workbook()
    sheet = workbook.active
    sheet.append(["Full Name", "Contact Number"])
    sheet.append(["Ram", "9841234567"])
    sheet.append(["Sita", "+977 9812345678"])
    buffer = io.BytesIO()
    workbook.save(buffer)

    parsed = parse_contacts("people.xlsx", buffer.getvalue())
    assert parsed.recipients == ["9779841234567", "9779812345678"]
    assert parsed.headers == ["Full Name", "Contact Number"]


def test_excel_import_rejects_missing_column():
    workbook = Workbook()
    workbook.active.append(["Name", "Address"])
    workbook.active.append(["Ram", "Kathmandu"])
    buffer = io.BytesIO()
    workbook.save(buffer)

    parsed = parse_contacts("people.xlsx", buffer.getvalue())
    assert parsed.recipients == []
    assert "phone column" in parsed.error.lower()
