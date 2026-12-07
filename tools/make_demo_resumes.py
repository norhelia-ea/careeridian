"""Writes SYNTHETIC resumes (fictional people, fictional employers) for demos and recordings. No real personal data.
Usage: python3 -m tools.make_demo_resumes [out_dir]    (default: /tmp/careeridian_demo_resumes)
Files: Alex_Rivera_Test_professional.pdf, Mei_Test_student.pdf, Sam_Test_career_changer.docx, scanned_unreadable.pdf (fails cleanly before any AI call)."""
import sys
from pathlib import Path
from backend.tests.synthetic_resumes import SCENARIOS, UAT2, blank_pdf, make_docx, make_pdf

out = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/careeridian_demo_resumes"); out.mkdir(parents=True, exist_ok=True)
(out / "Alex_Rivera_Test_professional.pdf").write_bytes(make_pdf(SCENARIOS["finance_pro"][1]))
(out / "Mei_Test_student.pdf").write_bytes(make_pdf(SCENARIOS["intl_student"][1]))
(out / "Sam_Test_career_changer.docx").write_bytes(make_docx(SCENARIOS["transition_student"][1]))
(out / "Mara_Test_uat2_student.pdf").write_bytes(make_pdf(UAT2[1]))
(out / "scanned_unreadable.pdf").write_bytes(blank_pdf())
print("Written to", out)
for p in sorted(out.iterdir()): print(" ", p.name)
