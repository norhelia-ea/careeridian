from backend.ai.matching import RankItem


def test_null_optional_text_fields_are_accepted():
    # Found in a live run: the model returned null for limitations/mutualValue when it had nothing to add.
    r = RankItem(ref="c1", score=80, evidence=None, explanation="x", mutualValue=None, limitations=None)
    assert r.limitations == "" and r.mutualValue == "" and r.evidence == []


def test_spanish_classifications_map_to_the_closed_vocabulary():
    from backend.ai_routes import map_field
    assert map_field("Servicios financieros / Inversiones") == "Finance"
    assert map_field("Gestión de riesgos y cumplimiento") == "Finance"
    assert map_field("Salud y análisis clínico") == "Healthcare"
    assert map_field("Educación superior") == "Education"
    assert map_field("zzz") == "Other industries"
