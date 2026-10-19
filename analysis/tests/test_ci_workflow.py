"""The build workflow is a file GitHub reads and refuses whole if one line is not valid YAML (an unquoted step name with ': ' in it was enough). Nothing else notices until a push, so check it here."""
import os

import pytest
import yaml

pytestmark = [pytest.mark.unit, pytest.mark.regression]

WORKFLOW = os.path.join(os.path.dirname(__file__), "..", "..", ".github", "workflows", "build.yml")


@pytest.fixture(scope="module")
def wf():
    with open(WORKFLOW, encoding="utf-8") as f:
        return yaml.safe_load(f)


def test_the_workflow_is_valid_yaml_with_the_jobs_the_project_relies_on(wf):
    assert {"checks", "browser", "engine", "installers"} <= set(wf["jobs"])


def test_every_job_has_a_runner_and_steps_and_every_step_does_something(wf):
    for name, job in wf["jobs"].items():
        assert job.get("runs-on"), name
        assert job.get("steps"), name
        for s in job["steps"]:
            assert any(k in s for k in ("run", "uses")), (name, s.get("name"))


def test_the_checks_job_runs_the_type_check_the_unit_and_component_tests_clippy_and_the_audit(wf):
    runs = " ".join(s.get("run", "") for s in wf["jobs"]["checks"]["steps"])
    for needle in ("tsc --noEmit", "vitest run", "cargo clippy", "cargo test", "npm audit", "cargo audit"):
        assert needle in runs, needle


def test_the_browser_job_runs_the_playwright_tests_and_keeps_the_report_when_they_fail(wf):
    steps = wf["jobs"]["browser"]["steps"]
    assert any("playwright install" in s.get("run", "") for s in steps)
    assert any(s.get("run", "").strip() == "npx playwright test" for s in steps)
    upload = [s for s in steps if str(s.get("uses", "")).startswith("actions/upload-artifact")]
    assert upload and upload[0].get("if") == "failure()"


def test_nothing_in_the_workflow_prints_a_secret_by_echoing_it(wf):
    text = open(WORKFLOW, encoding="utf-8").read()
    assert "echo ${{ secrets." not in text and 'echo "${{ secrets.' not in text


def test_a_weekly_audit_and_dependency_updates_exist_so_new_advisories_are_seen_without_a_push():
    root = os.path.join(os.path.dirname(__file__), "..", "..", ".github")
    with open(os.path.join(root, "workflows", "weekly-audit.yml"), encoding="utf-8") as f:
        weekly = yaml.safe_load(f)
    assert "schedule" in weekly[True]                      # YAML reads the key on as the boolean True
    text = open(os.path.join(root, "workflows", "weekly-audit.yml"), encoding="utf-8").read()
    for needle in ("npm audit", "cargo audit", "pip_audit", "bandit"):
        assert needle in text, needle
    with open(os.path.join(root, "dependabot.yml"), encoding="utf-8") as f:
        assert {u["package-ecosystem"] for u in yaml.safe_load(f)["updates"]} >= {"npm", "cargo", "pip"}
