import { CvDocumentDto } from '../dto/cv-document.dto';
import { OfferKeywordDto } from '../dto/offer-analysis.dto';
import { TailoredContentDto } from '../dto/tailored-content.dto';
import { HARD_TERMS } from './offer-rules';
import { mentions, normalize } from './text-match';

/** Número suelto: ignora los que forman parte de un nombre (K8s, OAuth2). */
const NUMBER = /(?<![\p{L}\d])\d[\d.,]*/gu;

function numbersIn(text: string): string[] {
  return (text.match(NUMBER) ?? []).map((n) => n.replace(/[.,]/g, ''));
}

/**
 * Última barrera contra alucinaciones. La IA solo propone redacción; empresas,
 * cargos, fechas y títulos se toman siempre de `source`. Una frase que introduce
 * una cifra o una tecnología de la oferta sin respaldo vuelve a su versión original.
 */
export function applyTailoring(
  source: CvDocumentDto,
  tailored: TailoredContentDto,
  keywords: OfferKeywordDto[],
  evidence: string,
): { cv: CvDocumentDto; discarded: string[] } {
  const known = normalize(evidence);
  const knownNumbers = new Set(numbersIn(evidence));
  const hardTerms = keywords
    .filter((k) => k.kind === 'hard')
    .map((k) => k.term);
  const unbacked = [
    ...new Map(
      [...hardTerms, ...HARD_TERMS].map((term) => [normalize(term), term]),
    ).values(),
  ].filter((term) => !mentions(known, term));
  const discarded = new Set<string>();

  const isBacked = (text: string): boolean => {
    const normalized = normalize(text);
    const problems = [
      ...unbacked
        .filter((term) => mentions(normalized, term))
        .map((term) => `"${term}" no figura en tu CV`),
      ...numbersIn(text)
        .filter((n) => !knownNumbers.has(n))
        .map((n) => `la cifra ${n} no figura en tu CV`),
    ];
    problems.forEach((problem) => discarded.add(problem));
    return problems.length === 0;
  };

  const rewrite = (proposal: string, original: string) =>
    proposal.trim() && isBacked(proposal) ? proposal.trim() : original;

  const summary = tailored.summary
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => sentence && isBacked(sentence))
    .join(' ');

  const experience = source.experience.map((job, index) => {
    const proposal = tailored.experience.find((e) => e.index === index);
    if (!proposal) return job;
    const used = new Set<number>();
    const bullets: string[] = [];
    for (const { source: from, text } of proposal.bullets) {
      const original = job.bullets[from];
      if (original === undefined || used.has(from)) continue;
      used.add(from);
      bullets.push(rewrite(text, original));
    }
    // Lo que la IA omitió se conserva: borrar contenido es decisión de la persona.
    return {
      ...job,
      bullets: [...bullets, ...job.bullets.filter((_, i) => !used.has(i))],
    };
  });

  const projectOrder = [
    ...new Set(
      tailored.projects
        .map((p) => p.index)
        .filter((i) => source.projects[i] !== undefined),
    ),
  ];
  const projects = [
    ...projectOrder,
    ...source.projects
      .map((_, i) => i)
      .filter((i) => !projectOrder.includes(i)),
  ].map((i) => {
    const original = source.projects[i];
    const proposal = tailored.projects.find((p) => p.index === i);
    return {
      ...original,
      description: rewrite(proposal?.description ?? '', original.description),
    };
  });

  return {
    cv: {
      ...source,
      contact: {
        ...source.contact,
        headline: rewrite(tailored.headline, source.contact.headline),
      },
      summary: summary || source.summary,
      experience,
      projects,
      skills: tailorSkills(source, tailored, known, discarded),
    },
    discarded: [...discarded],
  };
}

function tailorSkills(
  source: CvDocumentDto,
  tailored: TailoredContentDto,
  known: string,
  discarded: Set<string>,
): CvDocumentDto['skills'] {
  const seen = new Set<string>();
  const groups = tailored.skills.map((group) => ({
    name: group.name,
    items: group.items.filter((item) => {
      const key = normalize(item).trim();
      if (!key || seen.has(key)) return false;
      if (!mentions(known, item)) {
        discarded.add(`"${item}" no figura en tu CV`);
        return false;
      }
      seen.add(key);
      return true;
    }),
  }));

  const listed = normalize([...seen].join('\n'));
  const omitted = source.skills.map((group) => ({
    name: group.name,
    items: group.items.filter((item) => !mentions(listed, item)),
  }));
  for (const group of omitted) {
    const target = groups.find(
      (g) => normalize(g.name) === normalize(group.name),
    );
    if (target) target.items.push(...group.items);
    else groups.push(group);
  }
  return groups.filter((group) => group.items.length > 0);
}
