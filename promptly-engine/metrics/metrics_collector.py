import time
from contextlib import contextmanager


class MetricsCollector:
    def __init__(self):
        self.processing_time_ms = 0.0

    @contextmanager
    def track(self):
        start = time.perf_counter()
        yield
        end = time.perf_counter()
        self.processing_time_ms += (end - start) * 1000

