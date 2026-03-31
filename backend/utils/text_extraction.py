"""
Extracts plain text from uploaded document files.
Supports: PDF, DOCX, PPTX, XLSX.
"""
import io
import logging

logger = logging.getLogger(__name__)


def extract_text_from_bytes(file_bytes: bytes, file_type: str) -> str:
    """
    Extracts text content from a document given its raw bytes and file type.
    Returns a single string of all extracted text.
    """
    try:
        if file_type == 'pdf':
            return _extract_pdf(file_bytes)
        elif file_type == 'docx':
            return _extract_docx(file_bytes)
        elif file_type == 'pptx':
            return _extract_pptx(file_bytes)
        elif file_type == 'xlsx':
            return _extract_xlsx(file_bytes)
        else:
            return ''
    except Exception as e:
        logger.error(f'Text extraction failed for {file_type}: {e}')
        return ''


def _extract_pdf(file_bytes: bytes) -> str:
    import pdfplumber
    text_parts = []
    with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
        for page in pdf.pages:
            text = page.extract_text()
            if text:
                text_parts.append(text)
    return '\n'.join(text_parts)


def _extract_docx(file_bytes: bytes) -> str:
    from docx import Document
    doc = Document(io.BytesIO(file_bytes))
    return '\n'.join(para.text for para in doc.paragraphs if para.text.strip())


def _extract_pptx(file_bytes: bytes) -> str:
    from pptx import Presentation
    prs = Presentation(io.BytesIO(file_bytes))
    text_parts = []
    for slide in prs.slides:
        for shape in slide.shapes:
            if hasattr(shape, 'text') and shape.text.strip():
                text_parts.append(shape.text)
    return '\n'.join(text_parts)


def _extract_xlsx(file_bytes: bytes) -> str:
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
    text_parts = []
    for sheet in wb.worksheets:
        for row in sheet.iter_rows(values_only=True):
            row_text = ' | '.join(str(cell) for cell in row if cell is not None)
            if row_text.strip():
                text_parts.append(row_text)
    return '\n'.join(text_parts)
