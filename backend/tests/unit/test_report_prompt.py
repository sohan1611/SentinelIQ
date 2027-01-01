from unittest.mock import AsyncMock

from app.core.ai import report_generator
from app.models.analysis_result import AnalysisResult
from app.models.company import Company


async def test_report_prompt_requests_markdown_bullets_for_key_concerns(monkeypatch):
    generate_content = AsyncMock(return_value="## Key Concerns\n- First concern\n- Second concern")
    monkeypatch.setattr(report_generator, "generate_content", generate_content)

    await report_generator.ReportGenerator().generate_report(
        Company(name="Acme", ticker="ACME"), AnalysisResult(integrity_score=90), [], [],
    )

    prompt = generate_content.await_args.args[0]
    assert 'Key Concerns must be a standard Markdown bullet list, with each concern on its own line starting with "- ".' in prompt
