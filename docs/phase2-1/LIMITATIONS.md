# Limitations and known issues
- The logo was cropped from a screenshot, so its resolution is limited. Please provide the vector/high-resolution file to replace `public/brand/*`. The extra line in your artwork ("AI-powered matching. Global perspectives…") is not used: it contradicts the no-live-AI and U.S.-only scope.
- All slot times are interpreted in Eastern Time (an MVP assumption for U.S. professionals).
- Sarah's price in the real database is $15 (set by the old Paid button). It was not changed; set it in Availability. Her existing booking has no recorded price and displays as Free.
- No notification backfill for existing data: only new events create notifications.
- Notifications refresh by polling (8 s) and on focus; there is no push, email or SMS.
- Browser/layout checks ran in a cloud scratch copy (Chrome, Playwright); the Mac VM has no browser. Layouts were checked programmatically for horizontal overflow at 390/768/1280/1440 px and visually on a sample of screenshots, not on every page.
- Local identities are not secure authentication.
