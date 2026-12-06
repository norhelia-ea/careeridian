// DEMO DATA: every profile below is synthetic. None of these people exist.
import type { AvatarStyle, ConnectionRequest, Professional, Student } from "../types";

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

const av = (bg: string, skin: string, hair: string, top: string, hairStyle: AvatarStyle["hairStyle"]): AvatarStyle => ({ bg, skin, hair, top, hairStyle });

const T = ["09:00", "12:30", "16:00"];

export const PROFESSIONALS: Professional[] = [
  {
    id: "p-sarah", firstName: "Sarah", lastName: "Thompson", title: "Senior Data Analyst", industry: "FinTech", field: "Data Analytics", years: 8,
    languages: ["English", "Spanish"],
    bio: "I enjoy helping international students navigate their first steps in the U.S. analytics job market.",
    canHelp: ["Analytics careers", "Industry transitions", "Business Intelligence"],
    interestedIn: "Graduate students and early-career analysts",
    interests: ["Data Analytics", "Business Intelligence", "Finance"], transitionFrom: ["Finance"],
    availabilityDays: [1, 3, 4], times: T, monthlyCapacity: 4, price: 0,
    avatar: av("#E7DCF8", "#C98F6B", "#2B1E1A", "#6850C9", "long"), demo: true,
  },
  {
    id: "p-carolina", firstName: "Carolina", lastName: "Méndez", title: "Data Science Manager", industry: "Banking", field: "Data Analytics", years: 11,
    languages: ["Spanish", "English"],
    bio: "I moved from credit risk into data science and love helping Spanish-speaking students find their footing.",
    canHelp: ["Moving from risk to analytics", "Credit risk modeling", "Leading analytics teams"],
    interestedIn: "Graduate students with a finance background",
    interests: ["Data Analytics", "Finance", "Technology"], transitionFrom: ["Finance"],
    availabilityDays: [2, 4], times: ["10:00", "14:00"], monthlyCapacity: 3, price: 0,
    avatar: av("#D5E9D9", "#B7825F", "#1F1714", "#29223E", "short"), demo: true,
  },
  {
    id: "p-david", firstName: "David", lastName: "Kim", title: "Product Analytics Lead", industry: "Technology", field: "Technology", years: 9,
    languages: ["English", "Korean"],
    bio: "I help students think in metrics and prepare for analytics interviews at product companies.",
    canHelp: ["Product analytics", "A/B testing", "Analytics interviews"],
    interestedIn: "Students targeting tech analytics roles",
    interests: ["Data Analytics", "Product Management", "Technology"], transitionFrom: [],
    availabilityDays: [2, 3], times: T, monthlyCapacity: 3, price: 15,
    avatar: av("#FFDBBA", "#E2B791", "#18141F", "#4A5A86", "short"), demo: true,
  },
  {
    id: "p-lucia", firstName: "Lucía", lastName: "Fernández", title: "Marketing Analytics Director", industry: "Consumer Goods", field: "Marketing", years: 14,
    languages: ["Spanish", "English", "Portuguese"],
    bio: "I build measurement teams and enjoy mentoring people who are building a career far from home.",
    canHelp: ["Marketing analytics", "Attribution and measurement", "Building an international career"],
    interestedIn: "Students interested in marketing and analytics",
    interests: ["Marketing", "Data Analytics", "Consulting"], transitionFrom: [],
    availabilityDays: [1, 5], times: ["11:00", "15:30"], monthlyCapacity: 2, price: 0,
    avatar: av("#E7DCF8", "#D9A57F", "#4B2E22", "#B45F7A", "bun"), demo: true,
  },
  {
    id: "p-rahul", firstName: "Rahul", lastName: "Mehta", title: "Engagement Manager", industry: "Consulting", field: "Consulting", years: 7,
    languages: ["English", "Hindi"],
    bio: "I can walk you through how consulting recruiting works and how analytics skills fit into it.",
    canHelp: ["Consulting recruiting", "Case interviews", "Business analyst roles"],
    interestedIn: "Graduate students exploring consulting",
    interests: ["Consulting", "Business Intelligence", "Data Analytics"], transitionFrom: [],
    availabilityDays: [3, 4], times: T, monthlyCapacity: 3, price: 20,
    avatar: av("#D5E9D9", "#A9754F", "#15110F", "#29223E", "short"), demo: true,
  },
  {
    id: "p-andres", firstName: "Andrés", lastName: "Rojas", title: "Compliance & Risk Officer", industry: "Banking", field: "Finance", years: 10,
    languages: ["Spanish", "English"],
    bio: "Compliance is a quiet but growing path. I like talking about regulation, controls and responsible AI.",
    canHelp: ["Compliance careers", "AI governance", "Regulatory affairs"],
    interestedIn: "Students curious about risk, compliance and governance",
    interests: ["Finance", "Technology", "Other industries"], transitionFrom: [],
    availabilityDays: [2, 5], times: ["09:30", "13:00"], monthlyCapacity: 2, price: 0,
    avatar: av("#FFDBBA", "#C58E68", "#2A1D17", "#3B6B5A", "short"), demo: true,
  },
  {
    id: "p-emily", firstName: "Emily", lastName: "Carter", title: "Data Analyst", industry: "Healthcare", field: "Data Analytics", years: 6,
    languages: ["English"],
    bio: "I remember how hard the first analyst job search felt. Happy to share what worked.",
    canHelp: ["First analyst job", "SQL and Python", "Healthcare analytics"],
    interestedIn: "Early-career analysts",
    interests: ["Data Analytics", "Business Intelligence", "Other industries"], transitionFrom: [],
    availabilityDays: [1, 2, 4], times: ["10:30", "17:00"], monthlyCapacity: 4, price: 0,
    avatar: av("#E7DCF8", "#EBC7A8", "#8A5A36", "#6850C9", "curly"), demo: true,
  },
  {
    id: "p-mariana", firstName: "Mariana", lastName: "Castillo", title: "People Analytics Lead", industry: "HR Technology", field: "Data Analytics", years: 8,
    languages: ["Spanish", "English"],
    bio: "I help students understand how to search for jobs on a visa and how to network without feeling awkward.",
    canHelp: ["People analytics", "Job search on a visa", "Networking"],
    interestedIn: "International students and recent graduates",
    interests: ["Data Analytics", "Other industries", "Technology"], transitionFrom: [],
    availabilityDays: [3, 5], times: ["09:00", "14:30"], monthlyCapacity: 3, price: 0,
    avatar: av("#D5E9D9", "#C28A64", "#241915", "#B45F7A", "long"), demo: true,
  },
  {
    id: "p-wei", firstName: "Wei", lastName: "Zhang", title: "Machine Learning Engineer", industry: "FinTech", field: "Technology", years: 5,
    languages: ["English", "Mandarin"],
    bio: "I came to the U.S. as a student too. Happy to talk about ML roles and how to prepare.",
    canHelp: ["Machine learning roles", "Python for data science", "Data science interviews"],
    interestedIn: "Students targeting ML and data science roles",
    interests: ["Technology", "Data Analytics", "Finance"], transitionFrom: [],
    availabilityDays: [2, 4], times: ["12:00", "18:00"], monthlyCapacity: 2, price: 0,
    avatar: av("#FFDBBA", "#E6C09C", "#14110F", "#4A5A86", "short"), demo: true,
  },
  {
    id: "p-javier", firstName: "Javier", lastName: "Morales", title: "BI Developer", industry: "Insurance", field: "Business Intelligence", years: 9,
    languages: ["Spanish", "English"],
    bio: "I moved from finance into business intelligence and enjoy helping others make the same jump.",
    canHelp: ["Power BI", "Data warehousing", "Careers in BI"],
    interestedIn: "Students moving from finance into BI",
    interests: ["Business Intelligence", "Data Analytics", "Finance"], transitionFrom: ["Finance"],
    availabilityDays: [1, 3], times: ["10:00", "15:00"], monthlyCapacity: 3, price: 0,
    avatar: av("#E7DCF8", "#B98260", "#2B2019", "#3B6B5A", "short"), demo: true,
  },
  {
    id: "p-priya", firstName: "Priya", lastName: "Nair", title: "Data Engineer", industry: "Cloud Software", field: "Technology", years: 8,
    languages: ["English", "Hindi"],
    bio: "I like explaining how data pipelines really work, and what companies look for in data engineers.",
    canHelp: ["Data engineering", "Cloud platforms", "Moving from software to data"],
    interestedIn: "Students who like building systems",
    interests: ["Technology", "Data Analytics"], transitionFrom: [],
    availabilityDays: [2, 3, 5], times: T, monthlyCapacity: 3, price: 0,
    avatar: av("#D5E9D9", "#A9744E", "#1B1311", "#6850C9", "long"), demo: true,
  },
  {
    id: "p-tom", firstName: "Tom", lastName: "Alvarez", title: "Founder", industry: "AI Startup", field: "Technology", years: 12,
    languages: ["English", "Spanish"],
    bio: "I started a company after years in product. I enjoy talking about building things and building networks.",
    canHelp: ["Entrepreneurship", "AI products", "Networking as an international founder"],
    interestedIn: "Students with a founder mindset",
    interests: ["Technology", "Product Management", "Other industries"], transitionFrom: [],
    availabilityDays: [4, 5], times: ["11:30", "16:30"], monthlyCapacity: 2, price: 25,
    avatar: av("#FFDBBA", "#D2A07A", "#3A2A20", "#29223E", "bald"), demo: true,
  },
];

export const STUDENTS: Student[] = [
  {
    id: "s-norhelia", firstName: "Norhelia", university: "George Washington University", level: "Master's", fieldOfStudy: "MS Business Analytics",
    background: "7 years of financial-sector experience", backgroundField: "Finance",
    interests: ["Data Analytics", "Business Intelligence", "Finance"],
    goals: ["Understand the U.S. job market", "Explore career transitions", "Build meaningful connections"],
    wantsToLearn: "Transitioning into the U.S. analytics market.",
    languages: ["Spanish", "English"], preferredLanguage: "Spanish", preferSameLanguage: true,
    avatar: av("#E7DCF8", "#C8916D", "#2A1B16", "#6850C9", "long"), demo: true,
  },
  {
    id: "s-mateo", firstName: "Mateo", university: "Georgetown University", level: "Master's", fieldOfStudy: "MS Finance",
    background: "3 years in corporate banking", backgroundField: "Finance",
    interests: ["Finance", "Data Analytics"], goals: ["Explore career paths", "Learn about an industry"],
    wantsToLearn: "How quantitative roles in finance differ from analytics roles.",
    languages: ["Spanish", "English"], preferredLanguage: "Spanish", preferSameLanguage: true,
    avatar: av("#D5E9D9", "#B98260", "#1F1714", "#29223E", "short"), demo: true,
  },
  {
    id: "s-mei", firstName: "Mei", university: "Columbia University", level: "Master's", fieldOfStudy: "MS Marketing Analytics",
    background: "4 years in brand marketing", backgroundField: "Marketing",
    interests: ["Marketing", "Data Analytics"], goals: ["Understand the U.S. job market", "Improve professional communication"],
    wantsToLearn: "Careers in attribution and marketing measurement.",
    languages: ["Mandarin", "English"], preferredLanguage: "", preferSameLanguage: false,
    avatar: av("#FFDBBA", "#E6C09C", "#14110F", "#B45F7A", "long"), demo: true,
  },
  {
    id: "s-arjun", firstName: "Arjun", university: "New York University", level: "Master's", fieldOfStudy: "MS Management",
    background: "2 years in operations", backgroundField: "Other industries",
    interests: ["Consulting", "Business Intelligence"], goals: ["Explore career paths", "Build meaningful connections"],
    wantsToLearn: "How to get ready for consulting recruiting in the U.S.",
    languages: ["Hindi", "English"], preferredLanguage: "English", preferSameLanguage: false,
    avatar: av("#E7DCF8", "#A9754F", "#15110F", "#3B6B5A", "short"), demo: true,
  },
];

export const ME_ID = "s-norhelia";

// Pre-loaded demo requests so professionals have something to review (clearly marked as demo seed data).
export const seedRequests = (now: number): ConnectionRequest[] => [
  { id: "r-seed-1", studentId: "s-mateo", proId: "p-sarah", status: "pending", createdAt: now - 3600_000 * 5, mode: "ai", demoSeed: true },
  { id: "r-seed-2", studentId: "s-mateo", proId: "p-carolina", status: "pending", createdAt: now - 3600_000 * 9, mode: "ai", demoSeed: true },
  { id: "r-seed-3", studentId: "s-mei", proId: "p-lucia", status: "pending", createdAt: now - 3600_000 * 20, mode: "ai", demoSeed: true },
  { id: "r-seed-4", studentId: "s-arjun", proId: "p-rahul", status: "pending", createdAt: now - 3600_000 * 30, mode: "ai", demoSeed: true },
];
