"""The architecture documentation (docs/architecture, arc42) must not drift from the code: every section exists, every link works, every diagram is a kind we use, and every source path
written in code font points at a file that is still there. When this fails, the message names the sentence to fix."""
import os
import re

import pytest

pytestmark = [pytest.mark.unit, pytest.mark.regression]

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DOCS = os.path.join(ROOT, "docs", "architecture")
SECTIONS = ["01-introduction-and-goals", "02-constraints", "03-context-and-scope", "04-solution-strategy", "05-building-blocks", "06-runtime-view",
            "07-deployment-view", "08-crosscutting-concepts", "09-decisions", "10-quality-requirements", "11-risks-and-debt", "12-glossary"]
DIAGRAMS = ("flowchart", "sequenceDiagram", "mindmap", "stateDiagram-v2", "classDiagram", "erDiagram")
PATH_ROOTS = ("src/", "src-tauri/", "analysis/", "scripts/", "e2e/", "docs/", ".github/", "public/")


def read(name):
    with open(os.path.join(DOCS, name), encoding="utf-8") as f:
        return f.read()


def all_files():
    return ["README.md"] + [s + ".md" for s in SECTIONS]


def test_the_index_and_all_twelve_sections_exist_and_start_with_their_number():
    for i, s in enumerate(SECTIONS, 1):
        text = read(s + ".md")
        assert re.match(rf"# {i}\. ", text), f"{s}.md should start with '# {i}. <title>'"
    assert "arc42" in read("README.md")


def test_the_index_links_every_section():
    idx = read("README.md")
    for s in SECTIONS:
        assert f"({s}.md)" in idx, f"README.md does not link {s}.md"


def test_every_relative_link_points_at_a_file_that_exists():
    bad = []
    for name in all_files():
        text = read(name)
        for target in re.findall(r"\]\(([^)\s]+)\)", text):
            if re.match(r"^(https?:|mailto:|#)", target):
                continue
            path = os.path.normpath(os.path.join(DOCS, target.split("#")[0]))
            if not os.path.exists(path):
                bad.append(f"{name}: ({target})")
    assert not bad, "broken links:\n  " + "\n  ".join(bad)


def test_every_diagram_is_a_kind_we_draw():
    for name in all_files():
        for block in re.findall(r"```mermaid\n(.*?)```", read(name), re.S):
            first = block.strip().splitlines()[0].split()[0]
            assert first in DIAGRAMS, f"{name}: unknown diagram kind '{first}'"
            if first == "sequenceDiagram":
                assert "participant" in block and "->>" in block, f"{name}: a sequence diagram with no participants or messages"
            if first == "flowchart":
                assert block.count("[") == block.count("]") and block.count("(") == block.count(")"), f"{name}: unbalanced brackets in a flowchart"


def test_the_runtime_and_deployment_sections_have_diagrams():
    assert read("06-runtime-view.md").count("```mermaid") >= 5
    assert "```mermaid" in read("07-deployment-view.md")
    assert "```mermaid" in read("03-context-and-scope.md")
    assert "```mermaid" in read("05-building-blocks.md")


MADE_ON_EACH_MACHINE = {"analysis/.venv"}      # the development Python: described in the docs, never in the repository


def test_every_source_path_in_code_font_still_exists():
    bad = []
    for name in all_files():
        text = re.sub(r"```.*?```", "", read(name), flags=re.S)             # prose only: code blocks show example commands
        for token in re.findall(r"`([^`\n]+)`", text):
            t = token.strip()
            if t.rstrip("/") in MADE_ON_EACH_MACHINE or not t.startswith(PATH_ROOTS) or any(c in t for c in "*<>{} ") or "..." in t:
                continue
            if not os.path.exists(os.path.join(ROOT, t.rstrip("/"))):
                bad.append(f"{name}: `{t}`")
    assert not bad, "paths that no longer exist (fix the sentence or the path):\n  " + "\n  ".join(bad)


def test_the_decisions_have_status_and_the_risks_name_their_next_step():
    d = read("09-decisions.md")
    assert d.count("**Status:**") >= 10
    r = read("11-risks-and-debt.md")
    assert re.search(r"\| R3 \|", r) and "confirmation token" in r


def test_the_architecture_and_the_security_review_agree_on_the_spend_gate():
    sec = open(os.path.join(ROOT, "docs", "SECURITY_REVIEW.md"), encoding="utf-8").read()
    assert "S-01" in sec and "UI-only" in sec or "only by the screens" in sec
    assert "R3" in read("04-solution-strategy.md")
    s01 = next(l for l in sec.splitlines() if l.startswith("| **S-01**"))
    assert "**fixed**" in s01 and "confirm_spend" in s01 and "confirm_spend" in read("11-risks-and-debt.md")
