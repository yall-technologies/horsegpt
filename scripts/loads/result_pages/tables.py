"""The tables of a web page as rows of plain text."""

from html.parser import HTMLParser


class Tables(HTMLParser):
    """Every table of a page as rows of plain text. A table inside a cell is read on its own."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables, self.open, self.cell = [], [], None

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self.open.append([])
            self.tables.append(self.open[-1])
        elif tag == "tr" and self.open:
            self.open[-1].append([])
        elif tag in ("td", "th") and self.open and self.open[-1]:
            self.cell = []
        elif tag == "br" and self.cell is not None:
            self.cell.append(" ")

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.open[-1][-1].append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "table" and self.open:
            self.open.pop()

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)


def tables(page):
    """The page's tables without their empty rows."""
    reader = Tables()
    reader.feed(page)
    return [[row for row in table if any(row)] for table in reader.tables]
