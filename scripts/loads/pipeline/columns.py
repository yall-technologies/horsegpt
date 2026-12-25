"""Match a table's titles to our own names, so a site that changes its columns stops instead of loading
wrong."""

import collections


def named(titles, known):
    """Our name for each title, in order (None: a column we leave out). A title we don't know stops the table, and so
    do two that mean the same: with both "Name" and "Rider" there, one of them holds something else."""
    if unknown := [title for title in titles if title not in known]:
        raise ValueError(f"columns we don't know: {', '.join(unknown)}")
    names = [known[title] for title in titles]
    if twice := [name for name, n in collections.Counter(filter(None, names)).items() if n > 1]:
        raise ValueError(f"two columns for {', '.join(twice)}: {', '.join(titles)}")
    return names


def record(names, cells, strict):
    """One row as {our name: cell or None}."""
    return {name: cell or None for name, cell in zip(names, cells, strict=strict) if name}
