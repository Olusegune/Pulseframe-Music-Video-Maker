"""STAB-08: a copy of a project folder never sends the renders that were waiting in the original."""
import shutil

from pulseframe_analysis.render import Store


def _queued(d):
    d.mkdir()
    s = Store(str(d))
    s.jobs.append({"id": "j1", "state": "queued", "provider": "fal", "updated": 1})
    s.save()


def _claim(d):
    s = Store(str(d))
    job = s.jobs[0]
    return s.claim(job), Store(str(d)).jobs[0]


def test_the_original_folder_still_sends(tmp_path):
    _queued(tmp_path / "film")
    assert _claim(tmp_path / "film")[0] is True


def test_a_copy_does_not_send_and_says_why(tmp_path):
    _queued(tmp_path / "film")
    shutil.copytree(tmp_path / "film", tmp_path / "film copy")
    sent, job = _claim(tmp_path / "film copy")
    assert sent is False and job["state"] == "dismissed" and "copied or moved" in job["error"]
    assert Store(str(tmp_path / "film")).jobs[0]["state"] == "queued"


def test_the_same_folder_on_another_computer_does_not_send(tmp_path, monkeypatch):
    _queued(tmp_path / "film")
    monkeypatch.setattr("platform.node", lambda: "another-computer")
    assert _claim(tmp_path / "film")[0] is False


def test_asking_again_in_the_copy_sends_from_the_copy(tmp_path):
    _queued(tmp_path / "film")
    shutil.copytree(tmp_path / "film", tmp_path / "copy")
    _claim(tmp_path / "copy")
    s = Store(str(tmp_path / "copy"))
    s.update(s.jobs[0], state="queued", error=None)
    assert _claim(tmp_path / "copy")[0] is True


def test_a_render_queued_by_an_older_version_is_still_sent(tmp_path):
    d = tmp_path / "old"
    d.mkdir()
    (d / "jobs.json").write_text('{"jobs": [{"id": "j1", "state": "queued", "provider": "fal"}]}')
    assert _claim(d)[0] is True
