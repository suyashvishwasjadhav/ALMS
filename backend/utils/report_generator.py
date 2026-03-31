"""
PDF and CSV report generation for ALMS using ReportLab (Phase 14).
"""
import html as _html
import io
import csv
import logging
from datetime import datetime

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    HRFlowable,
)
from reportlab.lib.enums import TA_CENTER

logger = logging.getLogger(__name__)

PRIMARY = colors.HexColor('#4f46e5')
PRIMARY_LIGHT = colors.HexColor('#e0e7ff')
DARK = colors.HexColor('#0f172a')
GREY = colors.HexColor('#64748b')
SUCCESS = colors.HexColor('#10b981')
WARNING = colors.HexColor('#f59e0b')
DANGER = colors.HexColor('#ef4444')
WHITE = colors.white


def _safe_para(text, style) -> Paragraph:
    """Escape HTML entities before passing to ReportLab."""
    safe = _html.escape(str(text or ''))
    return Paragraph(safe, style)


def _grade_colour(pct: float):
    if pct >= 80:
        return SUCCESS
    if pct >= 60:
        return WARNING
    return DANGER


def _get_styles() -> dict:
    return {
        'Title':       ParagraphStyle('Title', fontSize=22, textColor=PRIMARY, spaceAfter=6,
                                      alignment=TA_CENTER, fontName='Helvetica-Bold'),
        'Subtitle':    ParagraphStyle('Subtitle', fontSize=12, textColor=GREY, spaceAfter=12,
                                      alignment=TA_CENTER, fontName='Helvetica'),
        'SectionHead': ParagraphStyle('SectionHead', fontSize=13, textColor=DARK, spaceBefore=14,
                                      spaceAfter=6, fontName='Helvetica-Bold'),
        'Body':        ParagraphStyle('Body', fontSize=10, textColor=DARK, spaceAfter=4,
                                      fontName='Helvetica'),
        'Small':       ParagraphStyle('Small', fontSize=8, textColor=GREY, fontName='Helvetica'),
        'AIText':      ParagraphStyle('AIText', fontSize=10, textColor=DARK, spaceAfter=8,
                                      leftIndent=12, fontName='Helvetica-Oblique'),
        'Footer':      ParagraphStyle('Footer', fontSize=8, textColor=GREY, alignment=TA_CENTER),
    }


def _standard_table_style() -> TableStyle:
    return TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), PRIMARY),
        ('TEXTCOLOR',  (0, 0), (-1, 0), WHITE),
        ('FONTNAME',   (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE',   (0, 0), (-1, -1), 9),
        ('ALIGN',      (0, 0), (-1, -1), 'CENTER'),
        ('VALIGN',     (0, 0), (-1, -1), 'MIDDLE'),
        ('GRID',       (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
        ('ROWBACKGROUNDS', (1, 0), (-1, -1), [WHITE, colors.HexColor('#f8fafc')]),
        ('PADDING',    (0, 0), (-1, -1), 6),
    ])


def generate_student_report_pdf(
    student_data: dict,
    organisation_name: str,
    course_name: str,
    course_obj=None,
    student_obj=None,
) -> bytes:
    """
    Generates a full individual student performance report PDF.
    student_data: output from _aggregate_student_performance()
    Returns raw PDF bytes.
    """
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        rightMargin=2 * cm, leftMargin=2 * cm,
        topMargin=2 * cm, bottomMargin=2 * cm,
    )
    styles = _get_styles()
    story = []

    story.append(_safe_para('ALMS — Academic Performance Report', styles['Title']))
    story.append(_safe_para(
        f'{organisation_name}  ·  {course_name}  ·  Generated {datetime.utcnow().strftime("%d %b %Y")}',
        styles['Subtitle'],
    ))
    story.append(HRFlowable(width='100%', thickness=2, color=PRIMARY))
    story.append(Spacer(1, 0.4 * cm))

    info_data = [
        ['Student Name', student_data['student_name']],
        ['Email',        student_data['student_email']],
        ['Overall Grade', f'{student_data["grade"]}  ({student_data["overall_percentage"]}%)'],
        ['Total Assessments', str(student_data['total_assessments'])],
    ]
    info_table = Table(info_data, colWidths=[4 * cm, 12 * cm])
    info_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, -1), PRIMARY_LIGHT),
        ('TEXTCOLOR',  (0, 0), (0, -1), PRIMARY),
        ('FONTNAME',   (0, 0), (0, -1), 'Helvetica-Bold'),
        ('FONTSIZE',   (0, 0), (-1, -1), 10),
        ('GRID',       (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
        ('ROWBACKGROUNDS', (0, 0), (-1, -1), [WHITE, colors.HexColor('#f8fafc')]),
        ('PADDING',    (0, 0), (-1, -1), 8),
    ]))
    story.append(info_table)
    story.append(Spacer(1, 0.5 * cm))

    if student_data.get('ai_summary'):
        story.append(_safe_para('AI Performance Summary', styles['SectionHead']))
        story.append(_safe_para(student_data['ai_summary'], styles['AIText']))
        story.append(Spacer(1, 0.3 * cm))

    if student_data.get('assignments'):
        story.append(_safe_para('Assignment Scores', styles['SectionHead']))
        a_data = [['Assignment', 'Score', 'Max Marks', 'Percentage', 'Status']]
        for a in student_data['assignments']:
            a_data.append([
                a['title'], str(a.get('score', '—')), str(a['max_marks']),
                f'{a["percentage"]}%' if a.get('percentage') is not None else '—',
                a['status'].replace('_', ' ').capitalize(),
            ])
        story.append(Table(a_data, colWidths=[6 * cm, 2 * cm, 2.5 * cm, 2.5 * cm, 3 * cm],
                           style=_standard_table_style()))
        story.append(Spacer(1, 0.4 * cm))

    if student_data.get('tests'):
        story.append(_safe_para('Test Scores', styles['SectionHead']))
        t_data = [['Test Title', 'Type', 'Score', 'Max', 'Percentage']]
        for t in student_data['tests']:
            t_data.append([
                t['title'], t['type'].upper(), str(t['score']),
                str(t['max_marks']), f'{t["percentage"]}%',
            ])
        story.append(Table(t_data, colWidths=[6 * cm, 2 * cm, 2 * cm, 2 * cm, 4 * cm],
                           style=_standard_table_style()))
        story.append(Spacer(1, 0.4 * cm))

    if student_data.get('diagrams'):
        story.append(_safe_para('Diagram Evaluation Scores', styles['SectionHead']))
        d_data = [['Task', 'Score', 'Max', 'Percentage']]
        for d in student_data['diagrams']:
            d_data.append([
                d['title'], str(d.get('score', '—')), str(d['max_marks']),
                f'{d["percentage"]}%' if d.get('percentage') is not None else '—',
            ])
        story.append(Table(d_data, colWidths=[7 * cm, 2 * cm, 2 * cm, 5 * cm],
                           style=_standard_table_style()))
        story.append(Spacer(1, 0.4 * cm))

    # Proctored test integrity section (optional — requires ORM objects)
    if course_obj is not None and student_obj is not None:
        try:
            from apps.tests_module.models import TestAttempt
            from apps.proctoring.models import ProctorSession
            proctor_attempts = TestAttempt.objects.filter(
                test__course=course_obj,
                student=student_obj,
                test__delivery_mode='proctor',
                proctor_session__isnull=False,
            ).select_related('test', 'proctor_session')
            if proctor_attempts.exists():
                story.append(_safe_para('Proctored Test Integrity', styles['SectionHead']))
                p_data = [['Test', 'Integrity Score', 'Violations', 'Holistic Score']]
                for a in proctor_attempts:
                    ps = a.proctor_session
                    ts = float(a.score or 0)
                    tot = a.test.total_marks or 1
                    tpct = round(ts / tot * 100, 1)
                    ipct = float(ps.integrity_score or 0)
                    hol = round(tpct * 0.7 + ipct * 0.3, 1)
                    p_data.append([
                        a.test.title, f'{ipct:.1f} / 100',
                        str(ps.total_violations), f'{hol:.1f} / 100',
                    ])
                story.append(Table(p_data, colWidths=[7 * cm, 3 * cm, 2.5 * cm, 3.5 * cm],
                                   style=_standard_table_style()))
                story.append(Spacer(1, 0.4 * cm))
        except Exception as exc:
            logger.warning('Could not add proctor section to PDF: %s', exc)

    story.append(Spacer(1, 1 * cm))
    story.append(HRFlowable(width='100%', thickness=1, color=GREY))
    story.append(_safe_para(
        'Generated by ALMS — Automated Learning Management System  ·  Confidential',
        styles['Footer'],
    ))

    doc.build(story)
    buf.seek(0)
    return buf.read()


def generate_course_grade_sheet_pdf(course_data: dict, organisation_name: str) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=landscape(A4),
        rightMargin=1.5 * cm, leftMargin=1.5 * cm,
        topMargin=1.5 * cm, bottomMargin=1.5 * cm,
    )
    styles = _get_styles()
    story = []

    story.append(_safe_para(f'Grade Sheet — {course_data["course_name"]}', styles['Title']))
    story.append(_safe_para(
        f'{organisation_name}  ·  Generated {datetime.utcnow().strftime("%d %b %Y")}',
        styles['Subtitle'],
    ))
    story.append(HRFlowable(width='100%', thickness=2, color=PRIMARY))
    story.append(Spacer(1, 0.4 * cm))

    students = course_data.get('students', [])
    header = ['Student', 'Email', 'Assignments\nAvg', 'Tests\nAvg', 'Diagrams\nAvg', 'Overall\n%', 'Grade']
    data = [header]
    for s in students:
        a_avg = s.get('assignments_avg') or 0
        t_avg = s.get('tests_avg') or 0
        d_avg = s.get('diagrams_avg') or 0
        data.append([
            s['student_name'], s['student_email'],
            f'{a_avg:.1f}%', f'{t_avg:.1f}%', f'{d_avg:.1f}%',
            f'{s["overall_percentage"]}%', s['grade'],
        ])

    col_widths = [5 * cm, 6 * cm, 2.5 * cm, 2.5 * cm, 2.5 * cm, 2.5 * cm, 2 * cm]
    story.append(Table(data, colWidths=col_widths, style=_standard_table_style()))

    doc.build(story)
    buf.seek(0)
    return buf.read()


def generate_csv_grade_sheet(course_data: dict) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(['Student Name', 'Email', 'Assignments Avg %',
                     'Tests Avg %', 'Diagrams Avg %', 'Overall %', 'Grade'])
    for s in course_data.get('students', []):
        writer.writerow([
            s['student_name'], s['student_email'],
            f'{s.get("assignments_avg") or 0:.1f}',
            f'{s.get("tests_avg") or 0:.1f}',
            f'{s.get("diagrams_avg") or 0:.1f}',
            s['overall_percentage'], s['grade'],
        ])
    return buf.getvalue().encode('utf-8')
