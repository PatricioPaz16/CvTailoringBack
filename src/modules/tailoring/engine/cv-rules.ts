import { CvDocumentDto } from '../dto/cv-document.dto';
import { normalize } from './text-match';

type Section =
  | 'summary'
  | 'experience'
  | 'projects'
  | 'education'
  | 'skills'
  | 'languages'
  | 'extras';

const HEADINGS: [Section, RegExp][] = [
  [
    'summary',
    /^(?:resumen|perfil|sobre mi|acerca de mi|extracto|objetivo|summary|profile|about|about me|objective)(?: (?:profesional|professional|ejecutivo))?$|^professional (?:summary|profile)$/,
  ],
  [
    'experience',
    /^(?:experiencia|historial laboral|experience|employment|employment history|work history)(?: (?:laboral|profesional|de trabajo))?$|^(?:work|professional) experience$/,
  ],
  [
    'projects',
    /^(?:proyectos|projects)(?: (?:personales|destacados|relevantes))?$|^(?:personal|selected|key) projects$/,
  ],
  [
    'education',
    /^(?:educacion|formacion|estudios|education)(?: (?:academica|y formacion))?$|^academic background$/,
  ],
  [
    'skills',
    /^(?:habilidades|competencias|aptitudes|conocimientos|tecnologias|skills|technologies|stack)(?: (?:tecnicas|tecnicos|clave|tecnico|y herramientas))?$|^(?:technical|core|key) skills$/,
  ],
  ['languages', /^(?:idiomas|lenguas|languages)$/],
  [
    'extras',
    /^(?:certificaciones|certificados|cursos|premios|logros|voluntariado|publicaciones|referencias|intereses|certifications|certificates|courses|awards|volunteering|publications|interests)(?: .{0,30})?$/,
  ],
];

const BULLET = /^[•\-–*▪●◦·‣]\s*/;
const MONTH =
  '(?:ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic|jan|apr|aug|dec)[a-z]*\\.?';
const POINT = `(?:${MONTH}\\s+(?:de\\s+)?|\\d{1,2}/)?(?:19|20)\\d{2}`;
const DATES = new RegExp(
  `\\(?(${POINT})(?:\\s*(?:-|–|—|\\ba\\b|\\bto\\b|\\bhasta\\b)\\s*(${POINT}|presente|actualidad|actual|present|current|now|hoy))?\\)?`,
  'i',
);
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const PHONE = /\+?\d[\d\s().-]{7,}\d/;
const URL_PATTERN =
  /(?:https?:\/\/)?(?:www\.)?[\w-]+(?:\.[\w-]+)*\.(?:com|dev|io|net|org|me|app|co|pe|es|mx|ar|cl)\b(?:\/[^\s|,;]*)?/gi;

interface Entry {
  head: string[];
  start: string;
  end: string;
  bullets: string[];
}

/**
 * Lectura heurística para cuando no hay IA. Nunca inventa: lo que no reconoce
 * queda en el bloque más cercano para corregirlo en el editor.
 */
export function parseCvByRules(cvText: string): CvDocumentDto {
  const header: string[] = [];
  const sections: { type: Section; title: string; lines: string[] }[] = [];

  for (const raw of cvText.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const key = normalize(line)
      .replace(/[:.]+$/, '')
      .trim();
    const heading = HEADINGS.find(([, rule]) => rule.test(key));
    if (heading) {
      sections.push({
        type: heading[0],
        title: line.replace(/:$/, ''),
        lines: [],
      });
    } else {
      (sections.at(-1)?.lines ?? header).push(line);
    }
  }

  const linesOf = (type: Section) =>
    sections.filter((s) => s.type === type).flatMap((s) => s.lines);
  const { contact, rest } = parseHeader(header);

  return {
    contact,
    summary: [...rest, ...linesOf('summary')].join(' ').slice(0, 3000),
    experience: parseEntries(linesOf('experience')).map((entry) => {
      const [role, company, ...others] = splitHead(entry.head);
      return {
        role,
        company,
        location: '',
        start: entry.start,
        end: entry.end,
        bullets: [...others, ...entry.bullets],
      };
    }),
    projects: parseEntries(linesOf('projects')).map((entry) => ({
      name: entry.head[0] ?? '',
      url: '',
      description: [...entry.head.slice(1), ...entry.bullets].join('\n'),
      tech: [],
    })),
    education: parseEntries(linesOf('education')).map((entry) => {
      const [degree, institution, ...others] = splitHead(entry.head);
      return {
        degree,
        institution,
        start: entry.start,
        end: entry.end,
        details: [...others, ...entry.bullets].join('\n'),
      };
    }),
    skills: parseSkills(linesOf('skills')),
    languages: linesOf('languages')
      .flatMap((line) => line.replace(BULLET, '').split(/[,;|•]/))
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => {
        const [name, level = ''] = item.split(/\s*[:(–—-]\s*/);
        return { name, level: level.replace(/\)$/, '') };
      }),
    extras: sections
      .filter((s) => s.type === 'extras' && s.lines.length)
      .map(({ title, lines }) => ({
        title,
        items: lines.map((line) => line.replace(BULLET, '')),
      })),
  };
}

function parseHeader(header: string[]) {
  const all = header.join('\n');
  const email = all.match(EMAIL)?.[0] ?? '';
  const phone = all.match(PHONE)?.[0].trim() ?? '';
  const links = [
    ...new Set(all.replace(EMAIL, '').match(URL_PATTERN) ?? []),
  ].map((url) => ({
    label: /linkedin/i.test(url)
      ? 'LinkedIn'
      : /github/i.test(url)
        ? 'GitHub'
        : 'Web',
    url: /^https?:/i.test(url) ? url : `https://${url}`,
  }));
  const fragments = header
    .flatMap((line) => line.split(/\s*[|·•]\s*|\s{3,}/))
    .map((part) =>
      part
        .replace(EMAIL, '')
        .replace(PHONE, '')
        .replace(URL_PATTERN, '')
        .replace(
          /^(?:email|correo|tel[eé]fono|tel|phone|linkedin|github|web)\s*:?\s*$/i,
          '',
        )
        .trim(),
    )
    .filter((part) => /\p{L}/u.test(part));

  const [fullName = '', ...others] = fragments;
  const location =
    others.find((part) => /^[\p{L} .]{2,40},\s*[\p{L} .]{2,40}$/u.test(part)) ??
    '';
  const free = others.filter((part) => part !== location);
  const headline = free[0] && free[0].length <= 120 ? free[0] : '';

  return {
    contact: { fullName, headline, email, phone, location, links },
    rest: headline ? free.slice(1) : free,
  };
}

function parseEntries(lines: string[]): Entry[] {
  const entries: Entry[] = [];
  const startsEntry = (index: number) =>
    lines
      .slice(index, index + 2)
      .some((line) => !BULLET.test(line) && DATES.test(line));

  lines.forEach((line, index) => {
    let entry = entries.at(-1);
    if (BULLET.test(line)) {
      if (!entry) entries.push((entry = newEntry()));
      entry.bullets.push(line.replace(BULLET, ''));
      return;
    }

    const dates = line.length < 160 ? line.match(DATES) : null;
    const isComplete =
      entry !== undefined && (entry.bullets.length > 0 || entry.start !== '');
    if (!entry || (isComplete && (dates || startsEntry(index)))) {
      entries.push((entry = newEntry()));
    } else if (entry.bullets.length > 0) {
      // Viñeta partida en dos líneas por el PDF.
      entry.bullets[entry.bullets.length - 1] += ` ${line}`;
      return;
    } else if (line.length > 110) {
      entry.bullets.push(line);
      return;
    }

    if (dates) {
      entry.start = dates[1];
      entry.end = dates[2] ?? '';
    }
    const head = (dates ? line.replace(dates[0], '') : line)
      .replace(/^[\s|·,–—-]+|[\s|·,–—-]+$/g, '')
      .trim();
    if (head) entry.head.push(head);
  });
  return entries;
}

function newEntry(): Entry {
  return { head: [], start: '', end: '', bullets: [] };
}

/** "Cargo | Empresa" en una línea, o cargo y empresa en líneas separadas. */
function splitHead(head: string[]): string[] {
  const parts = head.flatMap((line, index) =>
    index === 0 ? line.split(/\s+[|·–—-]\s+|\s+@\s+/) : [line],
  );
  return [parts[0] ?? '', parts[1] ?? '', ...parts.slice(2)];
}

function parseSkills(lines: string[]): CvDocumentDto['skills'] {
  const split = (value: string) =>
    value
      .split(/[,;|•·]/)
      .map((item) => item.trim().replace(/\.$/, '').slice(0, 120))
      .filter(Boolean);
  const groups: CvDocumentDto['skills'] = [];
  const loose: string[] = [];
  for (const line of lines) {
    const text = line.replace(BULLET, '');
    const [, name, items] = text.match(/^([^:,]{2,50}):\s*(.+)$/) ?? [];
    if (name) groups.push({ name, items: split(items).slice(0, 60) });
    else loose.push(...split(text));
  }
  if (loose.length) groups.push({ name: '', items: loose.slice(0, 60) });
  return groups.slice(0, 20);
}
