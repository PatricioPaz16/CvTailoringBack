import { CvDocumentDto } from '../dto/cv-document.dto';
import { OfferKeywordDto } from '../dto/offer-analysis.dto';
import {
  AtsCategoryDto,
  AtsReportDto,
  AtsSuggestionDto,
} from '../dto/tailoring-response.dto';
import { allBullets, evidenceText, fullText } from './cv-text';
import { matchesKeyword, normalize } from './text-match';

const MAX_BULLET_LENGTH = 260;
/** Con ~40 % de logros cuantificados un CV ya se lee orientado a resultados. */
const TARGET_METRIC_RATIO = 0.4;

/**
 * Estimación propia y determinista: mismo CV y misma oferta, mismo puntaje.
 * Ningún ATS comercial publica su fórmula.
 */
export function scoreCv(
  cv: CvDocumentDto,
  keywords: OfferKeywordDto[],
): AtsReportDto {
  const suggestions: AtsSuggestionDto[] = [];
  const keywordResult = scoreKeywords(cv, keywords, suggestions);
  const categories = [
    ...(keywords.length ? [keywordResult.category] : []),
    scoreSections(cv, suggestions),
    scoreImpact(cv, suggestions),
    scoreFormat(cv, suggestions),
  ];

  const total = categories.reduce((sum, c) => sum + c.score, 0);
  const max = categories.reduce((sum, c) => sum + c.max, 0);
  const order = { high: 0, medium: 1, low: 2 };

  return {
    score: Math.round((total / max) * 100),
    categories,
    matched: keywordResult.matched,
    missingRequired: keywordResult.missingRequired,
    missingPreferred: keywordResult.missingPreferred,
    suggestions: suggestions.sort(
      (a, b) => order[a.severity] - order[b.severity],
    ),
  };
}

function scoreKeywords(
  cv: CvDocumentDto,
  keywords: OfferKeywordDto[],
  suggestions: AtsSuggestionDto[],
) {
  const text = normalize(fullText(cv));
  const evidence = normalize(evidenceText(cv));
  const weight = (k: OfferKeywordDto) => (k.importance === 'required' ? 2 : 1);
  const matched = keywords.filter((k) => matchesKeyword(text, k));
  const missing = keywords.filter((k) => !matched.includes(k));
  const sum = (list: OfferKeywordDto[]) =>
    list.reduce((total, k) => total + weight(k), 0);
  const terms = (list: OfferKeywordDto[], importance: string) =>
    list.filter((k) => k.importance === importance).map((k) => k.term);

  const missingRequired = terms(missing, 'required');
  if (missingRequired.length) {
    suggestions.push({
      severity: 'high',
      message: `La oferta exige ${list(missingRequired)} y tu CV no lo menciona. Agrégalo solo si tienes experiencia real; si no, prepárate para hablar de esa brecha.`,
    });
  }

  const unsupported = matched.filter(
    (k) => k.kind === 'hard' && !matchesKeyword(evidence, k),
  );
  if (unsupported.length) {
    suggestions.push({
      severity: 'medium',
      message: `${list(unsupported.map((k) => k.term))} aparece solo como lista. Respáldalo con un logro en experiencia o proyectos.`,
    });
  }

  return {
    matched: matched.map((k) => k.term),
    missingRequired,
    missingPreferred: terms(missing, 'preferred'),
    category: category(
      'keywords',
      'Palabras clave',
      keywords.length ? sum(matched) / sum(keywords) : 0,
      45,
      `${matched.length} de ${keywords.length} presentes`,
    ),
  };
}

function scoreSections(
  cv: CvDocumentDto,
  suggestions: AtsSuggestionDto[],
): AtsCategoryDto {
  const checks: [string, boolean][] = [
    ['nombre', Boolean(cv.contact.fullName.trim())],
    ['correo', /\S+@\S+\.\S+/.test(cv.contact.email)],
    ['teléfono', /\d{6,}/.test(cv.contact.phone.replace(/\D/g, ''))],
    ['resumen', cv.summary.trim().length >= 60],
    ['experiencia', cv.experience.length > 0 || cv.projects.length > 0],
    ['educación', cv.education.length > 0],
    ['habilidades', cv.skills.some((group) => group.items.length > 0)],
  ];
  const missing = checks.filter(([, ok]) => !ok).map(([name]) => name);
  if (missing.length) {
    suggestions.push({
      severity: 'high',
      message: `Completa: ${list(missing)}. Los ATS buscan esos campos por separado.`,
    });
  }
  return category(
    'sections',
    'Secciones',
    (checks.length - missing.length) / checks.length,
    20,
    missing.length ? `Falta ${list(missing)}` : 'Completas',
  );
}

function scoreImpact(
  cv: CvDocumentDto,
  suggestions: AtsSuggestionDto[],
): AtsCategoryDto {
  const bullets = allBullets(cv);
  const measured = bullets.filter((bullet) => /\d/.test(bullet)).length;
  const ratio = bullets.length ? measured / bullets.length : 0;
  if (ratio < TARGET_METRIC_RATIO) {
    suggestions.push({
      severity: 'medium',
      message: bullets.length
        ? `Solo ${measured} de ${bullets.length} logros tienen una cifra. Añade datos que puedas defender: volumen, tiempo, porcentaje o tamaño de equipo.`
        : 'Describe tu experiencia con logros en viñetas.',
    });
  }
  return category(
    'impact',
    'Impacto medible',
    Math.min(1, ratio / TARGET_METRIC_RATIO),
    20,
    `${measured} de ${bullets.length} logros con cifras`,
  );
}

function scoreFormat(
  cv: CvDocumentDto,
  suggestions: AtsSuggestionDto[],
): AtsCategoryDto {
  const words = fullText(cv).split(/\s+/).filter(Boolean).length;
  const longBullets = allBullets(cv).filter(
    (bullet) => bullet.length > MAX_BULLET_LENGTH,
  ).length;
  const undated = cv.experience.filter((job) => !job.start.trim()).length;
  const thin = cv.experience.filter((job) => !job.bullets.length).length;

  const issues = [
    longBullets && `${longBullets} viñeta(s) superan dos líneas; divídelas`,
    undated && `${undated} experiencia(s) sin fecha de inicio`,
    thin && `${thin} experiencia(s) sin logros`,
    words < 150 && 'el contenido es muy breve',
    words > 1000 && 'el contenido excede dos páginas',
  ].filter((issue): issue is string => Boolean(issue));

  issues.forEach((issue) =>
    suggestions.push({
      severity: 'low',
      message: `Claridad: ${issue}.`,
    }),
  );
  return category(
    'format',
    'Claridad y formato',
    Math.max(0, 1 - issues.length * 0.34),
    15,
    issues.length ? `${issues.length} punto(s) por revisar` : 'Sin problemas',
  );
}

function category(
  id: AtsCategoryDto['id'],
  label: string,
  ratio: number,
  max: number,
  detail: string,
): AtsCategoryDto {
  return { id, label, score: Math.round(ratio * max), max, detail };
}

function list(items: string[]): string {
  return new Intl.ListFormat('es').format(items);
}
