import io
import os
from pypdf import PdfReader
from PIL import Image
import logging
import tempfile

logger = logging.getLogger(__name__)

# ── Tesseract path (Windows default install location) ─────────────────────────
_TESSERACT_PATHS = [
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
]

def _configure_tesseract():
    """Set pytesseract.tesseract_cmd if Tesseract is found at a known path."""
    try:
        import pytesseract
        for path in _TESSERACT_PATHS:
            if os.path.isfile(path):
                pytesseract.pytesseract.tesseract_cmd = path
                logger.info(f"Tesseract found at: {path}")
                return
    except ImportError:
        pass

_configure_tesseract()

TESSERACT_INSTALL_HINT = (
    "Tesseract OCR is not installed on this server. "
    "To enable image text extraction, install Tesseract: "
    "https://github.com/UB-Mannheim/tesseract/wiki  "
    "PDF files with selectable text do not require Tesseract."
)

def extract_text_from_pdf(file_bytes: bytes) -> str:
    """Extract all text from a PDF file given its raw bytes."""
    try:
        try:
            import fitz  # PyMuPDF
            doc = fitz.open(stream=file_bytes, filetype="pdf")
            texts = []
            for page in doc:
                t = page.get_text("text")
                if t:
                    texts.append(t)
            text = " ".join(texts).strip()
            if text:
                return text
        except Exception:
            # Fallback to pypdf if PyMuPDF is unavailable or fails.
            pass

        reader = PdfReader(io.BytesIO(file_bytes))
        texts = []
        for page in reader.pages:
            t = page.extract_text()
            if t:
                texts.append(t)
        return " ".join(texts).strip()
    except Exception as e:
        logger.error(f"PDF extraction failed: {e}")
        return ""

class TesseractNotAvailable(Exception):
    """Raised when Tesseract OCR binary is not installed."""
    pass

def extract_text_from_image(file_bytes: bytes) -> str:
    """Extract text from an image using pytesseract, fallback PaddleOCR."""
    try:
        import pytesseract
        from pytesseract import TesseractNotFoundError
        image = Image.open(io.BytesIO(file_bytes)).convert("RGB")
        try:
            text = pytesseract.image_to_string(image)
            if text and text.strip():
                return text.strip()
        except TesseractNotFoundError:
            pass
    except TesseractNotAvailable:
        raise
    except ImportError:
        pass
    except Exception as e:
        logger.error(f"Image OCR failed: {e}")
    try:
        from paddleocr import PaddleOCR
        with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as tmp:
            tmp.write(file_bytes)
            tmp_path = tmp.name
        ocr = PaddleOCR(use_angle_cls=True, lang="en", show_log=False)
        result = ocr.ocr(tmp_path, cls=True)
        os.unlink(tmp_path)
        lines = []
        for block in result or []:
            for line in block or []:
                if len(line) >= 2 and line[1]:
                    lines.append(line[1][0])
        return " ".join(lines).strip()
    except Exception:
        raise TesseractNotAvailable(
            f"{TESSERACT_INSTALL_HINT} Optional fallback PaddleOCR also unavailable."
        )
