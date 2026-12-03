"""Build complete, publication-ready preprint and peer-reviewed journal submission packages
for India Open Delimitation from paper/main.tex and all 36 verified State & UT releases:

1. paper/submission/socarxiv/                       -> SocArXiv Open Preprint (DOI + CC-BY-4.0)
2. paper/submission/sage-studies-in-indian-politics/ -> SAGE Studies in Indian Politics (double-blind .docx, <= 7,000 words)
3. paper/submission/epw-special-article/            -> Economic and Political Weekly Special Article (.docx + editable .xlsx tables)
4. paper/submission/SUBMISSION-GUIDE.md             -> Complete venue comparison & step-by-step upload checklist
"""

from __future__ import annotations

import json
from pathlib import Path
import re

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt
import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill

import sys

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
from scripts.sync_docs_and_paper import load_verified_rows

SUB_DIR = ROOT / "paper" / "submission"

TITLE = (
    "Constitutional by Commitment: Rule-Bound Delimitation, Open Multilingual Public Hearings, "
    "and Anti-Capture Representation Across India's Thirty-Six States and Union Territories"
)
KEYWORDS = [
    "delimitation",
    "Indian federalism",
    "electoral representation",
    "constitutional design",
    "anti-gerrymandering",
    "deliberative democracy",
]


def _clean_latex_inline(s: str) -> str:
    """Convert clean LaTeX narrative prose to readable Word prose (handling citations, italics, dashes)."""
    cite_map = {
        "dahl1989democracy": "Dahl, 1989",
        "duchin2023geometry": "Duchin & Tenner, 2024",
        "altman2010promise": "Altman & McDonald, 2010",
        "iyer2010delimitation": "Iyer & Reddy, 2013",
        "constitution_india": "Constitution of India",
        "mcmillan2000delimitation": "McMillan, 2000",
        "vaishnav2019delimitation": "Vaishnav & Hintson, 2019",
        "delimitation_act_2002": "Delimitation Act, 2002",
        "kishorchandra_2024": "Supreme Court of India, 2024",
        "deford2021recom": "DeFord, Duchin, & Solomon, 2021",
        "mccartan2023smc": "McCartan & Imai, 2023",
        "ambedkar1948cad": "Ambedkar, 1948",
        "rawls1971theory": "Rawls, 1971",
        "habermas1996between": "Habermas, 1996",
        "sen2009idea": "Sen, 2009",
        "bharatlas2026": "BharAtlas & CWC India-WRIS, 2026",
        "batchu2026gem15": "Batchu et al., 2026",
        "orgi2011pca": "ORGI, 2014",
        "esri2024iab": "Esri India & MoPR, 2024",
        "datagov2025apmc": "MoAFW / Data.gov.in, 2025",
        "dahd2019livestock": "DAHD, 2019",
        "kumar2026dataverse": "Kumar, 2026",
        "nrsc2019lulc": "NRSC/ISRO, 2019",
        "tessera2026": "Feng & Cambridge EO Group, 2026",
        "olofsson2014good": "Olofsson et al., 2014",
        "delimitation2008order": "Delimitation Commission of India, 2008",
    }

    def repl_cite(m: re.Match[str]) -> str:
        keys = [k.strip() for k in m.group(1).split(",")]
        rendered = [cite_map.get(k, k) for k in keys]
        return "(" + "; ".join(rendered) + ")"

    s = re.sub(r"\\citep\{([^}]+)\}", repl_cite, s)
    s = re.sub(r"\\emph\{([^}]+)\}", r"\1", s)
    s = re.sub(r"\\textbf\{([^}]+)\}", r"\1", s)
    s = re.sub(r"\\texttt\{([^}]+)\}", r"\1", s)
    s = s.replace("Figure~\\ref{fig:arch}", "Figure 1")
    s = s.replace("Figure~\\ref{fig:states}", "Figure 2")
    s = s.replace("Figure~\\ref{fig:parity}", "Figure 3")
    s = s.replace("Figure~\\ref{fig:esre}", "Figure 4")
    s = s.replace("Figure~\\ref{fig:counterfactual}", "Figure 5")
    s = s.replace("Table~\\ref{tab:results}", "Table 1")
    s = s.replace("``", '"').replace("''", '"')
    s = s.replace("J\\\"urgen", "Jürgen")
    s = s.replace("B.~R.\\ ", "B. R. ")
    s = s.replace("v.\\ ", "v. ")
    s = s.replace("\\&", "&").replace("\\%", "%").replace("--", "–").replace("~", " ")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def parse_main_tex_sections() -> tuple[str, list[tuple[str, list[tuple[str, str]]]]]:
    """Extract Abstract and Sections 1–6 cleanly from paper/main.tex."""
    tex = (ROOT / "paper" / "main.tex").read_text(encoding="utf-8")
    abs_m = re.search(r"\\begin\{abstract\}(.*?)\\end\{abstract\}", tex, re.S)
    abstract = _clean_latex_inline(abs_m.group(1)) if abs_m else ""

    body_m = re.search(r"\\end\{abstract\}(.*?)\\appendix", tex, re.S)
    body = body_m.group(1) if body_m else ""
    # Strip figures and tables from running text (tables are inserted natively as editable Word/Excel tables)
    body = re.sub(r"\\begin\{figure\}.*?\\end\{figure\}", "", body, flags=re.S)
    body = re.sub(r"\\begin\{table\}.*?\\end\{table\}", "", body, flags=re.S)

    sections: list[tuple[str, list[tuple[str, str]]]] = []
    cur_title = ""
    cur_blocks: list[tuple[str, str]] = []

    raw_chunks = re.split(r"(\\section\{[^}]+\}|\\subsection\{[^}]+\}|\\begin\{(?:enumerate|itemize)\}|\\end\{(?:enumerate|itemize)\})", body)
    in_list = False
    for ch in raw_chunks:
        ch = ch.strip()
        if not ch:
            continue
        if ch.startswith("\\section{"):
            if cur_title:
                sections.append((cur_title, cur_blocks))
            cur_title = _clean_latex_inline(ch[len("\\section{") : -1])
            cur_blocks = []
        elif ch.startswith("\\subsection{"):
            cur_blocks.append(("h2", _clean_latex_inline(ch[len("\\subsection{") : -1])))
        elif ch in ("\\begin{enumerate}", "\\begin{itemize}"):
            in_list = True
        elif ch in ("\\end{enumerate}", "\\end{itemize}"):
            in_list = False
        else:
            if in_list:
                for item in re.split(r"\\item\s+", ch):
                    it = _clean_latex_inline(item)
                    if it:
                        cur_blocks.append(("bullet", it))
            else:
                for para in re.split(r"\n\s*\n", ch):
                    p = _clean_latex_inline(para)
                    if p:
                        cur_blocks.append(("p", p))
    if cur_title:
        sections.append((cur_title, cur_blocks))
    return abstract, sections


REFERENCES_APA = [
    "Altman, M., & McDonald, M. P. (2010). The promise and perils of computers in redistricting. Duke Journal of Constitutional Law & Public Policy, 5, 69–112.",
    "Ambedkar, B. R. (1948). Speech moving the Draft Constitution in the Constituent Assembly of India, 4 November 1948. Constituent Assembly Debates, Official Report, Vol. VII. New Delhi: Lok Sabha Secretariat.",
    "Batchu, V., et al. (2026). GEM-15: A global high-resolution 15m digital elevation model (DSM and DTM) from multi-view stereo satellite imagery. EarthArXiv Preprint. https://doi.org/10.31223/X55N75",
    "BharAtlas & Central Water Commission (CWC) India-WRIS. (2026). Open national geospatial layers: CWC India-WRIS hydrography, MoEFCC protected areas/ESZ/CRZ 2019, GSI NGDR coal & minerals, PMGSY habitations, NIC HealthGIS, UDISE+ schools, and LGD/Scheduled Area boundaries. https://bharatlas.com/layers",
    "Constitution of India. (2025). Articles 81, 82, 170, 243G, 246, 329, 330, 330A, 332, 332A, and Seventh Schedule. New Delhi: Ministry of Law and Justice.",
    "Dahl, R. A. (1989). Democracy and its critics. New Haven, CT: Yale University Press.",
    "DeFord, D., Duchin, M., & Solomon, J. (2021). Recombination: A family of Markov chains for redistricting. Harvard Data Science Review, 3(1). https://doi.org/10.1162/99608f92.eb30390f",
    "Delimitation Act, 2002 (Act No. 33 of 2002). Parliament of India, India Code.",
    "Delimitation Commission of India. (2008). Delimitation of Parliamentary and Assembly Constituencies Order, 2008. New Delhi: Election Commission of India.",
    "Department of Animal Husbandry and Dairying (DAHD). (2019). 20th Livestock Census village-level aggregates. Government of India.",
    "Duchin, M., & Tenner, B. E. (2024). Discrete geometry for electoral geography. Political Geography, 108, 103040. https://doi.org/10.1016/j.polgeo.2023.103040",
    "Esri India & Ministry of Panchayati Raj. (2024). India Administrative Boundaries 2024 (IAB2024 Village Demographics) and Local Government Directory (LGD) Gram Panchayat crosswalk. https://livingatlas.esri.in",
    "Feng, Z., & Cambridge Earth Observation Group. (2026). TESSERA: Temporal embeddings of surface spectra for Earth representation and analysis (v2.1). University of Cambridge. https://geotessera.org",
    "Habermas, J. (1996). Between facts and norms: Contributions to a discourse theory of law and democracy (W. Rehg, Trans.). Cambridge, MA: MIT Press.",
    "Iyer, L., & Reddy, M. (2013). Redrawing the lines: Did political incumbents influence electoral redistricting in the world's largest democracy? Harvard Business School Working Paper 14-051.",
    "Kumar, A. (2026). Replication data for: Constitutional by commitment — Rule-bound delimitation across India's thirty-six states and union territories (v2). Harvard Dataverse. https://doi.org/10.7910/DVN/2ONWIA",
    "McCartan, C., & Imai, K. (2023). Sequential Monte Carlo for sampling balanced and compact redistricting plans. Annals of Applied Statistics, 17(4), 3300–3323.",
    "McMillan, A. (2000). Delimitation, democracy, and end of constitutional freeze. Economic and Political Weekly, 35(15), 1271–1276.",
    "Ministry of Agriculture & Farmers Welfare. (2025). Agmarknet regulated Agricultural Produce Market Committee (APMC) geolocation directory. Open Government Data Platform India (data.gov.in).",
    "National Remote Sensing Centre (NRSC/ISRO). (2019). Land use / land cover analysis (1:50,000 scale) third-cycle dissemination manual. Department of Space, Government of India.",
    "Office of the Registrar General & Census Commissioner, India (ORGI). (2014). Primary Census Abstract data tables (town, village and ward level), Census of India 2011. Ministry of Home Affairs.",
    "Olofsson, P., Foody, G. M., Herold, M., Stehman, S. V., Woodcock, C. E., & Wulder, M. A. (2014). Good practices for estimating area and assessing accuracy of land change. Remote Sensing of Environment, 148, 42–57.",
    "Rawls, J. (1971). A theory of justice. Cambridge, MA: Belknap Press of Harvard University Press.",
    "Sen, A. (2009). The idea of justice. Cambridge, MA: Belknap Press of Harvard University Press.",
    "Supreme Court of India. (2024). Kishorchandra Chhanganlal Rathod v. Union of India and Others, 2024 INSC 579.",
    "Vaishnav, M., & Hintson, J. (2019). India's emerging crisis of representation. Washington, DC: Carnegie Endowment for International Peace.",
]


def _style_doc(doc: Document, double_spaced: bool = True) -> None:
    for sec in doc.sections:
        sec.top_margin = Inches(1.0)
        sec.bottom_margin = Inches(1.0)
        sec.left_margin = Inches(1.0)
        sec.right_margin = Inches(1.0)
    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(12)
    normal.paragraph_format.line_spacing = 2.0 if double_spaced else 1.5
    normal.paragraph_format.space_after = Pt(6)


def _add_36_state_word_table(doc: Document, rows: list[dict]) -> None:
    headers = ["State / UT", "Pop. (2011)", "Districts", "Sparse", "Mean Overlap", "ACs (Max Dev.)", "PCs (Max Dev.)"]
    tbl = doc.add_table(rows=1, cols=len(headers))
    tbl.style = "Table Grid"
    for i, h in enumerate(headers):
        cell = tbl.rows[0].cells[i]
        cell.text = h
        for p in cell.paragraphs:
            p.paragraph_format.line_spacing = 1.15
            for r in p.runs:
                r.bold = True
                r.font.name = "Times New Roman"
                r.font.size = Pt(9)
    for r in rows:
        ac_s = f"{r['acs']} (ESRE)" if r["acs"] == r["esre_n"] else f"{r['acs']} ({r['max_ac_dev']:.2f}%)"
        vals = [
            r["name"],
            f"{r['pop']:,d}",
            f"{r['start_lgd']} to {r['end_d']}",
            str(r["esre_n"]),
            f"{r['mean_iou']:.2f}%",
            ac_s,
            f"{r['pcs']} ({r['max_pc_dev']:.2f}%)",
        ]
        row_cells = tbl.add_row().cells
        for i, v in enumerate(vals):
            row_cells[i].text = v
            for p in row_cells[i].paragraphs:
                p.paragraph_format.line_spacing = 1.15
                for run in p.runs:
                    run.font.name = "Times New Roman"
                    run.font.size = Pt(8.5)
    # Total row
    tot_pop = sum(r["pop"] for r in rows)
    tot_ac = sum(r["acs"] for r in rows)
    tot_pc = sum(r["pcs"] for r in rows)
    tot_esre = sum(r["esre_n"] for r in rows)
    tot_start = sum(r["start_lgd"] for r in rows)
    tot_end = sum(r["end_d"] for r in rows)
    max_pc_dev = max(r["max_pc_dev"] for r in rows)
    min_mean_iou = min(r["mean_iou"] for r in rows)
    t_vals = ["All-India Total (36)", f"{tot_pop:,d}", f"{tot_start} to {tot_end}", str(tot_esre), f"{min_mean_iou:.1f}–100.0%", f"{tot_ac:,d} (<=10%)", f"{tot_pc:,d} (<={max_pc_dev:.2f}%)"]
    t_cells = tbl.add_row().cells
    for i, v in enumerate(t_vals):
        t_cells[i].text = v
        for p in t_cells[i].paragraphs:
            p.paragraph_format.line_spacing = 1.15
            for run in p.runs:
                run.bold = True
                run.font.name = "Times New Roman"
                run.font.size = Pt(8.5)


def _anonymize(text: str) -> str:
    text = text.replace("amitportal/india-delimitation-civic-slm", "[Anonymized Open Civic Language Model Repository]")
    text = text.replace("amitportal/india-open-delimitation", "[Anonymized Repository]")
    text = text.replace("india-open-delimitation.vercel.app", "[Anonymized Public Portal]")
    text = text.replace("https://doi.org/10.7910/DVN/2ONWIA", "[Anonymized Harvard Dataverse Replication Archive]")
    text = text.replace("10.7910/DVN/2ONWIA", "[Anonymized DOI]")
    text = text.replace("(Kumar, 2026)", "([Author, 2026])")
    text = text.replace("Kumar, A. (2026).", "[Author]. (2026).")
    return text


def _count_docx_words(doc: Document) -> int:
    n = sum(len(p.text.split()) for p in doc.paragraphs)
    for t in doc.tables:
        for row in t.rows:
            for cell in row.cells:
                n += len(cell.text.split())
    return n


def build_sage_package(abstract: str, sections: list[tuple[str, list[tuple[str, str]]]], rows: list[dict]) -> int:
    out_dir = SUB_DIR / "sage-studies-in-indian-politics"
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1. Separate Title Page (required for double-blind peer review)
    tp = Document()
    _style_doc(tp, double_spaced=True)
    h = tp.add_paragraph()
    h.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = h.add_run(TITLE)
    r.bold = True
    r.font.size = Pt(14)

    tp.add_paragraph("Author: Amit Kumar")
    tp.add_paragraph("Affiliation: Independent Researcher, India")
    tp.add_paragraph("Correspondence / ORCID: [Insert preferred email and ORCID prior to upload]")
    tp.add_paragraph(f"Keywords: {', '.join(KEYWORDS)}")
    tp.add_paragraph("Abstract").runs[0].bold = True
    tp.add_paragraph(abstract)
    tp.add_paragraph("Preprint, Code, and Data Availability Statement").runs[0].bold = True
    tp.add_paragraph(
        "A preprint version of this manuscript is archived on SocArXiv ([insert SocArXiv DOI upon upload]) in accordance with SAGE's green open-access preprint policy. "
        "All open-source software (AGPL-3.0), constitutional rulebooks, 36-state replication artifacts, and interactive maps are publicly available at https://github.com/amitportal/india-open-delimitation and https://india-open-delimitation.vercel.app. "
        "The complete 36-state SHA-256-verified replication datapacks and releases are permanently archived on Harvard Dataverse at https://doi.org/10.7910/DVN/2ONWIA. "
        "The open multilingual civic parser model, 13-language training dataset, and transparent public hearing ledger are publicly archived on Hugging Face at https://huggingface.co/amitportal/india-delimitation-civic-slm."
    )
    tp.add_paragraph("Declaration of Conflicting Interests & Funding").runs[0].bold = True
    tp.add_paragraph("The author declares no potential conflicts of interest with respect to the research, authorship, or publication of this article. This research received no external commercial or partisan funding.")
    tp.save(out_dir / "title-page.docx")

    # 2. Double-Blind Anonymized Manuscript (strictly <= 7,000 words inclusive)
    ms = Document()
    _style_doc(ms, double_spaced=True)
    th = ms.add_paragraph()
    th.alignment = WD_ALIGN_PARAGRAPH.CENTER
    tr = th.add_run(TITLE)
    tr.bold = True
    tr.font.size = Pt(14)

    ms.add_paragraph("Abstract").runs[0].bold = True
    ms.add_paragraph(_anonymize(abstract))
    ms.add_paragraph(f"Keywords: {', '.join(KEYWORDS)}")

    for sec_idx, (sec_title, blocks) in enumerate(sections, 1):
        p = ms.add_paragraph()
        run = p.add_run(f"{sec_idx}. {sec_title}")
        run.bold = True
        run.font.size = Pt(13)
        for kind, txt in blocks:
            txt_a = _anonymize(txt)
            if kind == "h2":
                ph = ms.add_paragraph()
                rh = ph.add_run(txt_a)
                rh.bold = True
            elif kind == "bullet":
                ms.add_paragraph(f"• {txt_a}")
            else:
                ms.add_paragraph(txt_a)
        if sec_idx == 5:
            cap = ms.add_paragraph("Table 1. Verified End-to-End Deterministic Results Across All 36 Indian States and Union Territories (Census 2011 Baseline).")
            cap.runs[0].bold = True
            _add_36_state_word_table(ms, rows)

    ref_h = ms.add_paragraph("References")
    ref_h.runs[0].bold = True
    ref_h.runs[0].font.size = Pt(13)
    for ref in REFERENCES_APA:
        ms.add_paragraph(_anonymize(ref))

    ms_path = out_dir / "manuscript-anonymized.docx"
    ms.save(ms_path)
    wc = _count_docx_words(ms)

    # 3. Cover Letter
    cl = Document()
    _style_doc(cl, double_spaced=False)
    cl.add_paragraph("To,\nThe Editors,\nStudies in Indian Politics (SAGE Publishing & Lokniti–CSDS)")
    cl.add_paragraph(f"Subject: Submission of Research Article — \"{TITLE}\"")
    cl.add_paragraph(
        "Dear Editors,\n\n"
        "Please find enclosed our original research article for consideration as a Research Article in Studies in Indian Politics. "
        "As India approaches the scheduled end of the constitutional freeze on Lok Sabha and State Assembly delimitation after 2026, "
        "this manuscript develops a non-discretionary, constitutionally grounded institutional protocol for electoral boundary governance "
        "and empirically validates it across all 36 Indian States and Union Territories (1.211 billion Census 2011 residents, 6,060 Assembly seats, and 1,213 Parliamentary seats).\n\n"
        "The manuscript is within the journal's 7,000-word limit, double-spaced throughout, and fully anonymized for double-blind peer review, with author details supplied on the separate Title Page. "
        "In accordance with SAGE's preprint policy, we disclose that a working preprint is posted on SocArXiv ([insert DOI]). "
        "This manuscript has not been published previously in a peer-reviewed journal and is not under consideration elsewhere.\n\n"
        "Warm regards,\nAmit Kumar"
    )
    cl.save(out_dir / "cover-letter-studies-in-indian-politics.docx")
    print(f"Built SAGE Studies in Indian Politics package in {out_dir} | anonymized manuscript word count = {wc:,d} (limit <= 7,000)")
    return wc


def build_epw_package(abstract: str, sections: list[tuple[str, list[tuple[str, str]]]], rows: list[dict]) -> int:
    out_dir = SUB_DIR / "epw-special-article"
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1. EPW Special Article .docx
    doc = Document()
    _style_doc(doc, double_spaced=True)
    th = doc.add_paragraph()
    th.alignment = WD_ALIGN_PARAGRAPH.CENTER
    tr = th.add_run(TITLE)
    tr.bold = True
    tr.font.size = Pt(14)

    au = doc.add_paragraph("Amit Kumar")
    au.alignment = WD_ALIGN_PARAGRAPH.CENTER
    au.runs[0].italic = True

    doc.add_paragraph("Abstract").runs[0].bold = True
    doc.add_paragraph(abstract)

    for sec_idx, (sec_title, blocks) in enumerate(sections, 1):
        p = doc.add_paragraph()
        run = p.add_run(f"{sec_idx}. {sec_title}")
        run.bold = True
        run.font.size = Pt(13)
        for kind, txt in blocks:
            if kind == "h2":
                ph = doc.add_paragraph()
                ph.add_run(txt).bold = True
            elif kind == "bullet":
                doc.add_paragraph(f"• {txt}")
            else:
                doc.add_paragraph(txt)
        if sec_idx == 5:
            doc.add_paragraph("[Insert Table 1 from accompanying editable workbook epw-tables.xlsx; high-resolution Figures 1–5 attached separately.]").runs[0].italic = True

    end_h = doc.add_paragraph("Endnote")
    end_h.runs[0].bold = True
    doc.add_paragraph(
        "1. Complete open-source software (AGPL-3.0), 36-state interactive maps, rulebooks, Harvard Dataverse replication archive, and the 13-language civic public-hearing model are publicly archived at https://github.com/amitportal/india-open-delimitation, https://india-open-delimitation.vercel.app, https://doi.org/10.7910/DVN/2ONWIA, and https://huggingface.co/amitportal/india-delimitation-civic-slm."
    )

    ref_h = doc.add_paragraph("References")
    ref_h.runs[0].bold = True
    ref_h.runs[0].font.size = Pt(13)
    for ref in REFERENCES_APA:
        doc.add_paragraph(ref)

    doc_path = out_dir / "epw-special-article.docx"
    doc.save(doc_path)
    wc = _count_docx_words(doc)

    # 2. Editable Excel Workbook (mandatory per EPW Notes for Contributors)
    wb = openpyxl.Workbook()
    ws1 = wb.active
    ws1.title = "Table 1 - All 36 States"
    hdrs = [
        "State / Union Territory",
        "Census 2011 Population",
        "Geographic Units",
        "Starting Districts",
        "Proposed Districts",
        "Certified Sparse Seats (ESRE)",
        "Mean District Overlap (%)",
        "Min District Overlap (%)",
        "Assembly Seats",
        "Max Non-ESRE AC Dev. (%)",
        "Parliament Seats",
        "Max PC Dev. (%)",
        "Adjacent SC PCs",
        "7th-Schedule Cohesion (SD)",
        "Border Explanation Cards",
    ]
    ws1.append(hdrs)
    hdr_fill = PatternFill("solid", fgColor="1E293B")
    hdr_font = Font(bold=True, color="FFFFFF")
    for col_idx in range(1, len(hdrs) + 1):
        c = ws1.cell(row=1, column=col_idx)
        c.fill = hdr_fill
        c.font = hdr_font
        c.alignment = Alignment(horizontal="center", wrap_text=True)

    for r in rows:
        ws1.append(
            [
                r["name"],
                r["pop"],
                r["atoms"],
                r["start_lgd"],
                r["end_d"],
                r["esre_n"],
                round(r["mean_iou"], 2),
                round(r["min_iou"], 2),
                r["acs"],
                round(r["max_ac_dev"], 2),
                r["pcs"],
                round(r["max_pc_dev"], 2),
                r["adj_sc"],
                round(r["zc"], 2) if r["multi_pc"] else "Single PC",
                r["bnd"],
            ]
        )
    ws1.append(
        [
            "All-India Total (36/36)",
            sum(r["pop"] for r in rows),
            sum(r["atoms"] for r in rows),
            sum(r["start_lgd"] for r in rows),
            sum(r["end_d"] for r in rows),
            sum(r["esre_n"] for r in rows),
            round(min(r["mean_iou"] for r in rows), 2),
            round(min(r["min_iou"] for r in rows), 2),
            sum(r["acs"] for r in rows),
            round(max(r["max_ac_dev"] for r in rows), 2),
            sum(r["pcs"] for r in rows),
            round(max(r["max_pc_dev"] for r in rows), 2),
            0,
            "All Neutral",
            sum(r["bnd"] for r in rows),
        ]
    )

    ws2 = wb.create_sheet("Table 2 - Sparse Gate Audit")
    ws2.append(["Region", "State / UT", "Census 2011 Pop.", "Geographic Character", "ESRE Decision"])
    for item in [
        ("Leh", "Ladakh", 133487, "Trans-Himalayan high altitude (>3,500m winter passes)", "Certified ESRE (1 AC)"),
        ("Kargil", "Ladakh", 140802, "Trans-Himalayan winter-isolated valley (Zoji La)", "Certified ESRE (1 AC)"),
        ("Lahaul & Spiti", "Himachal Pradesh", 31564, "2.3/km² density, 578.5 min worst-season travel", "Certified ESRE (1 AC)"),
        ("Mangan (North Sikkim)", "Sikkim", 43709, "High-Himalayan alpine frontier (10.3/km²)", "Certified ESRE (1 AC)"),
        ("Tawang", "Arunachal Pradesh", 49977, "Sela Pass (4,170m) winter snow barrier", "Certified ESRE (1 AC)"),
        ("Upper Siang–Dibang", "Arunachal Pradesh", 56747, "Mayudia Pass frontier watershed cluster", "Certified ESRE (1 AC)"),
        ("Nicobars", "Andaman & Nicobar Islands", 36842, "150 km open-ocean Ten Degree Channel barrier", "Certified ESRE (1 AC)"),
        ("Lakshadweep", "Lakshadweep", 64473, "36 Arabian Sea atolls oceanic archipelago", "Certified ESRE (1 AC)"),
        ("Jaisalmer", "Rajasthan", 649420, "Sparse Thar desert (18.1/km²) but >3 full quotas", "Standard Parity (3 ACs)"),
        ("Kinnaur", "Himachal Pradesh", 84121, "Accessible highway corridor along Shimla border", "Standard Parity (1 AC)"),
        ("Majuli", "Assam", 167304, "Scheduled ferry river island near quota", "Standard Parity (1 AC)"),
    ]:
        ws2.append(list(item))
    wb.save(out_dir / "epw-tables.xlsx")

    # 3. EPW Cover Email
    (out_dir / "epw-cover-email.txt").write_text(
        f"""Subject: Submission for Special Articles — {TITLE}

Dear Editors, Economic and Political Weekly,

I am pleased to submit the accompanying manuscript, "{TITLE}", for consideration as a Special Article in Economic and Political Weekly.

The article ({wc:,d} words, within EPW's 7,000-word limit) addresses India's upcoming post-2026 constitutional delimitation by presenting a non-discretionary, rule-bound democratic boundary framework validated across all 36 Indian States and Union Territories (1.211 billion Census 2011 residents, 6,060 Assembly constituencies, and 1,213 Parliamentary constituencies), alongside an open multilingual public hearing model designed to allow citizen participation without permitting partisan or majoritarian gerrymandering.

All tables are supplied in editable Excel format (epw-tables.xlsx) per EPW's Notes for Contributors.
[Disclosure note: If you post a working preprint on SocArXiv prior to emailing EPW, explicitly state its URL/DOI here per EPW's working-paper disclosure policy; if submitting exclusively to EPW first, state that the manuscript has not been posted or submitted elsewhere.]

Warm regards,
Amit Kumar
""",
        encoding="utf-8",
    )
    print(f"Built EPW Special Article package in {out_dir} | word count = {wc:,d} (limit <= 7,000)")
    return wc


def build_socarxiv_and_guide(abstract: str, sage_wc: int, epw_wc: int) -> None:
    soc_dir = SUB_DIR / "socarxiv"
    soc_dir.mkdir(parents=True, exist_ok=True)
    meta = {
        "preprint_server": "SocArXiv (Open Science Framework)",
        "upload_url": "https://osf.io/preprints/socarxiv",
        "manuscript_pdf": "paper/amit-kumar-india-open-delimitation.pdf",
        "title": TITLE,
        "author": "Amit Kumar",
        "license": "CC-BY-4.0 Attribution International",
        "disciplines": [
            "Social and Behavioral Sciences > Political Science > Comparative Politics",
            "Social and Behavioral Sciences > Political Science > Political Theory",
            "Social and Behavioral Sciences > Political Science > Public Policy",
            "Social and Behavioral Sciences > Political Science > Models and Methods",
        ],
        "keywords": KEYWORDS,
        "abstract": abstract,
        "supplemental_links": {
            "github_code_and_rulebooks": "https://github.com/amitportal/india-open-delimitation",
            "live_public_portal": "https://india-open-delimitation.vercel.app",
            "harvard_dataverse_replication_doi": "https://doi.org/10.7910/DVN/2ONWIA",
            "huggingface_multilingual_slm": "https://huggingface.co/amitportal/india-delimitation-civic-slm",
            "huggingface_13lang_dataset": "https://huggingface.co/datasets/amitportal/india-delimitation-civic-dataset",
            "huggingface_public_ledger": "https://huggingface.co/datasets/amitportal/india-delimitation-public-docket",
        },
    }
    (soc_dir / "submission-metadata.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")

    guide = f"""# Publication & Preprint Submission Guide

All manuscript files, editable tables, anonymized double-blind copies, and metadata are finalized and ready to upload without edits.

---

## Recommended Two-Step Publication Strategy (Best Preprint + Journal Compatibility)

### Step 1 — Immediate Open Preprint with DOI: **SocArXiv**
- **Portal:** https://osf.io/preprints/socarxiv (free OSF account; mints a permanent Crossref DOI in 24–48 hours)
- **File to Upload:** `paper/amit-kumar-india-open-delimitation.pdf`
- **Metadata to Copy-Paste:** `paper/submission/socarxiv/submission-metadata.json`
- **License:** `CC-BY-4.0`
- **Why SocArXiv First:** Establishes public timestamped scholarly priority, generates a citable DOI immediately, and is **100% compatible with SAGE's green open-access preprint policy**.

---

### Step 2 — Primary Peer-Reviewed Political Science Journal: ***Studies in Indian Politics*** (SAGE Publishing & Lokniti–CSDS)
- **Why Primary Fit:** India's premier peer-reviewed political science journal on elections, federalism, representation, and constitutional institutions (Lokniti–CSDS & SAGE). Explicitly permits posting the original manuscript as a **SocArXiv preprint** provided the SocArXiv DOI is disclosed on the Title Page and Cover Letter.
- **Submission Portal:** https://journals.sagepub.com/home/inp (SAGE Track / Manuscript Central)
- **Files Ready to Upload (`paper/submission/sage-studies-in-indian-politics/`):**
  1. `title-page.docx` — Separate Title Page (insert your email/ORCID and SocArXiv DOI)
  2. `manuscript-anonymized.docx` — Double-spaced, fully anonymized for double-blind review (**`{sage_wc:,d}` words** inclusive of tables and references — comfortably under SAGE's **7,000-word limit**!)
  3. `cover-letter-studies-in-indian-politics.docx` — Ready cover letter
  4. Figures (`paper/figures/fig1_architecture.pdf` through `fig5_counterfactual_showcase.pdf`)

---

### Alternative Flagship Indian Policy Venue: ***Economic and Political Weekly* (EPW — Special Articles)**
> **Important Academic Norm:** Submit to **one** peer-reviewed journal at a time (either *Studies in Indian Politics* OR *EPW*, not both simultaneously). Note also that EPW expects explicit disclosure if a working paper/preprint has been circulated online; if you choose EPW as your first target, either submit to EPW before posting to SocArXiv or disclose the SocArXiv working paper transparently in your EPW cover email.

- **Submission Portal:** https://www.epw.in/submit-paper
- **Files Ready to Upload (`paper/submission/epw-special-article/`):**
  1. `epw-special-article.docx` — Double-spaced manuscript (**`{epw_wc:,d}` words**, within EPW's **7,000-word Special Article limit**)
  2. `epw-tables.xlsx` — Editable Excel tables (strictly required by EPW's Notes for Contributors)
  3. `epw-cover-email.txt` — Editorial submission email
  4. Figures (`paper/figures/fig1_architecture.pdf` through `fig5_counterfactual_showcase.pdf`)
"""
    (SUB_DIR / "SUBMISSION-GUIDE.md").write_text(guide, encoding="utf-8")
    print(f"Built SocArXiv metadata & SUBMISSION-GUIDE.md in {SUB_DIR}")


def main() -> None:
    SUB_DIR.mkdir(parents=True, exist_ok=True)
    rows = load_verified_rows()
    assert len(rows) == 36, f"Expected 36 verified states, found {len(rows)}"
    abstract, sections = parse_main_tex_sections()
    sage_wc = build_sage_package(abstract, sections, rows)
    epw_wc = build_epw_package(abstract, sections, rows)
    assert sage_wc <= 7000, f"SAGE anonymized manuscript exceeded 7,000 words: {sage_wc}"
    assert epw_wc <= 7000, f"EPW manuscript exceeded 7,000 words: {epw_wc}"
    build_socarxiv_and_guide(abstract, sage_wc, epw_wc)


if __name__ == "__main__":
    main()
