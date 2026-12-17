import { readFileSync } from 'fs';
import { join } from 'path';
import { TailoredContentDto } from '../dto/tailored-content.dto';
import { scoreCv } from './ats-scorer';
import { parseCvByRules } from './cv-rules';
import { withoutPlaceholders } from './cv-text';
import { applyTailoring } from './integrity-guard';
import { analyzeOfferByRules } from './offer-rules';
import { reorderByRelevance } from './rules-tailoring';
import { recommendTemplate } from './template-advisor';
import {
  containsTerm,
  detectLanguage,
  mentions,
  normalize,
} from './text-match';

const fixture = (name: string) =>
  readFileSync(join(__dirname, '../../../../test/fixtures', name), 'utf8');
const cvText = fixture('cv-es.txt');
const cv = parseCvByRules(cvText);
const offer = analyzeOfferByRules(fixture('offer-es.txt'));

describe('text matching', () => {
  it('respects word boundaries, accents and synonyms', () => {
    expect(containsTerm(normalize('Uso JavaScript'), 'Java')).toBe(false);
    expect(containsTerm(normalize('Backend en C#.'), 'C')).toBe(false);
    expect(containsTerm(normalize('Auditorías internas'), 'auditoría')).toBe(
      true,
    );
    expect(mentions(normalize('Despliegue en K8s'), 'Kubernetes')).toBe(true);
    expect(mentions(normalize('Un presupuesto'), 'Presupuestos')).toBe(true);
    expect(mentions(normalize('kuber-\nnetes'), 'Kubernetes')).toBe(true);
  });

  it('detects the language', () => {
    expect(detectLanguage(cvText)).toBe('es');
    expect(
      detectLanguage('We are looking for a developer to work with the team'),
    ).toBe('en');
  });
});

it('blanks placeholders but keeps real text', () => {
  expect(
    withoutPlaceholders({
      a: 'No especificado',
      b: ['N/A', 'Nadia'],
      c: 'None.',
    }),
  ).toEqual({ a: '', b: ['', 'Nadia'], c: '' });
});

describe('rule-based parsing', () => {
  it('structures a plain-text CV', () => {
    expect(cv.contact).toMatchObject({
      fullName: 'Lucía Ferrer Salas',
      headline: 'Desarrolladora Full Stack',
      email: 'lucia.ferrer@example.com',
      phone: '+51 987 654 321',
      location: 'Lima, Perú',
    });
    expect(cv.contact.links).toHaveLength(2);
    expect(cv.experience).toHaveLength(2);
    expect(cv.experience[0]).toMatchObject({
      role: 'Desarrolladora Full Stack',
      company: 'Nórdica Logística',
      start: 'Marzo 2022',
      end: 'Actualidad',
    });
    expect(cv.experience[0].bullets).toHaveLength(4);
    expect(cv.education[0]).toMatchObject({ start: '2015', end: '2019' });
    expect(cv.skills.map((g) => g.name)).toEqual([
      'Lenguajes',
      'Frameworks',
      'Herramientas',
    ]);
    expect(cv.languages[1]).toEqual({ name: 'Inglés', level: 'B2' });
    expect(cv.extras[0].items).toEqual(['Scrum Foundation, 2021']);
  });

  it('separates required from preferred keywords', () => {
    const importance = (term: string) =>
      offer.keywords.find((k) => k.term === term)?.importance;
    expect(importance('Kubernetes')).toBe('required');
    expect(importance('AWS')).toBe('preferred');
    expect(offer).toMatchObject({ seniority: 'senior', sector: 'technology' });
    expect(recommendTemplate(offer, 'es')).toMatchObject({
      templateId: 'technical',
      showPhoto: true,
    });
  });
});

describe('ATS score', () => {
  it('reports real gaps', () => {
    const report = scoreCv(cv, offer.keywords);
    expect(report.missingRequired).toContain('Kubernetes');
    expect(report.matched).toEqual(
      expect.arrayContaining(['Angular', 'NestJS']),
    );
    expect(report.score).toBeGreaterThan(50);
    expect(report.score).toBeLessThan(100);
  });

  it('survives an empty CV and an offer without keywords', () => {
    const empty = parseCvByRules('');
    expect(scoreCv(empty, []).score).toBeLessThan(30);
  });

  it('reordering never adds or removes content', () => {
    const sorted = reorderByRelevance(cv, offer.keywords);
    expect(sorted.experience[0].bullets.slice().sort()).toEqual(
      cv.experience[0].bullets.slice().sort(),
    );
    expect(sorted.skills.flatMap((g) => g.items).sort()).toEqual(
      cv.skills.flatMap((g) => g.items).sort(),
    );
  });
});

describe('integrity guard', () => {
  const tailored: TailoredContentDto = {
    matches: [],
    headline: 'Desarrolladora Full Stack Angular / NestJS',
    summary:
      'Desarrolladora web con Angular y NestJS. Experta en Kubernetes. Más de 7 años de experiencia.',
    experience: [
      {
        index: 0,
        bullets: [
          {
            source: 2,
            text: 'Optimicé consultas PostgreSQL y bajé la carga de 9 a 3 segundos.',
          },
          {
            source: 0,
            text: 'Desarrollé el panel en Angular, desplegado en Kubernetes.',
          },
          { source: 1, text: 'Migré 45 servicios a NestJS.' },
          { source: 1, text: 'Duplicado.' },
          { source: 99, text: 'Viñeta inventada.' },
        ],
      },
    ],
    projects: [{ index: 7, description: 'Proyecto inventado' }],
    skills: [{ name: 'Frontend', items: ['Angular', 'TypeScript', 'GraphQL'] }],
    changes: [],
  };
  const { cv: result, discarded } = applyTailoring(
    cv,
    tailored,
    offer.keywords,
    cvText,
  );

  it('keeps backed rewrites and reverts unbacked ones', () => {
    const original = cv.experience[0].bullets;
    expect(result.experience[0].bullets).toEqual([
      'Optimicé consultas PostgreSQL y bajé la carga de 9 a 3 segundos.',
      original[0],
      original[1],
      original[3],
    ]);
    expect(result.summary).toBe('Desarrolladora web con Angular y NestJS.');
    expect(discarded.join()).toMatch(/Kubernetes.*45.*GraphQL/s);
  });

  it('accepts a concept proven by a literal quote, never a tool name', () => {
    const term = (name: string) => ({
      term: name,
      aliases: [],
      kind: 'hard' as const,
      importance: 'required' as const,
    });
    const propose = (evidence: string) =>
      applyTailoring(
        cv,
        {
          ...tailored,
          summary: 'Hago mejora de rendimiento. Uso Meta Ads.',
          matches: [
            { requirement: 'mejora de rendimiento', evidence },
            { requirement: 'Meta Ads', evidence },
          ],
        },
        [term('mejora de rendimiento'), term('Meta Ads')],
        cvText,
      ).cv.summary;
    expect(propose('Reduje de 9 a 3 segundos la carga')).toBe(
      'Hago mejora de rendimiento.',
    );
    expect(propose('Una cita que no está en el CV')).toBe(cv.summary);
  });

  it('shows the exact wording of the offer next to an equivalent skill', () => {
    const { cv: renamed } = applyTailoring(
      cv,
      {
        ...tailored,
        skills: [{ name: 'Stack', items: ['TypeScript', 'SQL'] }],
      },
      [
        { term: 'TS', aliases: [], kind: 'hard', importance: 'required' },
        {
          term: 'MySQL',
          aliases: ['SQL'],
          kind: 'hard',
          importance: 'required',
        },
      ],
      cvText,
    );
    expect(renamed.skills[0].items).toEqual(['TS (TypeScript)', 'SQL']);
  });

  it('never changes facts nor loses content', () => {
    expect(result.experience.map((e) => [e.company, e.role, e.start])).toEqual(
      cv.experience.map((e) => [e.company, e.role, e.start]),
    );
    expect(result.projects).toEqual(cv.projects);
    const items = result.skills.flatMap((g) => g.items);
    expect(items).not.toContain('GraphQL');
    expect(items).toEqual(
      expect.arrayContaining(cv.skills.flatMap((g) => g.items)),
    );
  });
});
