// Conversation Coach (SIMULATED): templates filled with real profile attributes, in English or Spanish.
import type { Professional, Student } from "../types";

export type Lang = "en" | "es";
const lc = (s: string) => s.toLowerCase();

interface Cand { en: string; es: string }

function pool(student: Student, pro: Professional): Cand[] {
  const c: Cand[] = [];
  const from = pro.transitionFrom.find((f) => f === student.backgroundField);
  if (from) {
    c.push({
      en: `What helped you move from ${lc(from)} into ${lc(pro.field)}?`,
      es: `¿Qué te ayudó a pasar de ${lc(from === "Finance" ? "finanzas" : from)} a ${lc(pro.field === "Data Analytics" ? "analítica de datos" : pro.field)}?`,
    });
  }
  for (const h of pro.canHelp.slice(0, 3)) {
    c.push({
      en: `How do you use ${lc(h)} in your day-to-day as a ${lc(pro.title)}?`,
      es: `¿Cómo aplicas ${lc(h)} en tu día a día como ${lc(pro.title)}?`,
    });
  }
  c.push({
    en: `What advice would you give an international graduate entering the U.S. ${lc(pro.field)} market?`,
    es: `¿Qué consejo le darías a un estudiante internacional que está entrando al mercado de ${lc(pro.field === "Data Analytics" ? "analítica de datos" : pro.field)} en EE. UU.?`,
  });
  c.push({
    en: "Which skills turned out to be more valuable than you expected in your first years?",
    es: "¿Qué habilidades resultaron más valiosas de lo que esperabas en tus primeros años?",
  });
  if (student.background.trim()) {
    c.push({
      en: `I come from ${lc(student.background)}. How would you tell that story to people in your field?`,
      es: `Vengo de ${lc(student.background.replace("years of", "años de").replace("financial-sector experience", "experiencia en el sector financiero"))}. ¿Cómo contarías esa historia a las personas de tu campo?`,
    });
  }
  c.push({
    en: "What does a good week look like for you, and what is hardest about it?",
    es: "¿Cómo es una buena semana para ti y qué es lo más difícil de ella?",
  });
  return c;
}

export function conversationTopics(student: Student, pro: Professional, variant: number, lang: Lang): string[] {
  const p = pool(student, pro);
  const out: string[] = [];
  for (let i = 0; i < 3; i++) out.push(p[(variant * 3 + i) % p.length][lang]);
  return out;
}

export function genericTopics(lang: Lang): string[] {
  return lang === "en"
    ? ["How did you get into your current role?", "What does your typical week look like?", "What advice would you give someone starting out?"]
    : ["¿Cómo llegaste a tu puesto actual?", "¿Cómo es tu semana típica?", "¿Qué consejo le darías a alguien que está empezando?"];
}

export function followUpDraft(student: Student, pro: Professional, notes: string, lang: Lang): string {
  const take = notes.trim() ? notes.trim().split(/[.\n]/)[0].slice(0, 140) : "";
  if (lang === "es") {
    return `Hola ${pro.firstName},\n\nMuchas gracias por tu tiempo hoy. ${take ? `Me quedo especialmente con esto: ${take}. ` : ""}Fue muy útil escuchar tu experiencia en ${lc(pro.industry)}.\n\nMe encantaría contarte cómo me va y, si te parece bien, mantener el contacto.\n\nUn abrazo,\n${student.firstName}`;
  }
  return `Hi ${pro.firstName},\n\nThank you so much for your time today. ${take ? `One thing that stayed with me: ${take}. ` : ""}It was really helpful to hear about your experience in ${lc(pro.industry)}.\n\nI'd love to share how things go, and I'd be glad to stay in touch if you're open to it.\n\nBest,\n${student.firstName}`;
}
