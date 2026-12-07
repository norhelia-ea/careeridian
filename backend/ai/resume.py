"""Conventional (non-AI) resume handling: validate the real file type and size, extract text, redact contact data, hold it briefly in memory.
No OCR. Nothing is written to disk or to the database: the redacted text lives in a process-local store that expires."""
from __future__ import annotations

import io
import re
import secrets
import threading
import time
import zipfile
from dataclasses import dataclass

MAX_BYTES = 5 * 1024 * 1024
MAX_PAGES = 8
MAX_CHARS = 16_000          # what may ever reach the AI provider
MIN_TEXT_CHARS = 200        # below this a PDF is treated as scanned / image-only
TTL_S = 15 * 60


class ResumeError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


RESUME_ERRORS = {
    "too_large": "That file is larger than 5 MB.",
    "unsupported_type": "Only PDF and DOCX files are supported.",
    "empty": "The file is empty.",
    "corrupt": "We could not read that file. It may be damaged.",
    "encrypted": "That PDF is password-protected.",
    "no_text": "No selectable text was found (it may be a scanned image). OCR is not available in this version.",
    "consent_required": "Please agree to the AI processing notice first.",
    "expired": "That upload expired. Please upload the file again or continue manually.",
}


def sniff(data: bytes) -> str:
    if data[:5] == b"%PDF-":
        return "pdf"
    if data[:2] == b"PK":
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                if "word/document.xml" in z.namelist():
                    return "docx"
        except zipfile.BadZipFile:
            return "unknown"
    return "unknown"


def _pdf_text(data: bytes) -> str:
    from pypdf import PdfReader
    from pypdf.errors import PdfReadError
    try:
        r = PdfReader(io.BytesIO(data))
        if r.is_encrypted:
            raise ResumeError("encrypted")
        return "\n".join((p.extract_text() or "") for p in r.pages[:MAX_PAGES])
    except ResumeError:
        raise
    except (PdfReadError, Exception) as e:  # noqa: BLE001 - any parser failure means "cannot read"
        raise ResumeError("corrupt") from e


def _docx_text(data: bytes) -> str:
    import docx
    try:
        d = docx.Document(io.BytesIO(data))
    except Exception as e:  # noqa: BLE001
        raise ResumeError("corrupt") from e
    parts = [p.text for p in d.paragraphs]
    for t in d.tables:
        for row in t.rows:
            parts.append(" | ".join(c.text for c in row.cells))
    return "\n".join(parts)


# ---- redaction: remove contact data the provider does not need. Employment/education dates are deliberately kept.
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
_URL = re.compile(r"(?:https?://|www\.)\S+|(?:linkedin|github|twitter|facebook|instagram)\.com/\S*", re.I)
_PHONE = re.compile(r"(?<!\w)(?:\+?\d[\d\s().-]{7,}\d)(?!\w)")
_SSN = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
_LONGID = re.compile(r"\b(?:passport|ssn|dni|id|visa|a-number|ein)\s*(?:no\.?|number|#|:)?\s*(?=[A-Z0-9-]*\d)[A-Z0-9-]{6,}\b", re.I)  # must contain a digit: plain words after "visa"/"id" are not identifiers
_STREET = re.compile(r"\b\d{1,6}[ \t]+(?:[A-Z][\w.]*[ \t]+){1,4}(?i:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Place|Pl|Calle|Av|Avenida|Jr|Jirón)\b\.?(?:,?[ \t]*(?i:Apt|Unit|Suite|#)[ \t]*\w+)?")
# Same line only and capitalised words only: a year at the end of a line ("December 2017") followed by a heading such as "Skills PL/SQL" was being erased as an address.
_DATERANGE = re.compile(r"\b(?:19|20)\d{2}\s*[-–—]\s*(?:(?:19|20)\d{2}|present|current|now)\b", re.I)


def redact(text: str) -> tuple[str, dict]:
    counts = {"email": 0, "url": 0, "phone": 0, "address": 0, "id": 0}

    def sub(rx, token, key, s):
        s, n = rx.subn(token, s)
        counts[key] += n
        return s

    text = sub(_EMAIL, "[email removed]", "email", text)
    text = sub(_URL, "[link removed]", "url", text)
    text = sub(_SSN, "[id removed]", "id", text)
    text = sub(_LONGID, "[id removed]", "id", text)
    text = sub(_STREET, "[address removed]", "address", text)

    def phone(m):
        digits = re.sub(r"\D", "", m.group(0))
        groups = re.findall(r"\d+", m.group(0))
        if len(digits) < 9 or _DATERANGE.fullmatch(m.group(0).strip()) or all(re.fullmatch(r"(?:19|20)\d{2}", g) for g in groups):  # years / date ranges are not phone numbers
            return m.group(0)
        counts["phone"] += 1
        return "[phone removed]"
    text = _PHONE.sub(phone, text)
    return text, counts


def normalize(text: str) -> str:
    text = text.replace("\x00", " ")
    text = re.sub(r"[ \t\r\f\v]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


@dataclass
class ParsedResume:
    text: str            # redacted, truncated
    chars: int
    truncated: bool
    redactions: dict
    kind: str


def parse(data: bytes) -> ParsedResume:
    if not data:
        raise ResumeError("empty")
    if len(data) > MAX_BYTES:
        raise ResumeError("too_large")
    kind = sniff(data)
    if kind == "unknown":
        raise ResumeError("unsupported_type")
    raw = _pdf_text(data) if kind == "pdf" else _docx_text(data)
    raw = normalize(raw)
    if len(raw) < (MIN_TEXT_CHARS if kind == "pdf" else 20):
        raise ResumeError("no_text" if kind == "pdf" else "empty")
    red, counts = redact(raw)
    truncated = len(red) > MAX_CHARS
    return ParsedResume(red[:MAX_CHARS], len(red), truncated, counts, kind)


# ---- short-lived in-memory store (never disk, never DB)
_lock = threading.Lock()
_store: dict[str, tuple[float, ParsedResume]] = {}


def put(p: ParsedResume) -> str:
    rid = "rs_" + secrets.token_urlsafe(12)
    with _lock:
        _gc()
        _store[rid] = (time.time() + TTL_S, p)
    return rid


def get(rid: str) -> ParsedResume:
    with _lock:
        _gc()
        e = _store.get(rid)
    if not e:
        raise ResumeError("expired")
    return e[1]


def discard(rid: str) -> None:
    with _lock:
        _store.pop(rid, None)


def _gc() -> None:
    now = time.time()
    for k in [k for k, (t, _) in _store.items() if t < now]:
        _store.pop(k, None)
