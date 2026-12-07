# Careeridian: final limitations (read before presenting)

**Evidence**
- All AI results use synthetic profiles in a temporary database. Samples are small (7 matching, 3 coach, 8 resume scenarios).
- No human ratings exist. Blind sheets are provided blank; the method key is a separate organizer-only file.
- No real-user activity is included in the analytics claims. Do not call this customer validation.
- AI ordering is not fully repeatable between live runs; top-1 agreed with Enhanced rules in 5 of 7 cases. No superiority claim is made.
- The model's 0-100 relevance rating only orders the shortlist; it is not a probability.
- Matching reliability after the last fix was tested on a very small sample.

**Product**
- No messaging, no real payments, no subscriptions (paid sessions record the price; no money moves).
- Identity is a demo header, not real authentication. Not for public deployment.
- Attribution records `rank_position`, which is always 1 in current data, so rank-position analysis is not yet possible.
- Spanish is partial: rule-based reason text, some Discover chrome, the "Add" button of tag inputs, specialty vocabulary chips, resume job titles, some availability-step labels (languages, days, time slots) and the "Other industries" label still show English.
- Resume reading handles text PDFs only; scanned PDFs fail with a clear message.
- Years of experience is "approximate" when only years are given; people must review it.

**Operations**
- A provider key was used only from the author's local environment. Recommended: stop the live demo (`bash tools/live_demo.sh stop`), delete the local `.env`, and revoke the key in the provider Console.
- One early coach failure was never diagnosed; fallback to rule-based questions worked.
