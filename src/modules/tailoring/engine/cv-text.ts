import { CvDocumentDto } from '../dto/cv-document.dto';

const PLACEHOLDER =
  /^\W*(?:no (?:especificad|indicad|disponible|aplica|consta)\w*|not (?:specified|available|provided|stated|applicable)|unspecified|unknown|desconocid[oa]|n\/?a|null|none)\W*$/i;

/** La IA a veces escribe "No especificado" en vez de dejar el dato vacío. */
export function withoutPlaceholders<T extends object>(data: T): T {
  return JSON.parse(JSON.stringify(data), (_, value: unknown) =>
    typeof value === 'string' && PLACEHOLDER.test(value) ? '' : value,
  ) as T;
}

export function allBullets(cv: CvDocumentDto): string[] {
  return cv.experience.flatMap((job) => job.bullets);
}

/** Partes del CV donde se demuestra algo, no solo se enumera. */
export function evidenceText(cv: CvDocumentDto): string {
  return [
    cv.summary,
    ...cv.experience.flatMap((job) => [job.role, ...job.bullets]),
    ...cv.projects.flatMap((p) => [p.name, p.description, ...p.tech]),
  ].join('\n');
}

export function fullText(cv: CvDocumentDto): string {
  return [
    cv.contact.headline,
    evidenceText(cv),
    ...cv.experience.map((job) => job.company),
    ...cv.skills.flatMap((group) => [group.name, ...group.items]),
    ...cv.education.flatMap((e) => [e.degree, e.institution, e.details]),
    ...cv.languages.map((l) => `${l.name} ${l.level}`),
    ...cv.extras.flatMap((extra) => [extra.title, ...extra.items]),
  ].join('\n');
}
