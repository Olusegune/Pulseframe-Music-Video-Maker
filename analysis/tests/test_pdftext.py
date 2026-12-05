from pulseframe_analysis.pdftext import pdf_text


class Page:
    def __init__(self, plain, layout):
        self.plain, self.layout = plain, layout

    def extract_text(self, extraction_mode="plain"):
        return self.layout if extraction_mode == "layout" else self.plain


def test_a_pdf_stored_one_word_per_line_is_read_by_position():
    words = ("SCENE 1 THE LAST LIGHT " * 8).split()
    page = Page("\n \n".join(words), "   SCENE 1   THE LAST LIGHT\n\n   A faint star hangs.")
    assert pdf_text("x.pdf", [page]).splitlines() == ["SCENE 1 THE LAST LIGHT", "", "A faint star hangs."]


def test_a_normal_pdf_is_left_as_it_is():
    plain = "\n".join(["INT. ROOM - NIGHT", "She waits by the window."] * 20)
    assert pdf_text("x.pdf", [Page(plain, "something else")]) == plain
