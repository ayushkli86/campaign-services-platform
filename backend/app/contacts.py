"""Parse recipient lists from CSV / Excel uploads.

The parser is deliberately conservative: it never guesses a phone column from
arbitrary text, and it returns rejected rows with their original value so a
human can fix the file. No external action is taken here — parsing only.
"""

from __future__ import annotations

import csv
import io
import re
from dataclasses import dataclass, field

from app.utils import normalize_nepali_phone

PHONE_HEADERS = {
    "phone", "mobile", "number", "phone_number", "phonenumber", "contact",
    "contact_number", "phone_no", "mobile_number", "cell", "tel", "telephone",
    "msisdn", "recipient", "recipients", "mobile_no", "contactno", "phone_1",
}
MAX_ROWS = 5000


@dataclass
class ParsedContacts:
    recipients: list[str] = field(default_factory=list)
    invalid: list[str] = field(default_factory=list)
    duplicates: list[str] = field(default_factory=list)
    headers: list[str] = field(default_factory=list)
    total_rows: int = 0
    error: str | None = None

    def as_dict(self) -> dict:
        return {
            "recipients": self.recipients,
            "accepted_count": len(self.recipients),
            "invalid": self.invalid,
            "invalid_count": len(self.invalid),
            "duplicates": self.duplicates,
            "duplicate_count": len(self.duplicates),
            "headers": self.headers,
            "total_rows": self.total_rows,
            "error": self.error,
        }


def _header_key(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", value.strip().lower()).strip("_")


def _pick_column(headers: list[str]) -> int | None:
    keys = [_header_key(h) for h in headers]
    for index, key in enumerate(keys):
        if key in PHONE_HEADERS:
            return index
    # Accept headers like "Phone Number (977)" or "Mobile No.".
    for index, key in enumerate(keys):
        if any(token in key.split("_") for token in PHONE_HEADERS):
            return index
    # If there is exactly one column, use it (simple one-column CSV).
    return 0 if len(headers) == 1 else None


def _cell_text(value) -> str:
    """Spreadsheets often store phone numbers as numbers; undo that coercion."""
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    text = str(value).strip()
    # Covers both "9841234567.0" and scientific notation from Excel.
    if re.fullmatch(r"\d+\.0+", text):
        return text.split(".", 1)[0]
    if re.fullmatch(r"\d+(?:\.\d+)?[eE]\+?\d+", text):
        try:
            return str(int(float(text)))
        except (ValueError, OverflowError):
            return text
    return text


def _consume(rows, first_row_number: int = 2) -> ParsedContacts:
    """Consume data rows; numbering includes the header as row 1."""
    result = ParsedContacts()
    seen: set[str] = set()
    for row_number, row in enumerate(rows, start=first_row_number):
        if row is None:
            continue
        cells = [_cell_text(cell) for cell in row]
        if not any(cells):
            continue
        result.total_rows += 1
        if result.total_rows > MAX_ROWS:
            result.error = f"Only the first {MAX_ROWS} rows are processed."
            break
        value = cells[0]
        number = normalize_nepali_phone(value)
        if not number:
            if value:
                result.invalid.append(f"row {row_number}: {value[:80]}")
            continue
        if number in seen:
            result.duplicates.append(f"row {row_number}: {number}")
            continue
        seen.add(number)
        result.recipients.append(number)
    return result


def parse_csv(data: bytes) -> ParsedContacts:
    text = None
    for encoding in ("utf-8-sig", "utf-8", "cp1252"):
        try:
            text = data.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        result = ParsedContacts()
        result.error = "Could not decode the CSV file. Save it as UTF-8."
        return result

    sample = text[:8192]
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel
    reader = csv.reader(io.StringIO(text), dialect)
    try:
        headers = next(reader)
    except StopIteration:
        result = ParsedContacts()
        result.error = "The CSV file is empty."
        return result

    column = _pick_column(headers)
    if column is None:
        result = ParsedContacts(headers=headers)
        result.error = (
            "No phone column found. Use a header such as 'phone', 'mobile' "
            "or 'contact_number'."
        )
        return result

    # Skip the header row and feed only the selected column to the consumer.
    result = _consume(
        [[row[column] if column < len(row) else ""] for row in reader]
    )
    result.headers = headers
    return result


def parse_excel(data: bytes) -> ParsedContacts:
    try:
        from openpyxl import load_workbook
    except ImportError:
        result = ParsedContacts()
        result.error = "Excel support is not installed on the server."
        return result
    try:
        workbook = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    except Exception:
        result = ParsedContacts()
        result.error = "Could not read the Excel file. Use .xlsx or .csv."
        return result

    sheet = workbook.active
    rows = sheet.iter_rows(values_only=True)
    try:
        headers = ["" if h is None else str(h).strip() for h in next(rows)]
    except StopIteration:
        result = ParsedContacts()
        result.error = "The spreadsheet is empty."
        return result

    column = _pick_column(headers)
    if column is None:
        result = ParsedContacts(headers=headers)
        result.error = (
            "No phone column found. Use a header such as 'phone', 'mobile' "
            "or 'contact_number'."
        )
        return result

    result = _consume(
        [[row[column] if column < len(row) else ""] for row in rows]
    )
    result.headers = headers
    workbook.close()
    return result


def parse_contacts(filename: str, data: bytes) -> ParsedContacts:
    lowered = filename.lower()
    if lowered.endswith(".csv") or lowered.endswith(".txt"):
        return parse_csv(data)
    if lowered.endswith(".xlsx") or lowered.endswith(".xlsm"):
        return parse_excel(data)
    result = ParsedContacts()
    result.error = "Unsupported file type. Upload a .csv or .xlsx file."
    return result
