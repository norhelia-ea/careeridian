"""Test isolation: no test may ever pick up a real API key, a real .env or the owner's database."""
import pytest


@pytest.fixture(autouse=True)
def _no_real_ai(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setenv("CAREERIDIAN_LOAD_DOTENV", "0")
    from backend.ai import service
    service.set_service(service.AIService())  # fresh service per test (no provider injected)
    yield
    service.set_service(service.AIService())
