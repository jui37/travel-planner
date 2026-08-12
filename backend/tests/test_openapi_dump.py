import json

from scripts.dump_openapi import render


def test_render_is_reproducible() -> None:
    """同樣的 API 必須產出逐字元相同的字串，否則 CI 的漂移檢查會誤報。"""
    assert render() == render()


def test_render_is_sorted_and_ends_with_newline() -> None:
    text = render()
    assert text.endswith("\n")
    schema = json.loads(text)
    assert list(schema.keys()) == sorted(schema.keys())
    assert "/api/trips" in schema["paths"]
