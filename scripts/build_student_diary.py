from __future__ import annotations

import argparse
import hashlib
import json
import os
from copy import deepcopy
from datetime import date, timedelta
from pathlib import Path
from zipfile import ZipFile

from PIL import Image
from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_ROW_HEIGHT_RULE
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt
from docx.table import Table
from docx.text.paragraph import Paragraph


PROJECT_TITLE = "Development and Feature Engineering in the Analytics Module of a CRM SaaS"
START_DATE = date(2026, 1, 19)
END_DATE = date(2026, 5, 19)


WEEKLY_WORK = [
    [
        "Completed onboarding and reviewed the company product, engineering workflow, and access policies; installed Ubuntu and created the required workspaces.",
        "Cloned the company monorepo; installed required libraries and dependencies; configured environment variables and local development tools.",
        "Was assigned to the Analytics pod and learned its ownership of dashboards, charts, filters, SQL generation, and analytics execution.",
        "Walked through the Go codebase and traced handler, business-logic, repository, ClickHouse, PostgreSQL, REST, and gRPC layers.",
        "Built and ran the relevant services locally, performed smoke checks, and selected the first small task/bug fix.",
    ],
    [
        "Reproduced a small Analytics issue using API requests, logs, and the local workspace configuration.",
        "Implemented a low-risk Go validation and error-handling fix for the reproduced issue.",
        "Added local checks and tested the change against representative success and failure cases.",
        "Raised the pull request, addressed review feedback, and verified the merged fix in the shared environment.",
    ],
    [
        "Studied the dynamic SQL generator and how workspace-specific chart configurations are translated into ClickHouse queries.",
        "Traced grouped-filter parsing and the construction of AND/OR conditions across nested filter groups.",
        "Fixed an edge case in filter handling and SQL validation without changing unrelated query paths.",
        "Validated generated queries and results against representative workspace schemas in ClickHouse.",
        "Completed regression checks, documented the change, and submitted it for code review.",
    ],
    [
        "Investigated a chart data-transformation issue and compared the backend response with the expected frontend structure.",
        "Studied dashboard creation, configuration loading, update, and execution flows in the Analytics service.",
        "Learned how PostgreSQL metadata and gRPC schema resolution support workspace-specific analytics requests.",
        "Implemented and locally tested a small dashboard/chart bug fix, including relevant regression cases.",
        "Reviewed open regression gaps and prepared the first API-automation scope for the Analytics pod.",
    ],
    [
        "Started API automation around the twentieth working day; configured Postman and Newman and reviewed the existing Analytics collection.",
        "Created reusable environment variables for base URLs, authentication, workspace identifiers, and dynamically generated resource IDs.",
        "Added dashboard endpoint requests and assertions for status codes, JSON structure, and required response fields.",
        "Implemented pre-request scripts and data chaining for dependent API calls in the collection.",
        "Ran the initial Newman smoke suite, analysed failures, and corrected environment and assertion issues.",
    ],
    [
        "Automated chart creation and configuration flows with reusable request payloads.",
        "Added chart-execution assertions for common chart types and response-schema validation.",
        "Parameterized test inputs to cover different dimensions, measures, and workspace configurations.",
        "Reproduced and fixed a backend issue uncovered by an automated chart scenario.",
        "Ran the chart regression folder in Newman and addressed code-review and test-review feedback.",
    ],
    [
        "Automated SQL-generation and validation endpoint flows for representative analytics configurations.",
        "Added assertions for generated query structure, aggregation clauses, and expected validation responses.",
        "Expanded grouped-filter coverage for nested AND/OR combinations and multiple operators.",
        "Added date-filter, invalid-operator, missing-field, and other negative validation cases.",
        "Cleaned the Postman folder structure and documented how to execute the SQL/filter tests with Newman.",
    ],
    [
        "Automated dashboard update, configuration retrieval, and deletion flows.",
        "Added multi-chart dashboard-execution scenarios and validated combined response structures.",
        "Covered empty-data, missing-configuration, and error-response behaviour for dashboard APIs.",
        "Reproduced and fixed a dashboard execution issue discovered during chained automation runs.",
        "Completed a full dashboard-folder regression run and submitted the related changes for review.",
    ],
    [
        "Analysed pivot-table API flow and the backend transformation of dynamic rows and columns.",
        "Added pivot-table automation for row/column configuration and normalized result structures.",
        "Implemented assertions for dynamic headers, values, empty cells, and response consistency.",
        "Started funnel-chart automation with reusable stage configuration and ordering checks.",
    ],
    [
        "Added funnel stage-output assertions and validated stage ordering across representative configurations.",
        "Extended regression coverage for legacy filters and grouped-filter compatibility.",
        "Added calculated-field and window-function SQL scenarios to the validation collection.",
        "Expanded negative tests for malformed payloads, missing configuration, and expected error handling.",
        "Ran the combined Newman regression suite and corrected unstable assertions and stale test data.",
    ],
    [
        "Reviewed automation coverage against the planned Analytics deliverables and identified remaining endpoint gaps.",
        "Expanded dashboard and chart regression scenarios for previously fixed production issues.",
        "Corrected failing tests caused by outdated assumptions and verified whether failures represented test or backend defects.",
    ],
    [
        "Reproduced a production issue involving grouped-filter condition ordering in generated SQL.",
        "Implemented a focused Go fix to preserve logical grouping and operator precedence.",
        "Validated the corrected query and result set in ClickHouse across representative configurations.",
        "Added regression tests that reproduce the original grouped-filter failure and protect the fix.",
        "Addressed review feedback, reran the affected Newman folders, and verified the merged change.",
    ],
    [
        "Investigated pivot-table transformation edge cases involving dynamic columns and missing values.",
        "Implemented a focused fix for normalized pivot-table row and column output.",
        "Expanded pivot-table automation to cover the corrected transformation behaviour.",
        "Ran pivot and chart regressions, resolved failures, and completed code review.",
    ],
    [
        "Traced funnel-chart query generation and stage-by-stage aggregation behaviour.",
        "Implemented a correction for stage-specific SQL construction and result aggregation.",
        "Added automation for funnel stage configuration, ordering, and stage-level output values.",
        "Completed the funnel regression suite and verified the fix against representative workspaces.",
    ],
    [
        "Added dashboard execution stability cases covering larger configurations and repeated runs.",
        "Strengthened API assertions for both successful responses and expected validation errors.",
        "Reviewed endpoint coverage and closed remaining gaps across dashboards, charts, SQL, and filters.",
        "Executed the combined Newman suite and triaged cross-folder failures caused by shared state or test data.",
    ],
    [
        "Executed the full Analytics Postman collection through Newman and recorded the remaining failures.",
        "Improved environment portability by removing hard-coded values and consolidating reusable variables.",
        "Corrected stale-data and dynamic-ID issues in chained tests across environments.",
        "Reran the suite repeatedly and stabilized flaky assertions and setup dependencies.",
        "Documented the regression procedure, environment requirements, and failure-review workflow.",
    ],
    [
        "Reviewed all 24 planned internship deliverables and confirmed completion evidence for each item.",
        "Completed remaining small production fixes and feature-improvement tasks in the Analytics module.",
        "Closed code-review feedback and verified that final changes were merged and regression-tested.",
        "Confirmed the completed planned automation scope and the final suite of more than 6,400 API tests.",
        "Prepared technical handover notes and final-report evidence for backend fixes, automation, and results.",
    ],
    [
        "Performed the final end-to-end Newman regression run, reviewed results, and completed collection/documentation cleanup.",
        "Completed the internship handover, summarized deliverables and known test-data dependencies, and closed the four-month engagement.",
    ],
]


WEEK_META = [
    ("Completed onboarding, Ubuntu/workspace setup, company-repository setup, Analytics pod orientation, and the first local smoke checks.", "Coordinating system dependencies and understanding an unfamiliar multi-service codebase.", "Company repository README and onboarding notes; Ubuntu and Go documentation."),
    ("Completed the first small Analytics bug fix through reproduction, implementation, testing, review, and merge verification.", "Tracing the correct layer for a fix while learning team conventions and review expectations.", "Go documentation; internal coding and pull-request guidelines."),
    ("Studied dynamic SQL generation and grouped filters, then delivered and regression-tested a focused filter/SQL correction.", "Validating query correctness across workspaces with different schemas and configurations.", "ClickHouse documentation; internal Analytics SQL-generation notes."),
    ("Worked on chart/dashboard flows, PostgreSQL metadata, gRPC schema resolution, and a small production fix; scoped automation work.", "Following data across several backend layers and distinguishing transformation defects from configuration issues.", "PostgreSQL and gRPC documentation; internal dashboard/chart flow notes."),
    ("Started Postman/Newman automation around working day 20 and built the reusable environment and initial dashboard checks.", "Managing authentication, workspace-specific identifiers, and chained resource creation without hard-coded test data.", "Postman Learning Center; Newman documentation; internal API specifications."),
    ("Expanded automation to chart creation, configuration, execution, parameterized inputs, and regression execution.", "Handling different response structures across chart types while keeping assertions reusable.", "Postman scripting documentation; Analytics chart API specifications."),
    ("Automated SQL validation, grouped filters, operator/date cases, and negative scenarios; organized Newman execution.", "Testing generated SQL reliably without making assertions too dependent on one workspace schema.", "ClickHouse SQL reference; Postman test-script documentation."),
    ("Completed dashboard CRUD/execution regression flows and fixed an issue discovered through chained automation.", "Maintaining state and cleanup across dependent dashboard and chart requests.", "REST API practices; Postman collection-runner documentation; internal API specs."),
    ("Added pivot-table coverage and began funnel-chart automation while working around a holiday-shortened week.", "Validating dynamic two-dimensional outputs and stage configurations with variable response shapes.", "Postman assertion documentation; internal pivot and funnel specifications."),
    ("Expanded funnel, filter, calculated-field, window-function, and negative regression coverage.", "Separating real backend regressions from stale data and brittle assertions in a large collection.", "Newman CLI documentation; ClickHouse window-function reference."),
    ("Audited remaining coverage gaps and strengthened regression scenarios for previously fixed issues.", "Completing meaningful work in a short week with two public holidays and limited execution windows.", "Automation coverage checklist; internal defect and regression records."),
    ("Reproduced and fixed grouped-filter operator-precedence behaviour and protected it with regression tests.", "Preserving logical grouping in generated SQL while avoiding unrelated query changes.", "Go testing documentation; ClickHouse logical-operator reference."),
    ("Corrected pivot-table normalization edge cases and expanded the related automation suite.", "Handling dynamic columns, missing values, and consistent response formatting.", "Go documentation; Postman response-validation documentation."),
    ("Corrected funnel stage query/aggregation behaviour and added stage-level regression coverage.", "Building accurate stage-specific SQL while maintaining ordering and workspace scoping.", "ClickHouse aggregation documentation; internal funnel API specification."),
    ("Improved dashboard stability tests, strengthened API assertions, and closed remaining endpoint coverage gaps.", "Triaging failures caused by shared state when running several folders together.", "Newman collection-run documentation; internal regression checklist."),
    ("Stabilized the full Analytics regression suite, improved environment portability, and documented execution procedures.", "Reducing flaky failures caused by data dependencies, dynamic IDs, and environment differences.", "Newman CLI and reporter documentation; internal environment setup notes."),
    ("Completed planned deliverables, final fixes, reviews, coverage confirmation, and technical handover preparation.", "Reconciling code, test, and documentation evidence across all completed deliverables.", "Git and Jenkins documentation; final deliverable tracker; internal review records."),
    ("Completed the final regression run, documentation cleanup, handover, and internship closure on 19-05-2026.", "Finalizing reproducible handover material while omitting confidential implementation details.", "Final project report; internal handover notes; Newman run results."),
]


GENERAL_HOLIDAYS = {
    date(2026, 1, 26): "Republic Day",
    date(2026, 3, 19): "Ugadi Festival",
    date(2026, 3, 21): "Khutub-E-Ramzan",
    date(2026, 3, 31): "Mahaveera Jayanthi",
    date(2026, 4, 3): "Good Friday",
    date(2026, 4, 14): "Dr. B. R. Ambedkar Jayanthi",
    date(2026, 4, 20): "Basava Jayanthi / Akshaya Tritiya",
    date(2026, 5, 1): "May Day",
}


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def package_inventory(path: Path) -> dict[str, dict[str, int | str]]:
    with ZipFile(path) as archive:
        return {
            name: {"size": len(data := archive.read(name)), "sha256": hashlib.sha256(data).hexdigest()}
            for name in sorted(archive.namelist())
        }


def restore_protected_package_parts(source: Path, generated: Path, editable: set[str]) -> None:
    """Restore untouched source parts byte-for-byte after python-docx serialization."""
    temporary = generated.with_name(f"{generated.stem}.package-tmp{generated.suffix}")
    with ZipFile(source) as source_archive, ZipFile(generated) as generated_archive, ZipFile(temporary, "w") as output_archive:
        source_names = set(source_archive.namelist())
        for info in generated_archive.infolist():
            if info.filename in source_names and info.filename not in editable:
                data = source_archive.read(info.filename)
            else:
                data = generated_archive.read(info.filename)
            output_archive.writestr(info, data)
    os.replace(temporary, generated)


def set_run_font(run, name: str = "Arial", size: float = 9, bold: bool | None = None, italic: bool | None = None) -> None:
    run.font.name = name
    run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.rFonts
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    for attr in ("ascii", "hAnsi", "cs", "eastAsia"):
        rfonts.set(qn(f"w:{attr}"), name)


def clear_paragraph(paragraph: Paragraph) -> None:
    for child in list(paragraph._p):
        if child.tag != qn("w:pPr"):
            paragraph._p.remove(child)


def remove_paragraph(paragraph: Paragraph) -> None:
    parent = paragraph._p.getparent()
    if parent is not None:
        parent.remove(paragraph._p)


def set_paragraph(
    paragraph: Paragraph,
    text: str,
    *,
    size: float = 9,
    bold: bool = False,
    italic: bool = False,
    align=None,
    font: str = "Arial",
    space_after: float = 0,
    line_spacing: float = 1.0,
) -> None:
    clear_paragraph(paragraph)
    run = paragraph.add_run(text)
    set_run_font(run, font, size, bold, italic)
    if align is not None:
        paragraph.alignment = align
    paragraph.paragraph_format.space_before = Pt(0)
    paragraph.paragraph_format.space_after = Pt(space_after)
    paragraph.paragraph_format.line_spacing = line_spacing
    paragraph.paragraph_format.keep_together = False
    paragraph.paragraph_format.left_indent = Pt(0)
    paragraph.paragraph_format.right_indent = Pt(0)
    paragraph.paragraph_format.first_line_indent = Pt(0)


def set_numbered_objective(paragraph: Paragraph, text: str, *, num_id: int = 37) -> None:
    """Apply the template's decimal list definition to an objective paragraph."""
    clear_paragraph(paragraph)
    run = paragraph.add_run(text)
    set_run_font(run, "Arial", 10)
    paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    paragraph.paragraph_format.space_before = Pt(0)
    paragraph.paragraph_format.space_after = Pt(4)
    paragraph.paragraph_format.line_spacing = 1.1
    paragraph.paragraph_format.left_indent = None
    paragraph.paragraph_format.right_indent = Pt(0)
    paragraph.paragraph_format.first_line_indent = None
    paragraph.paragraph_format.keep_together = False

    p_pr = paragraph._p.get_or_add_pPr()
    existing_num_pr = p_pr.find(qn("w:numPr"))
    if existing_num_pr is not None:
        p_pr.remove(existing_num_pr)
    num_pr = OxmlElement("w:numPr")
    level = OxmlElement("w:ilvl")
    level.set(qn("w:val"), "0")
    number = OxmlElement("w:numId")
    number.set(qn("w:val"), str(num_id))
    num_pr.append(level)
    num_pr.append(number)
    p_pr.append(num_pr)


def clear_extra_paragraphs(paragraphs: list[Paragraph], start: int = 1) -> None:
    for paragraph in paragraphs[start:]:
        clear_paragraph(paragraph)


def set_cell_margins(cell, *, top: int = 40, start: int = 80, bottom: int = 40, end: int = 80) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for edge, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{edge}"))
        if node is None:
            node = OxmlElement(f"w:{edge}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_cell_text(cell, text: str, *, size: float = 8.5, bold: bool = False, align=WD_ALIGN_PARAGRAPH.LEFT) -> None:
    paragraph = cell.paragraphs[0]
    set_paragraph(paragraph, text, size=size, bold=bold, align=align, line_spacing=1.0)
    clear_extra_paragraphs(cell.paragraphs)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    set_cell_margins(cell)


def set_labeled_cell(cell, label: str, body: str, *, body_size: float = 8.5) -> None:
    paragraphs = cell.paragraphs
    if not paragraphs:
        paragraphs = [cell.add_paragraph()]
    set_paragraph(paragraphs[0], label, size=9, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT)
    if body:
        if len(paragraphs) < 2:
            paragraphs.append(cell.add_paragraph())
        set_paragraph(paragraphs[1], body, size=body_size, align=WD_ALIGN_PARAGRAPH.LEFT, line_spacing=1.0)
        clear_extra_paragraphs(cell.paragraphs, 2)
    else:
        clear_extra_paragraphs(cell.paragraphs, 1)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
    set_cell_margins(cell)


def find_paragraph(document: Document, exact_text: str) -> Paragraph:
    for paragraph in document.paragraphs:
        if paragraph.text.strip() == exact_text:
            return paragraph
    raise ValueError(f"Paragraph not found: {exact_text}")


def fill_cover(document: Document) -> None:
    set_paragraph(find_paragraph(document, "Branch Name"), "COMPUTER SCIENCE & ENGINEERING", size=14, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    set_paragraph(find_paragraph(document, "TITLE"), "Development and Feature Engineering in the\nAnalytics Module of a CRM SaaS", size=18, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, font="Times New Roman")
    set_paragraph(find_paragraph(document, "NAME OF THE STUDENT"), "YECHURI VENKATA SIVA SAI JATVISH", size=14, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, font="Times New Roman")
    set_paragraph(find_paragraph(document, "REG NO"), "220905246", size=14, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, font="Times New Roman")
    set_paragraph(find_paragraph(document, "GUIDE NAME"), "Dr. Ramakrishna M", size=14, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, font="Times New Roman")


def fill_front_matter(document: Document) -> None:
    abstract = (
        "This diary records a four-month industry internship in the Analytics module of an AI-native CRM SaaS platform at SuperAGI. "
        "The work included onboarding to Ubuntu and the company monorepo; understanding Go-based backend services and dashboard/chart execution; "
        "fixing production issues in SQL generation, grouped filters, chart transformations, and dashboard execution; and building automated API regression coverage with Postman and Newman. "
        "ClickHouse was used for analytical query execution, PostgreSQL for metadata, and gRPC and REST for service communication. "
        "Automation work began around the twentieth working day and expanded across dashboards, charts, SQL validation, filters, pivot tables, funnel charts, and regression scenarios. "
        "The internship concluded with all planned deliverables completed, more than 100 fixes and enhancements merged, and over 6,400 automated tests covering the planned Analytics scope. "
        "The work also emphasized reproducible test execution, clear review evidence, and a concise technical handover."
    )
    objectives = [
        "Understand the Analytics architecture, repository structure, development workflow, and multi-workspace data flow.",
        "Set up a reliable local development environment for the Go services, databases, API tools, and company repository.",
        "Contribute focused backend features and production fixes for SQL generation, filters, dashboards, and chart transformations.",
        "Improve correctness and regression protection for dynamic queries, response transformations, and workspace-specific configurations.",
        "Build and extend reusable Postman/Newman API automation for dashboards, charts, SQL validation, filters, pivot tables, and funnels.",
        "Complete deliverables through local validation, code review, regression execution, documentation, and a technical handover.",
    ]

    abstract_heading = find_paragraph(document, "ABSTRACT")
    objective_heading = find_paragraph(document, "OBJECTIVES")
    paragraphs = document.paragraphs
    abstract_index = next(i for i, paragraph in enumerate(paragraphs) if paragraph._p is abstract_heading._p)
    objective_index = next(i for i, paragraph in enumerate(paragraphs) if paragraph._p is objective_heading._p)
    project_heading = find_paragraph(document, "Project Details")
    project_index = next(i for i, paragraph in enumerate(paragraphs) if paragraph._p is project_heading._p)

    set_paragraph(paragraphs[abstract_index + 1], abstract, size=10, align=WD_ALIGN_PARAGRAPH.JUSTIFY, space_after=8, line_spacing=1.15)
    for paragraph in paragraphs[abstract_index + 2 : objective_index]:
        remove_paragraph(paragraph)

    for offset, objective in enumerate(objectives, start=1):
        set_numbered_objective(paragraphs[objective_index + offset], objective)
    for paragraph in paragraphs[objective_index + 1 + len(objectives) : project_index]:
        remove_paragraph(paragraph)

    project_heading.paragraph_format.page_break_before = True


def fill_project_details(document: Document) -> None:
    table = document.tables[0]
    set_cell_text(table.rows[1].cells[1], "Yechuri Venkata Siva Sai Jatvish", size=8.5)
    set_cell_text(table.rows[2].cells[1], "220905246", size=8.5)
    set_cell_text(table.rows[6].cells[1], PROJECT_TITLE, size=8.5)
    set_cell_text(table.rows[7].cells[1], "4 months (19-01-2026 to 19-05-2026)", size=8)
    set_cell_text(table.rows[7].cells[6], "19-01-2026", size=8, align=WD_ALIGN_PARAGRAPH.CENTER)
    set_cell_text(table.rows[10].cells[1], "SuperAGI", size=8.5)
    set_cell_text(table.rows[11].cells[1], "643, 80 Feet Road, 4th Block, Koramangala, Bengaluru, Karnataka 560034", size=8)
    set_cell_text(table.rows[12].cells[1], "https://web.superagi.com", size=8)
    set_cell_text(table.rows[15].cells[1], "Rohith Boppey", size=8.5)
    set_cell_text(table.rows[16].cells[1], "SDE-2, Engineering Department", size=8.5)
    set_cell_text(table.rows[17].cells[1], "SuperAGI, 643, 80 Feet Road, 4th Block, Koramangala, Bengaluru, Karnataka 560034", size=8)
    set_cell_text(table.rows[21].cells[1], "Dr. Ramakrishna M, Associate Professor", size=8.5)
    set_cell_text(table.rows[22].cells[1], "School of Computer Engineering, Manipal Institute of Technology, Manipal, Karnataka 576104", size=8)


def add_sunday_row(table: Table) -> None:
    if len(table.rows) == 13:
        summary_row = table.rows[7]._tr
        summary_row.addprevious(deepcopy(table.rows[6]._tr))
    if len(table.rows) != 14:
        raise ValueError(f"Unexpected weekly row count: {len(table.rows)}")


def day_record(current: date, task: str | None) -> tuple[str, str]:
    if current > END_DATE:
        return "Not applicable - internship completed on 19-05-2026.", "N/A"
    if current in GENERAL_HOLIDAYS:
        suffix = " (also weekly off)." if current.weekday() >= 5 else "."
        return f"Public holiday - {GENERAL_HOLIDAYS[current]}{suffix}", "Public holiday"
    if current.weekday() == 5:
        return "Weekly off - Saturday.", "Weekly off"
    if current.weekday() == 6:
        if current == date(2026, 2, 15):
            return "Weekly off - Sunday (Maha Shivaratri fell on Sunday).", "Weekly off"
        return "Weekly off - Sunday.", "Weekly off"
    if task is None:
        raise ValueError(f"Missing work task for {current:%Y-%m-%d}")
    return task, "Completed"


def fill_week_table(table: Table, week_number: int) -> None:
    tasks = iter(WEEKLY_WORK[week_number - 1])
    consumed = 0
    week_start = START_DATE + timedelta(days=7 * (week_number - 1))
    for day_offset in range(7):
        current = week_start + timedelta(days=day_offset)
        task = None
        if current <= END_DATE and current.weekday() < 5 and current not in GENERAL_HOLIDAYS:
            task = next(tasks)
            consumed += 1
        detail, comment = day_record(current, task)
        row = table.rows[1 + day_offset]
        set_cell_text(row.cells[0], str(day_offset + 1), size=8, align=WD_ALIGN_PARAGRAPH.CENTER)
        set_cell_text(row.cells[1], current.strftime("%d-%m-%Y"), size=7.5, align=WD_ALIGN_PARAGRAPH.CENTER)
        set_cell_text(row.cells[2], detail, size=8.25, align=WD_ALIGN_PARAGRAPH.LEFT)
        set_cell_text(row.cells[3], comment, size=8, align=WD_ALIGN_PARAGRAPH.CENTER)

    expected = len(WEEKLY_WORK[week_number - 1])
    if consumed != expected:
        raise ValueError(f"Week {week_number}: consumed {consumed} tasks but expected {expected}")
    try:
        next(tasks)
        raise ValueError(f"Week {week_number}: unused tasks remain")
    except StopIteration:
        pass

    summary, challenge, references = WEEK_META[week_number - 1]
    set_labeled_cell(table.rows[8].cells[0], "Summary of the work done in the week:", summary)
    set_labeled_cell(table.rows[9].cells[0], "Challenges faced during the work:", challenge)
    set_labeled_cell(table.rows[10].cells[0], "References:", references, body_size=8.25)
    set_labeled_cell(table.rows[11].cells[0], "Remarks:", "Completed work recorded for the week; pending guide verification.")
    set_labeled_cell(table.rows[12].cells[0], "Suggestions by the guide:", "N/A")


def prepare_signature_image(source: Path, output: Path) -> None:
    """Crop only transparent padding while preserving the supplied signature pixels."""
    with Image.open(source) as image:
        rgba = image.convert("RGBA")
        bbox = rgba.getchannel("A").getbbox()
        if bbox is None:
            raise ValueError(f"Signature image has no visible pixels: {source}")
        left, top, right, bottom = bbox
        padding = 6
        crop_box = (
            max(0, left - padding),
            max(0, top - padding),
            min(rgba.width, right + padding),
            min(rgba.height, bottom + padding),
        )
        output.parent.mkdir(parents=True, exist_ok=True)
        rgba.crop(crop_box).save(output, format="PNG")


def add_week_signatures(table: Table, student_signature: Path, guide_signature: Path) -> None:
    row = table.rows[13]
    row.height = Inches(0.68)
    row.height_rule = WD_ROW_HEIGHT_RULE.AT_LEAST
    cell = row.cells[0]
    while len(cell.paragraphs) < 2:
        cell.add_paragraph()

    image_paragraph = cell.paragraphs[0]
    clear_paragraph(image_paragraph)
    image_paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    image_paragraph.paragraph_format.space_before = Pt(0)
    image_paragraph.paragraph_format.space_after = Pt(0)
    image_paragraph.paragraph_format.line_spacing = 1.0
    image_paragraph.paragraph_format.tab_stops.clear_all()
    image_paragraph.paragraph_format.tab_stops.add_tab_stop(Inches(5.05), WD_TAB_ALIGNMENT.LEFT)
    image_paragraph.add_run().add_picture(str(student_signature), height=Inches(0.29))
    image_paragraph.add_run("\t")
    image_paragraph.add_run().add_picture(str(guide_signature), height=Inches(0.31))

    label_paragraph = cell.paragraphs[1]
    clear_paragraph(label_paragraph)
    label_paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    label_paragraph.paragraph_format.space_before = Pt(0)
    label_paragraph.paragraph_format.space_after = Pt(0)
    label_paragraph.paragraph_format.line_spacing = 1.0
    label_paragraph.paragraph_format.tab_stops.clear_all()
    label_paragraph.paragraph_format.tab_stops.add_tab_stop(Inches(5.05), WD_TAB_ALIGNMENT.LEFT)
    student_label = label_paragraph.add_run("Signature of Student")
    set_run_font(student_label, "Times New Roman", 9, bold=True)
    label_paragraph.add_run("\t")
    guide_label = label_paragraph.add_run("Signature of the guide")
    set_run_font(guide_label, "Times New Roman", 9, bold=True)

    clear_extra_paragraphs(cell.paragraphs, 2)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    set_cell_margins(cell, top=30, start=80, bottom=30, end=80)


def set_week_heading(paragraph: Paragraph, week_number: int, page_break: bool) -> None:
    set_paragraph(paragraph, f"Week No. {week_number}", size=16, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, font="Times New Roman")
    paragraph.paragraph_format.page_break_before = page_break
    paragraph.paragraph_format.keep_with_next = True


def fill_weeks(document: Document, student_signature: Path, guide_signature: Path) -> None:
    week_table = document.tables[1]
    add_sunday_row(week_table)

    body = document.element.body
    table_index = body.index(week_table._tbl)
    for element in list(body)[table_index + 1 :]:
        if element.tag == qn("w:sectPr"):
            continue
        body.remove(element)

    heading = find_paragraph(document, "Week No. 1")
    heading_index = body.index(heading._p)
    spacer_element = body[heading_index + 1]
    if spacer_element.tag != qn("w:p"):
        spacer_element = OxmlElement("w:p")
        heading._p.addnext(spacer_element)

    table_prototype = deepcopy(week_table._tbl)
    heading_prototype = deepcopy(heading._p)
    spacer_prototype = deepcopy(spacer_element)

    set_week_heading(heading, 1, False)
    fill_week_table(week_table, 1)
    add_week_signatures(week_table, student_signature, guide_signature)

    section_properties = body.sectPr
    for week_number in range(2, 19):
        heading_element = deepcopy(heading_prototype)
        spacer = deepcopy(spacer_prototype)
        table_element = deepcopy(table_prototype)
        section_properties.addprevious(heading_element)
        section_properties.addprevious(spacer)
        section_properties.addprevious(table_element)
        heading_paragraph = Paragraph(heading_element, document._body)
        table = Table(table_element, document._body)
        set_week_heading(heading_paragraph, week_number, True)
        fill_week_table(table, week_number)
        add_week_signatures(table, student_signature, guide_signature)


def verify_document(document: Document, baseline_inline_shapes: int) -> None:
    headings = [paragraph.text.strip() for paragraph in document.paragraphs if paragraph.text.strip().startswith("Week No.")]
    expected = [f"Week No. {number}" for number in range(1, 19)]
    if headings != expected:
        raise ValueError(f"Week heading mismatch: {headings}")
    if len(document.tables) != 19:
        raise ValueError(f"Expected 19 total tables (project + 18 weekly), found {len(document.tables)}")
    for number, table in enumerate(document.tables[1:], start=1):
        if len(table.rows) != 14 or len(table.columns) != 4:
            raise ValueError(f"Week {number} table shape is {len(table.rows)} x {len(table.columns)}")
    expected_inline_shapes = baseline_inline_shapes + 36
    if len(document.inline_shapes) != expected_inline_shapes:
        raise ValueError(
            f"Expected {expected_inline_shapes} inline images including 36 signatures, "
            f"found {len(document.inline_shapes)}"
        )
    if document.tables[0].rows[15].cells[1].text.strip() != "Rohith Boppey":
        raise ValueError("Supervisor name was not updated")
    text = "\n".join(paragraph.text for paragraph in document.paragraphs)
    for placeholder in ("Branch Name", "NAME OF THE STUDENT", "REG NO", "GUIDE NAME"):
        if placeholder in text:
            raise ValueError(f"Unfilled placeholder remains: {placeholder}")


def build(source: Path, output: Path, audit_path: Path, student_signature: Path, guide_signature: Path) -> None:
    source_hash = sha256_file(source)
    expected_hash = "3d559060db306747fbd091fe31ae657dce09a3f0fe77d95349efea54a89b022d"
    if source_hash != expected_hash:
        raise ValueError(f"Source hash changed: {source_hash}")

    baseline = package_inventory(source)
    audit_path.parent.mkdir(parents=True, exist_ok=True)
    student_signature_cropped = audit_path.parent / "student-signature-cropped.png"
    guide_signature_cropped = audit_path.parent / "guide-signature-cropped.png"
    prepare_signature_image(student_signature, student_signature_cropped)
    prepare_signature_image(guide_signature, guide_signature_cropped)
    document = Document(source)
    baseline_inline_shapes = len(document.inline_shapes)
    fill_cover(document)
    fill_front_matter(document)
    fill_project_details(document)
    fill_weeks(document, student_signature_cropped, guide_signature_cropped)
    verify_document(document, baseline_inline_shapes)

    output.parent.mkdir(parents=True, exist_ok=True)
    document.save(output)

    editable = {
        "[Content_Types].xml",
        "word/document.xml",
        "word/_rels/document.xml.rels",
        "docProps/core.xml",
        "docProps/app.xml",
    }
    restore_protected_package_parts(source, output, editable)
    final_inventory = package_inventory(output)
    protected_changes = []
    for part, before in baseline.items():
        after = final_inventory.get(part)
        if part not in editable and before != after:
            protected_changes.append({"part": part, "before": before, "after": after})
    missing_parts = sorted(set(baseline) - set(final_inventory))
    added_parts = sorted(set(final_inventory) - set(baseline))
    allowed_added_parts = [
        part for part in added_parts if part.startswith("word/media/") and part.lower().endswith(".png")
    ]
    unexpected_added_parts = sorted(set(added_parts) - set(allowed_added_parts))
    report = {
        "source": str(source),
        "source_sha256": source_hash,
        "output": str(output),
        "output_sha256": sha256_file(output),
        "baseline_part_count": len(baseline),
        "final_part_count": len(final_inventory),
        "protected_changes": protected_changes,
        "missing_parts": missing_parts,
        "added_parts": added_parts,
        "allowed_added_parts": allowed_added_parts,
        "unexpected_added_parts": unexpected_added_parts,
    }
    audit_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    if protected_changes or missing_parts or unexpected_added_parts:
        raise ValueError(f"Package preservation check failed; see {audit_path}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--audit", type=Path, required=True)
    parser.add_argument("--student-signature", type=Path, required=True)
    parser.add_argument("--guide-signature", type=Path, required=True)
    args = parser.parse_args()
    build(
        args.source.resolve(),
        args.output.resolve(),
        args.audit.resolve(),
        args.student_signature.resolve(),
        args.guide_signature.resolve(),
    )


if __name__ == "__main__":
    main()
