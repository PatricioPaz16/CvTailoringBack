const MARKS: Record<string, string> = {
  "'": '́',
  '`': '̀',
  '^': '̂',
  '"': '̈',
  '~': '̃',
};
const ESCAPED = '%&#_$';
/** Entornos y ajustes de formato: ni el comando ni sus argumentos son contenido. */
const LAYOUT =
  /\\(?:begin|end|vspace|hspace|setlength|addtolength|fontsize|color|pagestyle|thispagestyle|input|include|includegraphics|rule)\*?(?:\[[^\][]*\])?(?:\{[^{}]*\})?(?:\[[^\][]*\])?(?:\{[^{}]*\})?/g;
/** Límite de anidamiento: evita coste cuadrático con un archivo malicioso. */
const MAX_DEPTH = 8;

export const isLatex = (text: string) =>
  /\\(?:documentclass|begin\{document\})/.test(text);

/** Deja el texto visible de un CV en LaTeX (Overleaf). No ejecuta macros. */
export function latexToText(source: string): string {
  const start = source.indexOf('\\begin{document}');
  let text = (start < 0 ? source : source.slice(start + 16))
    .split('\\end{document}')[0]
    .replace(/\\\\(?:\[[^\][]*\])?/g, '\n')
    // Los escapes se guardan aparte para no confundirlos con comentarios o columnas.
    .replace(/\\([%&#_$])/g, (_, c: string) =>
      String.fromCharCode(0xe000 + ESCAPED.indexOf(c)),
    )
    .replace(/%.*$/gm, '')
    .replace(
      /\\(['`^"~])\s*(?:\{\\?([a-zA-Z])\}|\\?([a-zA-Z]))/g,
      (_, mark: string, a?: string, b?: string) =>
        ((a ?? b) + MARKS[mark]).normalize('NFC'),
    )
    .replace(/\\c\{([cC])\}/g, (_, c: string) => (c === 'c' ? 'ç' : 'Ç'))
    .replace(/\\begin\{tabular[x*]?\}.*$/gm, '')
    .replace(LAYOUT, ' ')
    .replace(/\\hfill\b|&/g, ' | ')
    .replace(/\$/g, '')
    .replace(/~/g, ' ')
    .replace(/---?/g, '–');

  for (let depth = 0; depth < MAX_DEPTH; depth++) {
    const next = text
      .replace(
        /\\(?:text(?:bf|it|sc|tt|sf|rm|md|up)|underline|uline|emph|mbox)\s*\{([^{}]*)\}/g,
        '$1',
      )
      .replace(/\\href\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, link)
      .replace(/\\(?:sub)*section\*?\s*\{([^{}]*)\}/g, '\n\n$1\n')
      .replace(/\\textcolor\s*\{[^{}]*\}\s*\{([^{}]*)\}/g, '$1')
      // \resumeSubheading{Cargo}{Fechas}{Empresa}{Lugar} y macros parecidas
      .replace(
        /\\[a-zA-Z]+\*?((?:\s*\{[^{}\\]*\}){2,})/g,
        (_, args: string) =>
          `\n${[...args.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1].trim()).join(' | ')}\n`,
      )
      .replace(/\\[a-zA-Z]*[iI]tem\s*\{([^{}]*)\}/g, '\n• $1\n')
      .replace(/\\(?!href)[a-zA-Z]+\*?\s*\{([^{}\\]*)\}/g, '$1');
    if (next === text) break;
    text = next;
  }

  return text
    .replace(/\\item\b\s*(?:\[[^\][]*\])?/g, '\n• ')
    .replace(/\\[a-zA-Z]+\*?/g, ' ')
    .replace(/[{}\\]/g, '')
    .replace(/[-]/g, (c) => ESCAPED[c.charCodeAt(0) - 0xe000])
    .replace(/[ \t]+/g, ' ')
    .replace(/^ | $/gm, '')
    .replace(/^•\s*\n/gm, '• ');
}

function link(_: string, url: string, label: string): string {
  const visible = label.trim();
  if (url.startsWith('mailto:')) return visible;
  return url.includes(visible) ? url : `${visible} (${url})`;
}
