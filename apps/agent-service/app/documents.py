import io
import os
import re
import zipfile
from functools import lru_cache
from pathlib import Path
from urllib.parse import urljoin, urlparse

import httpx

LIMIT = 10 * 1024 * 1024
HOSTS = {"drive.google.com", "docs.google.com", "drive.usercontent.google.com"}
PATTERN = re.compile(
    r"ignore (?:all |any )?(?:previous|prior)|system prompt"
    r"|rank (?:me|this candidate)|you are now|<\/?resume_data>|^system\s*:",
    re.I | re.M,
)


def drive_file(file_id: str) -> bytes:
    if not re.fullmatch(r"[\w-]{10,160}", file_id, re.ASCII):
        raise ValueError("Invalid Drive file ID")
    url = f"https://drive.usercontent.google.com/download?id={file_id}&export=download&confirm=t"
    with httpx.Client(timeout=30, trust_env=False) as client:
        for _ in range(4):
            parsed = urlparse(url)
            if (
                parsed.scheme != "https"
                or parsed.hostname not in HOSTS
                or parsed.username
                or parsed.port not in (None, 443)
            ):
                raise ValueError("Unsupported Drive redirect")
            with client.stream("GET", url) as response:
                if response.is_redirect:
                    url = urljoin(url, response.headers["location"])
                    continue
                if response.status_code in (401, 403, 404):
                    raise ValueError(
                        "Drive file is unavailable. Check the link and enable link sharing."
                    )
                response.raise_for_status()
                if "text/html" in response.headers.get("content-type", ""):
                    raise ValueError("Enable link sharing on this Drive file")
                data = bytearray()
                for block in response.iter_bytes(65536):
                    data.extend(block)
                    if len(data) > LIMIT:
                        raise ValueError("Drive file exceeds 10 MB")
                return bytes(data)
    raise ValueError("Drive link has too many redirects")


def extract(data: bytes, links: list[dict[str, str]] | None = None) -> tuple[str, list[str]]:
    import pymupdf
    from docx import Document

    if len(data) > LIMIT:
        raise ValueError("File exceeds 10 MB")
    hidden = []

    def add_link(target: str, label: str = "") -> None:
        if links is None or len(links) >= 100 or len(target) > 2048:
            return
        if not target or any(ord(char) <= 32 or char == "\\" for char in target):
            return
        try:
            url = urlparse(target)
            if (
                url.scheme not in ("https", "http")
                or not url.hostname
                or url.username
                or url.password
            ):
                return
        except ValueError:
            return
        if any(link["url"] == target for link in links):
            return
        links.append({"url": target, "label": " ".join(label.split())[:120] or url.hostname})

    if data.startswith(b"%PDF-"):
        with pymupdf.open(stream=data, filetype="pdf") as pdf:
            if pdf.needs_pass or len(pdf) > 15:
                raise ValueError("PDF must be unlocked and at most 15 pages")
            lines = []
            for page in pdf:
                if links is not None:
                    for link in page.get_links():
                        if link.get("kind") == pymupdf.LINK_URI and link.get("uri"):
                            add_link(link["uri"], page.get_textbox(link["from"]))
                backgrounds = [
                    (drawing["rect"], tuple(round(channel * 255) for channel in drawing["fill"]))
                    for drawing in page.get_drawings()
                    if drawing.get("fill") and drawing.get("fill_opacity", 1) > 0.95
                ]
                page_lines = []
                for block in page.get_text(
                    "dict",
                    clip=pymupdf.INFINITE_RECT(),
                    flags=pymupdf.TEXTFLAGS_DICT & ~pymupdf.TEXT_PRESERVE_IMAGES,
                )["blocks"]:
                    for line in block.get("lines", []):
                        visible = []
                        for s in line["spans"]:
                            box = pymupdf.Rect(s["bbox"])
                            backdrop = next(
                                (
                                    color
                                    for rect, color in reversed(backgrounds)
                                    if rect.contains(box)
                                ),
                                (255, 255, 255),
                            )
                            ink = pymupdf.sRGB_to_rgb(s["color"])
                            if (
                                s["size"] < 2
                                or tuple(ink) == backdrop
                                or s.get("alpha", 255) == 0
                                or not page.rect.intersects(pymupdf.Rect(s["bbox"]))
                            ):
                                hidden.append(s["text"])
                            else:
                                visible.append(s["text"])
                        page_lines.append(" ".join(visible))
                page_text = "\n".join(page_lines)
                if len(page_text.strip()) < 200 and (page.get_images() or not page_text.strip()):
                    import pytesseract
                    from PIL import Image

                    zoom = min(1.5, 2600 / max(1, page.rect.width, page.rect.height))
                    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom))
                    ocr = pytesseract.image_to_string(
                        Image.open(io.BytesIO(pix.tobytes("png"))), timeout=30
                    )
                    if len(ocr.strip()) > len(page_text.strip()):
                        page_text = ocr
                lines.append(page_text)
            text = "\n".join(lines)
    elif zipfile.is_zipfile(io.BytesIO(data)):
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if (
                sum(f.file_size for f in archive.infolist()) > 32 * LIMIT
                or len(archive.infolist()) > 1000
            ):
                raise ValueError("Document exceeds expansion limit")
            if any("vbaproject" in n.lower() for n in archive.namelist()):
                raise ValueError("Macro-enabled documents are unsupported")
            from defusedxml import ElementTree

            if "docProps/app.xml" in archive.namelist():
                props = ElementTree.fromstring(archive.read("docProps/app.xml"))
                pages = props.findtext("{*}Pages", default="0")
                if pages.isdigit() and int(pages) > 15:
                    raise ValueError("DOCX must be at most 15 pages")
        document = Document(io.BytesIO(data))
        if links is not None:
            for part in document.part.package.parts:
                element = getattr(part, "element", None)
                if element is None:
                    continue
                for node in element.xpath(
                    ".//*[local-name()='hyperlink' or local-name()='hlinkClick']"
                ):
                    rel = part.rels.get(
                        node.get(
                            "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
                        )
                    )
                    if rel is not None and rel.is_external and rel.reltype.endswith("/hyperlink"):
                        label = " ".join(node.xpath(".//*[local-name()='t']/text()"))
                        add_link(rel.target_ref, label)
                for field in element.xpath(
                    ".//*[local-name()='instrText' or local-name()='fldSimple']"
                ):
                    instruction = field.text or field.get(
                        "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}instr", ""
                    )
                    match = re.search(r'\bHYPERLINK\s+"([^"]+)"', instruction, re.I)
                    if match:
                        add_link(match.group(1))
        if len(document.element.xpath(".//w:br[@w:type='page']")) >= 15:
            raise ValueError("DOCX must be at most 15 pages")
        text = "\n".join(
            [p.text for p in document.paragraphs]
            + [cell.text for table in document.tables for row in table.rows for cell in row.cells]
        )
    else:
        raise ValueError("Expected PDF or DOCX")
    if not text.strip() or len(text) > 160000:
        raise ValueError("Document text is empty or exceeds processing limit")
    if links is not None:
        for target in re.findall(r'https?://[^\s<>"\]]+', text, re.I):
            add_link(target.rstrip(".,;:)"))
    return text, hidden


@lru_cache(maxsize=1)
def privacy_engines():
    from presidio_analyzer import AnalyzerEngine
    from presidio_analyzer.nlp_engine import NlpEngineProvider
    from presidio_anonymizer import AnonymizerEngine

    provider = NlpEngineProvider(
        nlp_configuration={
            "nlp_engine_name": "spacy",
            "models": [{"lang_code": "en", "model_name": "en_core_web_sm"}],
        }
    )
    return AnalyzerEngine(nlp_engine=provider.create_engine()), AnonymizerEngine()


def redact(text: str) -> str:
    analyzer, anonymizer = privacy_engines()
    text = re.sub(
        r"(?im)^\s*(?:name|address|date of birth|dob|nationality|gender|photo)"
        r"\s*[:=][^\n]*",
        "[redacted]",
        text,
    )
    text = re.sub(r"[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}", "[email]", text)
    text = re.sub(r"(?<!\d)(?:\+?\d[ ().-]*){10,15}(?!\d)", "[phone]", text)
    hits = analyzer.analyze(
        text=text,
        language="en",
        entities=["PERSON", "EMAIL_ADDRESS", "PHONE_NUMBER", "LOCATION", "URL", "NRP"],
    )
    clean = anonymizer.anonymize(text=text, analyzer_results=hits).text
    clean = re.sub(
        r"\b(?:he|she|his|her|male|female)\b|\b\d{1,2}\s*years? old\b",
        "[redacted]",
        clean,
        flags=re.I,
    )
    return re.sub(r"(?i)(graduat\w*[^\n]{0,20})\b(?:19|20)\d{2}\b", r"\1[year]", clean)


def local_file(name: str) -> Path:
    root = Path(os.environ["UPLOAD_DIR"]).resolve()
    path = (root / name).resolve()
    if path.parent != root or path.stat().st_size > LIMIT:
        raise ValueError("Invalid stored file")
    return path
