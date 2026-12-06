"""SYNTHETIC evaluation scenarios (fictional people). Shared by the deterministic A/B runner and the AI runner. No real personal data."""

def stu(first, **kw):
    b = dict(firstName=first, lastName="", university="Fictional University", level="Master’s", fieldOfStudy="", background="", backgroundField="", interests=[], goals=[], wantsToLearn="",
             networkingObjectives="", specialties=[], learnTopics=[], languages=["English"], preferredLanguage="", preferSameLanguage=False, availabilityDays=[2, 4], timeWindows=["evening"], meetingFormat="video")
    b.update(kw); return b

def pro(first, **kw):
    b = dict(firstName=first, lastName="Test", title="", industry="", field="Other industries", years=5, background="", bio="", expertise=[], canHelp=["General career advice"], interestedIn="", interests=[],
             transitionFrom=[], networkingObjectives="", specialties=[], languages=["English"], preferredLanguage="", preferSameLanguage=False, availabilityDays=[1, 3], times=["10:00", "15:00"], monthlyCapacity=5, price=0)
    b.update(kw); return b

PROS = {
 "P1": pro("Rosa", title="Senior Risk Manager", industry="Banking", field="Finance", years=12, background="Portfolio risk and regulatory reporting", canHelp=["Careers in risk and compliance", "Regulatory reporting"], expertise=["Risk modeling", "Stress testing"], interests=["Finance"], languages=["English", "Spanish"], preferredLanguage="Spanish", networkingObjectives="Mentor people moving into risk"),
 "P2": pro("Marco", title="Growth Marketing Lead", industry="Retail", field="Marketing", years=8, background="Campaign analytics and experimentation", canHelp=["Marketing analytics careers", "Growth experiments"], expertise=["A/B testing", "Attribution"], interests=["Marketing", "Data Analytics"]),
 "P3": pro("Priya", title="Product Manager", industry="Software", field="Product Management", years=9, background="Moved from teaching into product management after learning SQL", canHelp=["Moving into product management", "Interview preparation"], transitionFrom=["Education"], interests=["Product Management", "Technology"], interestedIn="Career changers"),
 "P4": pro("Daniel", title="Data Scientist", industry="Healthcare", field="Data Analytics", years=6, background="Clinical analytics and machine learning", canHelp=["Data science careers", "Healthcare analytics"], expertise=["Machine learning", "Python"], interests=["Data Analytics"]),
 "P5": pro("Lucia", title="BI Developer", industry="Insurance", field="Business Intelligence", years=7, background="Moved from finance into business intelligence", canHelp=["Careers in BI", "Dashboards"], transitionFrom=["Finance"], interests=["Business Intelligence", "Finance"], languages=["English", "Spanish"]),
 "P6": pro("Omar", title="Management Consultant", industry="Consulting", field="Consulting", years=10, background="Strategy projects for retail and banking clients", canHelp=["Consulting recruiting", "Case interviews"], interests=["Consulting"]),
 "P7": pro("Elena", title="Compliance Officer", industry="Fintech", field="Finance", years=8, background="AML controls and regulatory change", canHelp=["Compliance careers", "AI governance basics"], expertise=["AML", "Data protection"], interests=["Finance", "Technology"], languages=["English", "Spanish"], preferredLanguage="Spanish"),
 "P8": pro("Hana", title="People Analytics Lead", industry="Technology", field="Data Analytics", years=7, background="Workforce analytics", canHelp=["People analytics careers"], interests=["Data Analytics"]),
 "P9": pro("Victor", title="Investment Director", industry="Asset management", field="Finance", years=15, background="Portfolio management", canHelp=["Investment careers"], interests=["Finance"], price=40),
 "P10": pro("Sparse", title="Analyst", industry=""),
}
STUDENTS = {
 "T1": stu("Tomas", fieldOfStudy="MS Finance", background="2 years in banking operations", backgroundField="Finance", interests=["Finance"], goals=["Learn about an industry"], wantsToLearn="Risk management and regulation in banking", networkingObjectives="Grow in finance"),
 "T2": stu("Teresa", fieldOfStudy="MS Information Systems", background="High school teacher for 7 years; self-taught SQL", backgroundField="Education", interests=["Product Management", "Technology"], goals=["Explore career transitions"], wantsToLearn="How to move from teaching into product management", networkingObjectives="Hear from career changers"),
 "T3": stu("Mara", fieldOfStudy="MS Business Analytics", background="3 years in marketing", backgroundField="Marketing", interests=["Marketing", "Data Analytics"], goals=["Explore career paths"], wantsToLearn="Marketing analytics roles", languages=["Spanish", "English"], preferredLanguage="Spanish", preferSameLanguage=True),
 "T4": stu("Sparse"),
 "T5": stu("Mei", fieldOfStudy="MS Business Analytics", background="Statistics degree; one analytics internship", backgroundField="Data Analytics", interests=["Data Analytics"], goals=["Understand the U.S. job market"], wantsToLearn="How U.S. companies hire analysts", languages=["Mandarin", "English"]),
 "T6": stu("Rita", fieldOfStudy="MS Finance", background="Audit associate", backgroundField="Finance", interests=["Finance", "Technology"], goals=["Explore career paths"], wantsToLearn="Compliance and AI governance careers", languages=["Spanish", "English"], preferredLanguage="Spanish"),
 "T7": stu("Twin1", fieldOfStudy="MS Business Analytics", backgroundField="Data Analytics", interests=["Data Analytics"], goals=["Explore career paths"], wantsToLearn="Data careers"),
 "T8": stu("Twin2", fieldOfStudy="MS Business Analytics", backgroundField="Data Analytics", interests=["Data Analytics"], goals=["Explore career paths"], wantsToLearn="Data careers"),
}
# id, kind, seeker, candidate ids (already deterministically eligible/filtered), note
MATCHING = [
 ("M1", "stay_in_field", "T1", ["P1", "P7", "P9", "P2", "P4", "P6"], "student wants to grow in finance"),
 ("M2", "career_change", "T2", ["P1", "P2", "P3", "P4", "P5", "P6"], "teacher moving into product management"),
 ("M3", "complementary_pro", "P1", ["T1", "T2", "T3", "T5", "T6", "T7"], "professional wants to mentor people moving into risk"),
 ("M4", "language", "T6", ["P1", "P7", "P5", "P2", "P4", "P8"], "Spanish-preferring student"),
 ("M5", "constraints", "T3", ["P2", "P4", "P8", "P9", "P5"], "P9 is paid; the pre-filter 'free only' leaves P2,P4,P8,P5; P9 is also offered to prove the server drops it only if ineligible"),
 ("M6", "sparse", "T4", ["P1", "P2", "P3", "P10", "P8"], "student with almost no information"),
 ("M7", "ties", "T7", ["P4", "P8", "P2"], "identical twins as seekers' peers; ties must break deterministically"),
]
COACH = [
 ("C1", "career_change", "T2", "P3"), ("C2", "stay_in_field", "T1", "P1"), ("C3", "limited_info", "T4", "P10"),
]
