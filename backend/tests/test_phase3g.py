from backend.ai.matching import RankItem


def test_null_optional_text_fields_are_accepted():
    # Found in a live run: the model returned null for limitations/mutualValue when it had nothing to add.
    r = RankItem(ref="c1", score=80, evidence=None, explanation="x", mutualValue=None, limitations=None)
    assert r.limitations == "" and r.mutualValue == "" and r.evidence == []
