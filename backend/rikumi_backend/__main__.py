"""Entry point: `python -m rikumi_backend` starts the FastAPI server."""
from __future__ import annotations

import uvicorn

from .config import config


def main() -> None:
    uvicorn.run(
        "rikumi_backend.api:app",
        host=config.host,
        port=config.port,
        log_level="info",
        reload=False,
    )


if __name__ == "__main__":
    main()
