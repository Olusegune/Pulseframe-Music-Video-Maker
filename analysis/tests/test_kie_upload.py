"""What a file is called at Kie: Happy Wan could not fetch links with spaces, and same-named files replaced each other."""
from pulseframe_analysis import render as R


def test_the_link_has_no_spaces_and_two_files_of_one_name_stay_apart(tmp_path, monkeypatch):
    sent = []

    class Ok:
        status_code = 200

        def json(self):
            return {"data": {"downloadUrl": "https://x/" + sent[-1]}}

    monkeypatch.setattr(R.requests, "post", lambda url, **kw: sent.append(kw["json"]["fileName"]) or Ok())
    monkeypatch.setattr(R, "_raise", lambda r: None)
    p = R.Kie.__new__(R.Kie)
    p.h = {}
    for folder, body in (("a", b"one"), ("b", b"two")):
        (tmp_path / folder).mkdir()
        f = tmp_path / folder / "Amara Character Sheet.MP4"
        f.write_bytes(body)
        p.upload(str(f))
    assert sent[0] != sent[1]
    assert all(" " not in n and n.startswith("Amara_Character_Sheet_") and n.endswith(".mp4") for n in sent)
