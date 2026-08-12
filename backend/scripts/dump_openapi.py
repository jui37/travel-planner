"""把 FastAPI 的 OpenAPI schema 寫成檔案，供前端 codegen 使用。

執行：cd backend && uv run python -m scripts.dump_openapi

產出必須可重現——同樣的 API 一定產出逐字元相同的檔案，
否則 CI 的契約漂移檢查會在無關的 PR 上誤報。
"""

import json
from pathlib import Path

from app.main import app

OUTPUT = Path(__file__).resolve().parent.parent / "openapi.json"


def render() -> str:
    return json.dumps(app.openapi(), indent=2, sort_keys=True, ensure_ascii=False) + "\n"


def main() -> None:
    OUTPUT.write_text(render(), encoding="utf-8")
    print(f"寫入 {OUTPUT}")


if __name__ == "__main__":
    main()
