"""Builds scenarios.json. Relevance labels are PROVISIONAL, written from the synthetic profile text BEFORE any live AI run, and have not been
reviewed by an independent human. They are evaluation labels only and are never matching inputs.
Scale: 3 strong direct fit, 2 clear partial/complementary fit, 1 weak/incidental, 0 not relevant. 'Relevant' for P@5/R@5 means >= 2.
Unlisted candidates are treated as 0 (pooled judgments; see METHODOLOGY.md). Availability is NOT part of relevance: it is evaluated separately."""
import json, pathlib
S2P, P2S = "student_to_professional", "professional_to_student"
sc = []
def add(sid, cat, direction, q, why, js, note=""):
    sc.append({"scenario_id": sid, "category": cat, "direction": direction, "query_id": q, "rationale": why, "note": note, "judgments_status": "provisional",
               "judgments": [{"candidate_id": c, "relevance": r, "evidence": e} for c, r, e in js]})
add("E01", "direct_professional_alignment", S2P, "s-mei", "Wants attribution/marketing measurement; one professional lists exactly that.", [
    ("p-lucia", 3, "can_help: 'Attribution and measurement', 'Marketing analytics'; field Marketing; student interests Marketing"),
    ("p-olivia-bennett", 2, "can_help: 'Acquisition economics', 'Growth experiments' (measurement of marketing spend)"),
    ("p-aisha-robinson", 2, "Marketing; can_help 'Customer research', 'Survey design' (measurement adjacent)"),
    ("p-james-mitchell", 1, "Marketing strategy, brand: shares field but not measurement"),
    ("p-david", 1, "A/B testing is measurement but in product, not marketing"),
    ("p-marcus-reed", 0, "Venture capital: no marketing or measurement content")])
add("E02", "semantic_alignment_different_wording", S2P, "s-valentina-cruz", "'Incremental sales from paid media' never appears in profiles; matches 'attribution', 'acquisition economics', 'experiments' semantically.", [
    ("p-lucia", 3, "'Attribution and measurement' is the same problem in different words"),
    ("p-olivia-bennett", 3, "'Acquisition economics', 'Conversion optimization', 'Growth experiments' = paid-media effectiveness"),
    ("p-david", 2, "'A/B testing' is the incrementality method"),
    ("p-aisha-robinson", 1, "Customer research, not sales measurement"),
    ("p-rahul", 0, "Consulting recruiting: unrelated"), ("p-andres", 0, "Compliance careers: unrelated")])
add("E03", "career_transition", S2P, "s-diego-vargas", "Finance/accounting background moving into dashboards: wants people who made the same move.", [
    ("p-javier", 3, "'Power BI', 'Careers in BI'; transition_from Finance; bio 'moved from finance into business intelligence'"),
    ("p-sarah", 3, "transition_from Finance; can_help 'Industry transitions', 'Business Intelligence'"),
    ("p-carolina", 2, "transition_from Finance; 'Moving from risk to analytics' (analytics, not dashboards)"),
    ("p-emily", 1, "Analyst job help, healthcare; no finance transition"),
    ("p-rahul", 0, "Consulting recruiting"), ("p-marcus-reed", 0, "Venture capital")])
add("E04", "complementary_expertise", S2P, "s-oliver-wilson", "Software developer wants to move into data engineering; the useful mentor has the complementary path.", [
    ("p-priya", 3, "can_help 'Data engineering', 'Moving from software to data'; industry Cloud Software"),
    ("p-wei", 2, "'Python for data science', Technology field; ML rather than data engineering"),
    ("p-david", 1, "Technology/analytics but product analytics focus"),
    ("p-sarah", 1, "Analytics careers; not engineering"),
    ("p-lucia", 0, "Marketing analytics"), ("p-andres", 0, "Compliance")])
add("E05", "similar_industry_incompatible_objectives", S2P, "s-chloe-martin", "Both banking-type professionals share the 'Finance' label, but the student wants venture investing.", [
    ("p-marcus-reed", 3, "'Startup fundraising', 'Investment diligence'; Venture Capital"),
    ("p-tom", 2, "Founder: 'Entrepreneurship'; the fundraising side of early-stage companies"),
    ("p-sarah", 1, "FinTech data analyst: finance-adjacent only"),
    ("p-carolina", 0, "Same Finance label (banking, credit risk) but objective is not venture"),
    ("p-andres", 0, "Same Finance label (banking compliance) but objective is not venture"),
    ("p-lucia", 0, "Marketing analytics")], "Tests that shared category/industry alone is not treated as relevance.")
add("E06", "preferred_language_compatibility", S2P, "s-hana-lee", "Prefers Korean (prefer_same_language true) and wants customer-retention experiments.", [
    ("p-david", 3, "Speaks Korean; can_help 'A/B testing', 'Product analytics' (retention experiments)"),
    ("p-daniel-park", 2, "Speaks Korean; 'Customer discovery', 'Product positioning'"),
    ("p-olivia-bennett", 2, "'Growth experiments' fits the topic but English only"),
    ("p-lucia", 1, "Marketing analytics; no Korean"), ("p-aisha-robinson", 1, "Customer research; no Korean"),
    ("p-wei", 0, "ML roles: off topic and no Korean")])
add("E07", "preferred_language_unavailable_for_topic", S2P, "s-gabriela-lima", "Prefers Portuguese but the Portuguese speakers are not startup people; tests over-weighting language.", [
    ("p-tom", 3, "'Entrepreneurship', 'AI products'; founder (English/Spanish)"),
    ("p-marcus-reed", 2, "'Startup fundraising': the stated topic 'validate a startup idea before fundraising'"),
    ("p-lucia", 1, "Speaks Portuguese; marketing, not startups"),
    ("p-gabriel-santos", 1, "Speaks Portuguese; ESG consulting, not startups"),
    ("p-andres", 0, "Compliance"), ("p-emily", 0, "Healthcare analytics")],
    "NOTE: every synthetic profile speaks English, so a literal 'no shared language' case cannot occur in this population. This scenario is the closest honest variant (preferred language not offered by on-topic professionals). A true no-shared-language case needs a new synthetic profile.")
add("E08", "availability_conflict", S2P, "s-ananya-sharma", "Only Sun/Sat evenings; all professionals are weekday-only. Topical relevance is judged separately from bookability.", [
    ("p-wei", 3, "'Machine learning roles', 'Data science interviews': model explanation fits"),
    ("p-david", 2, "'Product analytics'; communicates metrics to stakeholders"),
    ("p-sarah", 2, "'Analytics careers', 'Business Intelligence' (communicating results)"),
    ("p-priya", 1, "Data engineering"), ("p-rahul", 1, "Business analyst roles"), ("p-andres", 0, "Compliance")],
    "Bookability is computed from availability_days (no student/professional day overlap) and reported as a separate metric.")
add("E09", "broad_ambiguous_goals", S2P, "s-alex-morgan", "Applied math, 'explore career paths', explicitly wants non-business scientific work; little to anchor on.", [
    ("p-wei", 2, "ML/data science uses applied math"), ("p-emily", 2, "Healthcare analytics: closest to scientific research"),
    ("p-nadia-hassan", 1, "Impact evaluation uses quantitative models outside business"), ("p-sarah", 1, "Analytics careers: generic"),
    ("p-tom", 0, "Founder/startups"), ("p-james-mitchell", 0, "Brand marketing")])
add("E10", "sparse_profile_information", S2P, "s-ethan-brooks", "Only one interest, one sentence of need, 'Academic projects' as background.", [
    ("p-emily", 3, "'First analyst job', 'SQL and Python'"), ("p-david", 2, "'Analytics interviews'"), ("p-sarah", 2, "'Analytics careers' for early-career analysts"),
    ("p-wei", 1, "'Data science interviews' (not SQL analyst)"), ("p-rahul", 1, "'Business analyst roles'"), ("p-lucia", 0, "Marketing analytics")])
add("E11", "ai_marketing_consumer_insights", S2P, "s-sofia-bennett", "Generative AI for customer segmentation and positioning.", [
    ("p-james-mitchell", 3, "'AI adoption', 'Brand positioning'; specialties AI Marketing, Consumer Insights"),
    ("p-aisha-robinson", 3, "'Segmentation', 'Customer research'; specialty Customer Segmentation"),
    ("p-daniel-park", 2, "'Product positioning', 'Go-to-market strategy'"),
    ("p-lucia", 2, "Marketing analytics; consumer insights specialty"),
    ("p-elena-rossi", 1, "Global brand strategy; positioning but not AI/segmentation"), ("p-tom", 1, "'AI products' but not marketing")])
add("E12", "ai_marketing_consumer_insights", P2S, "p-james-mitchell", "Professional side of the same theme: which students want brand/consumer/AI-marketing conversations.", [
    ("s-sofia-bennett", 3, "wants_to_learn: generative AI for segmentation and positioning"),
    ("s-lucas-moreau", 2, "'qualitative interviews inform brand positioning'"), ("s-camila-torres", 2, "'global brands adapt messaging'"),
    ("s-daniel-rivera", 2, "'which customer segments to prioritize'"), ("s-valentina-cruz", 1, "Paid media measurement: marketing but not brand/AI"),
    ("s-josephine-miller", 0, "Hospital dashboards")])
add("E13", "international_career_exploration", S2P, "s-emma-laurent", "International advisory roles, French preferred (same-language true).", [
    ("p-gabriel-santos", 2, "Advisory/consulting; ESG; Portuguese/Spanish (no French)"), ("p-rahul", 2, "'Consulting recruiting', 'Case interviews'"),
    ("p-elena-rossi", 2, "Speaks French; global brand strategy: international, not advisory"), ("p-nadia-hassan", 2, "Speaks French; international development career"),
    ("p-lucia", 2, "'Building an international career'"), ("p-tom", 1, "'Networking as an international founder'")])
add("E14", "international_career_exploration", P2S, "p-nadia-hassan", "International development professional: students exploring development and policy careers.", [
    ("s-ana-martins", 3, "International Development; monitoring frameworks"), ("s-leila-haddad", 3, "Public policy; development outcomes; speaks Arabic and French"),
    ("s-natalia-petrova", 3, "'evaluate the impact of public programs'"), ("s-zain-ahmed", 1, "Cross-border regulatory careers: international but finance"),
    ("s-emma-laurent", 1, "International advisory roles; speaks French"), ("s-alex-morgan", 0, "Math outside business")])
add("E15", "career_transitions", P2S, "p-carolina", "Risk-to-analytics transition mentor (Spanish, English): students from finance moving to data.", [
    ("s-alejandro-ruiz", 3, "ML in credit risk; Spanish preferred; finance background"), ("s-rafael-costa", 2, "Economic forecasts and credit risk decisions"),
    ("s-mateo", 2, "Finance vs analytics roles; Spanish same-language"), ("s-isabella-chen", 2, "Financial reporting to predictive decisions"),
    ("s-diego-vargas", 2, "Accounting into dashboards; Spanish"), ("s-valentina-cruz", 0, "Paid media")])
add("E16", "direct_professional_alignment", P2S, "p-rahul", "Consulting recruiting and case interviews.", [
    ("s-nicolas-silva", 3, "'structure case interviews and move into consulting'"), ("s-arjun", 3, "'get ready for consulting recruiting in the U.S.'"),
    ("s-benjamin-clark", 2, "MBA Strategy; market entry decisions"), ("s-emma-laurent", 2, "International advisory roles"),
    ("s-maya-desai", 1, "Consulting interest, ESG focus"), ("s-mateo", 0, "Finance/analytics comparison")])
add("E17", "complementary_expertise", P2S, "p-priya", "Data engineering mentor.", [
    ("s-oliver-wilson", 3, "'move from software development into data engineering'"), ("s-saanvi-patel", 3, "'cloud platforms support enterprise data teams'"),
    ("s-linh-nguyen", 2, "'reliable machine learning pipelines'"), ("s-minjun-choi", 1, "ML interviews"), ("s-ananya-sharma", 1, "Model explanation"), ("s-valentina-cruz", 0, "Paid media")])
add("E18", "low_relevance_candidates", P2S, "p-tom", "Founder of an AI startup: most students are unrelated; tests that weak candidates are not over-ranked.", [
    ("s-noah-williams", 3, "'founders find early customers for AI products'"), ("s-gabriela-lima", 3, "'validate a startup idea before fundraising'"),
    ("s-adrian-fischer", 1, "Product management; feature prioritisation"), ("s-josephine-miller", 0, "Hospital dashboards"),
    ("s-leila-haddad", 0, "Public policy"), ("s-thandi-mokoena", 0, "Organizational data")])
add("E19", "low_relevance_candidates", S2P, "s-josephine-miller", "Healthcare operations dashboards: only two professionals fit; the rest are distractors.", [
    ("p-emily", 3, "'Healthcare analytics'; Healthcare industry"), ("p-javier", 2, "'Power BI' dashboards"), ("p-sarah", 1, "Business Intelligence"),
    ("p-marcus-reed", 0, "Venture capital"), ("p-gabriel-santos", 0, "ESG consulting"), ("p-elena-rossi", 0, "Global brand strategy")])
out = {"status": "PROVISIONAL: not reviewed by an independent human", "scale": {"3": "strong direct fit", "2": "clear partial/complementary fit", "1": "weak/incidental", "0": "not relevant"},
       "relevant_threshold": 2, "population": "backend/seed_data.json (synthetic only; no registered users)", "scenarios": sc}
pathlib.Path(__file__).with_name("scenarios.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(len(sc), "scenarios,", sum(len(s["judgments"]) for s in sc), "judgments,", len({s["category"] for s in sc}), "categories")
