"""Read a money or points cell the way sites show it."""


def number(shown):
    """'$1,250.50' as 1250.5; None for an empty cell. Anything else stops the load: the column has moved."""
    digits = (shown or "").replace("$", "").replace(",", "")
    return float(digits) if digits else None


def amount(shown):
    """The same, but None for words: for columns where a site also writes prizes or dashes."""
    digits = (shown or "").replace("$", "").replace(",", "").strip()
    return float(digits) if digits.replace(".", "", 1).isdigit() else None
