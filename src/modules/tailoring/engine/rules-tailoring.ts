import { CvDocumentDto } from '../dto/cv-document.dto';
import { OfferKeywordDto } from '../dto/offer-analysis.dto';
import { matchesKeyword, normalize } from './text-match';

/** Sin IA solo se reordena: lo relevante primero, ni una palabra nueva. */
export function reorderByRelevance(
  cv: CvDocumentDto,
  keywords: OfferKeywordDto[],
): CvDocumentDto {
  const byHits = <T>(items: T[], text: (item: T) => string): T[] =>
    items
      .map((item) => {
        const normalized = normalize(text(item));
        return {
          item,
          hits: keywords.filter((k) => matchesKeyword(normalized, k)).length,
        };
      })
      .sort((a, b) => b.hits - a.hits)
      .map(({ item }) => item);

  return {
    ...cv,
    experience: cv.experience.map((job) => ({
      ...job,
      bullets: byHits(job.bullets, (bullet) => bullet),
    })),
    projects: byHits(cv.projects, (p) =>
      [p.name, p.description, ...p.tech].join(' '),
    ),
    skills: byHits(
      cv.skills.map((group) => ({
        ...group,
        items: byHits(group.items, (item) => item),
      })),
      (group) => group.items.join(', '),
    ),
  };
}
