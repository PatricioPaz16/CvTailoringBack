import { Language, OfferKeywordDto } from '../dto/offer-analysis.dto';

/** Grafías equivalentes de un mismo término. Solo sinónimos exactos, nunca "parecidos". */
const SYNONYMS: string[][] = [
  ['javascript', 'js'],
  ['typescript', 'ts'],
  ['node.js', 'nodejs', 'node js', 'node'],
  ['react', 'react.js', 'reactjs'],
  ['vue', 'vue.js', 'vuejs'],
  ['next.js', 'nextjs'],
  ['nestjs', 'nest.js'],
  ['kubernetes', 'k8s'],
  ['postgresql', 'postgres'],
  ['mongodb', 'mongo'],
  ['sql server', 'mssql', 'ms sql'],
  ['aws', 'amazon web services'],
  ['gcp', 'google cloud', 'google cloud platform'],
  ['azure', 'microsoft azure'],
  ['c#', 'csharp'],
  ['.net', 'dotnet', 'asp.net', '.net core'],
  ['golang', 'go lang'],
  ['ci/cd', 'cicd', 'integración continua', 'continuous integration'],
  ['api rest', 'rest api', 'apis rest', 'restful', 'servicios rest'],
  ['microservicios', 'microservices'],
  ['machine learning', 'aprendizaje automático', 'aprendizaje de máquina'],
  ['inteligencia artificial', 'artificial intelligence'],
  ['power bi', 'powerbi'],
  ['metodologías ágiles', 'agile', 'ágil', 'metodología ágil'],
  ['pruebas unitarias', 'unit testing', 'unit tests', 'tests unitarios'],
  ['excel', 'microsoft excel', 'ms excel'],
  ['seo', 'search engine optimization', 'posicionamiento en buscadores'],
  ['atención al cliente', 'servicio al cliente', 'customer service'],
  ['gestión de proyectos', 'project management'],
  ['contabilidad', 'accounting'],
  ['ventas', 'sales'],
  ['trabajo en equipo', 'teamwork'],
  ['comunicación', 'communication'],
  ['liderazgo', 'leadership'],
];

export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/(\p{L})-\n(\p{L})/gu, '$1$2')
    .replace(/\s+/g, ' ');
}

const normalizedSynonyms = SYNONYMS.map((group) => group.map(normalize));

/** `text` debe venir ya normalizado. */
export function containsTerm(text: string, term: string): boolean {
  // Sin la «s» final: "presupuestos" también debe hallar "presupuesto".
  const needle = normalize(term)
    .trim()
    .replace(/(?<=[a-z]{4})s$/, '');
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![a-z0-9])${escaped}(?:e?s)?(?![a-z0-9+#])`).test(text);
}

export function mentions(text: string, term: string): boolean {
  const needle = normalize(term).trim();
  const group = normalizedSynonyms.find((g) => g.includes(needle)) ?? [needle];
  return group.some((variant) => containsTerm(text, variant));
}

/** Dos nombres del mismo término: "Postgres" y "PostgreSQL". */
export function sameTerm(a: string, b: string): boolean {
  const [x, y] = [normalize(a).trim(), normalize(b).trim()];
  return (
    x === y || normalizedSynonyms.some((g) => g.includes(x) && g.includes(y))
  );
}

/** Para puntuar: además acepta los alias que la IA extrajo de la oferta. */
export function matchesKeyword(
  text: string,
  keyword: OfferKeywordDto,
): boolean {
  return [keyword.term, ...keyword.aliases].some((t) => mentions(text, t));
}

const STOPWORDS: Record<Language, RegExp> = {
  es: /\b(?:de|la|el|en|y|los|las|con|para|una|por|del|que|experiencia)\b/g,
  en: /\b(?:the|and|of|to|in|with|for|a|on|our|you|we|experience)\b/g,
};

export function detectLanguage(text: string): Language {
  const sample = normalize(text);
  const count = (lang: Language) => sample.match(STOPWORDS[lang])?.length ?? 0;
  return count('es') >= count('en') ? 'es' : 'en';
}
