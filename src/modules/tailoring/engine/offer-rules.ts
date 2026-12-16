import {
  OfferAnalysisDto,
  OfferKeywordDto,
  Sector,
} from '../dto/offer-analysis.dto';
import { mentions, normalize } from './text-match';

/** Vocabulario del modo sin IA y lista de control del filtro de integridad. */
export const HARD_TERMS = [
  ...['JavaScript', 'TypeScript', 'Python', 'Java', 'C#', 'C++', 'PHP', 'Ruby'],
  ...['Golang', 'Rust', 'Kotlin', 'Swift', 'Scala', '.NET', 'HTML', 'CSS'],
  ...[
    'Angular',
    'React',
    'Vue',
    'Svelte',
    'Next.js',
    'React Native',
    'Flutter',
  ],
  ...['RxJS', 'Redux', 'Tailwind', 'Node.js', 'NestJS', 'Express', 'Django'],
  ...['Flask', 'FastAPI', 'Spring Boot', 'Laravel', 'Rails', 'GraphQL'],
  ...['API REST', 'gRPC', 'Microservicios', 'Kafka', 'RabbitMQ', 'Redis'],
  ...['SQL', 'PostgreSQL', 'MySQL', 'SQL Server', 'Oracle', 'MongoDB'],
  ...['Elasticsearch', 'Snowflake', 'BigQuery', 'Spark', 'Airflow', 'dbt'],
  ...['AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform', 'Ansible'],
  ...['CI/CD', 'Jenkins', 'GitHub Actions', 'GitLab', 'Git', 'Linux'],
  ...['Jest', 'Cypress', 'Playwright', 'Selenium', 'Pruebas unitarias'],
  ...['Machine Learning', 'Deep Learning', 'TensorFlow', 'PyTorch', 'Pandas'],
  ...['Inteligencia artificial', 'Power BI', 'Tableau', 'Looker', 'ETL'],
  ...['Figma', 'Photoshop', 'Illustrator', 'Design System', 'UX', 'UI'],
  ...['Scrum', 'Kanban', 'Metodologías ágiles', 'Jira', 'ITIL', 'PMP'],
  ...['Excel', 'SAP', 'Salesforce', 'HubSpot', 'CRM', 'ERP', 'Odoo', 'VBA'],
  ...['SEO', 'SEM', 'Google Ads', 'Google Analytics', 'Meta Ads'],
  ...['Email marketing', 'E-commerce', 'Contabilidad', 'Auditoría', 'NIIF'],
  ...[
    'IFRS',
    'Tesorería',
    'Facturación',
    'Nómina',
    'Presupuestos',
    'Budgeting',
  ],
  ...['Financial modeling', 'Compliance', 'Logística', 'Inventarios'],
  ...['Supply chain', 'Compras', 'Ventas', 'Atención al cliente'],
  ...['Gestión de proyectos', 'Reclutamiento', 'Recruiting', 'AutoCAD'],
];

const SOFT_TERMS = [
  ...['Trabajo en equipo', 'Comunicación', 'Liderazgo', 'Negociación'],
  ...['Resolución de problemas', 'Problem solving', 'Mentoring'],
];

const PREFERRED =
  /deseable|valorable|valoramos|es un plus|se valora|\bplus\b|nice to have|preferred|bonus|ideally|opcional/;
const REQUIRED =
  /requisitos|imprescindible|indispensable|requirements|must have|you have|funciones|responsabilidades|responsibilities|ofrecemos|we offer/;

const SENIORITY_RULES: [RegExp, OfferAnalysisDto['seniority']][] = [
  [
    /\b(?:practicante|becari[oa]|pasante|intern|internship|trainee)\b/,
    'intern',
  ],
  [
    /\b(?:director|directora|head of|gerente general|vp|cto|cfo|ceo)\b/,
    'executive',
  ],
  [/\b(?:lider|lead|principal|staff)\b/, 'lead'],
  [/\b(?:semi ?senior|ssr|mid|mid-level|intermedio)\b/, 'mid'],
  [/\b(?:senior|sr)\b/, 'senior'],
  [/\b(?:junior|jr|entry level)\b/, 'junior'],
];

const SECTOR_RULES: [Sector, RegExp][] = [
  [
    'finance',
    /\b(?:banco|banca|bank|financ\w*|contab\w*|audit\w*|seguros|insurance|fintech|tesoreria)\b/g,
  ],
  [
    'design',
    /\b(?:disenador\w*|designer|figma|photoshop|illustrator|ux|ui)\b/g,
  ],
  [
    'marketing',
    /\b(?:marketing|seo|sem|community|brand|campan\w*|campaigns?|contenidos)\b/g,
  ],
  [
    'data',
    /\b(?:data (?:scientist|analyst|engineer)|datos|machine learning|analytics|etl|bi)\b/g,
  ],
  [
    'technology',
    /\b(?:software|developer|desarrollador\w*|engineer|ingenier\w* de|frontend|backend|full ?stack|devops|cloud|api)\b/g,
  ],
  ['product', /\b(?:product (?:manager|owner)|roadmap|discovery)\b/g],
  ['startup', /\b(?:startup|scale-?up|series? [abc]|seed)\b/g],
  [
    'public',
    /\b(?:ministerio|municipalidad|gobierno|sector publico|government|hospital|universidad|university)\b/g,
  ],
  [
    'enterprise',
    /\b(?:corporativ\w*|multinacional|consultor\w*|consulting|administra\w*|logistica|erp|sap)\b/g,
  ],
];

const BULLET = /^[•\-–*▪●·]\s*/;

export function analyzeOfferByRules(offerText: string): OfferAnalysisDto {
  const lines = offerText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const normalized = normalize(offerText);
  const { required, preferred } = splitByImportance(lines);

  const toKeyword =
    (kind: OfferKeywordDto['kind']) =>
    (term: string): OfferKeywordDto => ({
      term,
      aliases: [],
      kind,
      importance:
        !mentions(required, term) && mentions(preferred, term)
          ? 'preferred'
          : 'required',
    });
  const found = (terms: string[]) =>
    terms.filter((term) => mentions(normalized, term));

  const [topSector, hits] = SECTOR_RULES.map(
    ([sector, rule]) => [sector, normalized.match(rule)?.length ?? 0] as const,
  ).sort((a, b) => b[1] - a[1])[0];
  const title = (lines[0] ?? '')
    .replace(/^(?:puesto|cargo|vacante|position|job title|role)\s*:\s*/i, '')
    .slice(0, 120);
  // Solo el título: el cuerpo suele nombrar a otros cargos del equipo.
  const seniority = SENIORITY_RULES.find(([rule]) =>
    rule.test(normalize(title)),
  )?.[1];

  return {
    title,
    company: '',
    seniority: seniority ?? 'unspecified',
    sector: hits > 0 ? topSector : 'other',
    responsibilities: lines
      .filter((line) => BULLET.test(line))
      .map((line) => line.replace(BULLET, '').slice(0, 600))
      .slice(0, 12),
    keywords: [
      ...found(HARD_TERMS).map(toKeyword('hard')),
      ...found(SOFT_TERMS).map(toKeyword('soft')),
    ].slice(0, 60),
  };
}

function splitByImportance(lines: string[]) {
  const buckets = { required: '', preferred: '' };
  let section: keyof typeof buckets = 'required';
  for (const line of lines) {
    const text = normalize(line);
    const isHeading = text.length < 60 && !BULLET.test(text);
    let target: keyof typeof buckets = section;
    if (PREFERRED.test(text)) target = 'preferred';
    else if (isHeading && REQUIRED.test(text)) target = 'required';
    if (isHeading) section = target;
    buckets[target] += ` ${text}`;
  }
  return buckets;
}
