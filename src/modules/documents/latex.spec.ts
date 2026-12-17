import { isLatex, latexToText } from './latex';

const tex = String.raw`\documentclass[letterpaper,11pt]{article}
\usepackage[empty]{fullpage} % 0.5in
\newcommand{\resumeItem}[1]{\item\small{{#1 \vspace{-2pt}}}}
\begin{document}
\begin{center}
  \textbf{\Huge \scshape Ana L\'opez Mu\~noz} \\ \vspace{1pt}
  \small 600-111-222 $|$ \href{mailto:ana@x.com}{\underline{ana@x.com}} $|$
  \href{https://linkedin.com/in/ana}{\underline{linkedin.com/in/ana}} $|$ \href{https://ana.dev}{Web}
\end{center}
% comentario oculto
\section{Experiencia}
  \resumeSubHeadingListStart
    \resumeSubheading
      {Desarrolladora}{Jun. 2020 -- Actualidad}
      {Log\'{\i}stica \& Cia}{Madrid}
      \resumeItemListStart
        \resumeItem{Reduje un 85\% la carga con \textbf{C\#} y \emph{SQL}}
      \resumeItemListEnd
\begin{itemize}[leftmargin=0.15in]
  \item Migr\'e 12 servicios
\end{itemize}
\section*{Habilidades}
\begin{tabular*}{0.97\textwidth}[t]{l@{\extracolsep{\fill}}r}
 \textbf{Lenguajes}{: Java, Python} \\
\end{tabular*}
\end{document}`;

describe('latexToText', () => {
  const lines = latexToText(tex)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  it('keeps the visible résumé and drops the markup', () => {
    expect(isLatex(tex)).toBe(true);
    expect(lines[0]).toBe('Ana López Muñoz');
    expect(lines).toEqual(
      expect.arrayContaining([
        'Experiencia',
        'Desarrolladora | Jun. 2020 – Actualidad | Logística & Cia | Madrid',
        '• Reduje un 85% la carga con C# y SQL',
        '• Migré 12 servicios',
        'Habilidades',
      ]),
    );
    const text = lines.join('\n');
    expect(text).toContain('https://linkedin.com/in/ana');
    expect(text).toContain('Web (https://ana.dev)');
    expect(text).toContain('Lenguajes: Java, Python');
    expect(text).not.toMatch(/comentario|mailto|[\\{}]|0\.15in|2pt/);
  });

  it('stays fast with deeply nested input', () => {
    const start = Date.now();
    latexToText('\\begin{document}' + '\\a{'.repeat(60_000));
    expect(Date.now() - start).toBeLessThan(2000);
  });
});
