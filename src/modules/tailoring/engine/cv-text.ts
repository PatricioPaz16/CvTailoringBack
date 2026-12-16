import { CvDocumentDto } from '../dto/cv-document.dto';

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
