// Shared vocabularies (must match backend/app.py). Profiles live in the database, not here.

export const INTERESTS = [
  "Data Analytics",
  "Business Intelligence",
  "Finance",
  "Technology",
  "Marketing",
  "Consulting",
  "Product Management",
  "Other industries",
] as const;

export const GOALS = [
  "Explore career paths",
  "Understand the U.S. job market",
  "Learn about an industry",
  "Improve professional communication",
  "Build meaningful connections",
  "Explore career transitions",
] as const;

export const LANGUAGES = ["English", "Spanish", "Mandarin", "Hindi", "Korean", "Portuguese", "French", "Arabic"] as const;

export const BACKGROUND_FIELDS = ["Finance", "Marketing", "Technology", "Consulting", "Data Analytics", "Healthcare", "Education", "Other industries"] as const;
export const TIME_WINDOWS = ["morning", "afternoon", "evening"] as const;
export const MEETING_FORMATS = [
  { value: "video", label: "Video call" },
  { value: "phone", label: "Phone call" },
  { value: "in-person", label: "In person" },
] as const;
export const TIME_SLOTS = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "18:00"] as const;
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Suggested specialties. Optional and free-form: users may add their own. Kept separate from INTERESTS (the scoring categories). */
export const SUGGESTED_SPECIALTIES = [
  "AI Marketing", "Consumer Insights", "Brand Strategy", "Customer Segmentation", "Growth Marketing", "Marketing Analytics", "Customer Experience",
  "Generative AI", "Machine Learning", "Business Intelligence", "Financial Analytics", "Risk Management", "ESG and Sustainability", "Entrepreneurship",
  "Product Strategy", "Digital Transformation", "International Development",
] as const;
