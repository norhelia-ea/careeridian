// Conversation starters (RULE-BASED, no AI model): templates filled with real profile attributes, in English or Spanish.
import type { Professional, Student } from "../types";

export type Lang = "en" | "es";

/** Rule-based templates (no AI model). Three DIFFERENT kinds of question are always produced, each filled only from the two profiles:
 *  1. career story, 2. skills / transition, 3. how a specific skill is used. Regenerate rotates the wording inside each kind. */
const ES_FIELD: Record<string, string> = {
  "Data Analytics": "analítica de datos", "Business Intelligence": "inteligencia de negocios", Finance: "finanzas", Technology: "tecnología",
  Marketing: "marketing", Consulting: "consultoría", "Product Management": "gestión de producto", "Other industries": "otras industrias",
  Healthcare: "salud", Education: "educación",
};
const lc = (s: string) => s.split(/(\s+)/).map((w) => (/^[A-Z0-9&/]{2,}[,.]?$/.test(w) ? w : w.toLowerCase())).join(""); // lower-cases words but keeps acronyms such as SQL or AI
const es = (f: string) => ES_FIELD[f] ?? lc(f);
const clean = (s: string) => s.trim().replace(/[.\s]+$/, "");

function kinds(student: Student, pro: Professional): { en: string; es: string }[][] {
  const field = pro.field, industry = clean(pro.industry), title = clean(pro.title);
  const from = student.backgroundField && pro.transitionFrom.includes(student.backgroundField) ? student.backgroundField : (student.backgroundField || "");
  const helps = pro.canHelp.map(clean).filter(Boolean);
  const h1 = helps[0] ?? field, h2 = helps[1] ?? h1, h3 = helps[2] ?? h2;

  const story = [
    { en: `How did you build your career in ${lc(field)} within the U.S. ${lc(industry)} industry?`, es: `¿Cómo construiste tu carrera en ${es(field)} dentro de la industria de ${lc(industry)} en EE. UU.?` },
    { en: `What did your first years in the U.S. ${lc(industry)} industry teach you that you did not expect?`, es: `¿Qué te enseñaron tus primeros años en la industria de ${lc(industry)} en EE. UU. que no esperabas?` },
    { en: `Looking back, which step in your path to ${title} mattered most?`, es: `Mirando atrás, ¿qué paso de tu camino hacia ${title} fue el más importante?` },
  ];
  const skills = from && from !== field ? [
    { en: `What skills would you recommend prioritizing when moving from ${lc(from)} into a U.S. ${lc(field)} role?`, es: `¿Qué habilidades recomendarías priorizar al pasar de ${es(from)} a un puesto de ${es(field)} en EE. UU.?` },
    { en: `Which experience from ${lc(from)} translates best into ${lc(field)} for U.S. employers, and what should I add?`, es: `¿Qué experiencia de ${es(from)} se traduce mejor a ${es(field)} para empleadores en EE. UU. y qué debería sumar?` },
    { en: `How would you explain a ${lc(from)} background to a U.S. ${lc(field)} hiring manager?`, es: `¿Cómo explicarías un perfil de ${es(from)} a quien contrata en ${es(field)} en EE. UU.?` },
  ] : [
    { en: `What skills would you recommend prioritizing to enter a U.S. ${lc(field)} role?`, es: `¿Qué habilidades recomendarías priorizar para entrar a un puesto de ${es(field)} en EE. UU.?` },
    { en: `What do U.S. employers in ${lc(field)} look for that international candidates often overlook?`, es: `¿Qué buscan los empleadores de ${es(field)} en EE. UU. que los candidatos internacionales suelen pasar por alto?` },
    { en: `If you were starting again in ${lc(field)} in the U.S., what would you learn first?`, es: `Si empezaras de nuevo en ${es(field)} en EE. UU., ¿qué aprenderías primero?` },
  ];
  const use = [
    { en: `How do you use ${lc(h1)} to support business decisions in your current role?`, es: `¿Cómo usas ${lc(h1)} para apoyar decisiones de negocio en tu puesto actual?` },
    { en: `What does a typical project involving ${lc(h2)} look like for you as a ${lc(title)}?`, es: `¿Cómo es un proyecto típico que involucre ${lc(h2)} en tu rol de ${lc(title)}?` },
    { en: `Where do you see ${lc(h3)} making the biggest difference in U.S. ${lc(industry)} teams?`, es: `¿Dónde ves que ${lc(h3)} marca más la diferencia en equipos de ${lc(industry)} en EE. UU.?` },
  ];
  return [story, skills, use];
}

export function conversationTopics(student: Student, pro: Professional, variant: number, lang: Lang): string[] {
  return kinds(student, pro).map((opts) => opts[((variant % opts.length) + opts.length) % opts.length][lang]);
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
