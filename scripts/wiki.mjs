// Génère les pages du wiki GitHub à partir de la base de connaissances du dépôt.
// Usage : node scripts/wiki.mjs <dossier de sortie>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'knowledge', 'badminton-base-connaissances.md');
const out = resolve(process.argv[2] ?? 'wiki-out');
const PAGE = 'Base-de-connaissances';

/** Ancre GitHub d'un titre : minuscules, ponctuation retirée, espaces remplacés par des tirets. */
export const slug = (title) =>
  title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}_ -]/gu, '')
    .replace(/ /g, '-');

/** Titres de niveau 2 (« ## 3. TECHNIQUE »), hors blocs de code. */
export function sections(markdown) {
  const found = [];
  let fenced = false;
  for (const line of markdown.split('\n')) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (fenced) continue;
    const m = /^## (\d+\. .+)$/.exec(line);
    if (m) found.push(m[1].trim());
  }
  return found;
}

const markdown = readFileSync(source, 'utf8');
const toc = sections(markdown)
  .map((t) => `- [${t}](${PAGE}#${slug(t)})`)
  .join('\n');

const home = `# Badminton Tactique

Wiki de l'application **Badminton Tactique** : saisie de matchs de badminton, statistiques, quiz et analyse vidéo.

## Base de connaissances

La [base de connaissances badminton](${PAGE}) rassemble les règles, la technique, la tactique, la préparation physique et mentale, la méthode d'analyse de match, et fait le lien avec les statistiques de l'application.

${toc}

---

> Ces pages sont **générées automatiquement** depuis \`knowledge/badminton-base-connaissances.md\` du dépôt. Pour les modifier, éditer ce fichier dans le dépôt : toute modification faite directement dans le wiki sera écrasée.
`;

mkdirSync(out, { recursive: true });
writeFileSync(join(out, `${PAGE}.md`), markdown);
writeFileSync(join(out, 'Home.md'), home);
console.log(`Pages générées dans ${out} : Home.md, ${PAGE}.md (${markdown.length} caractères)`);
