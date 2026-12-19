"""Load a module from the pipeline folder beside this one (scripts/loaders/pipeline), such as its psql helper."""

import importlib
import os
import sys

PIPELINE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "pipeline")


def pipeline_module(name):
    if PIPELINE not in sys.path:
        sys.path.insert(0, PIPELINE)
    return importlib.import_module(name)
