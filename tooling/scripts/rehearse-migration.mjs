// Répétition sans risque d'une migration : pour chaque test SQL, écrit un
// fichier « begin; <migration>; <test>; rollback; ». Rien n'est enregistré
// dans la base : la transaction est toujours annulée à la fin.
//
// Lancer : node tooling/scripts/rehearse-migration.mjs <migration.sql> <dossier de sortie> <tests.sql…>
// puis, pour chaque fichier produit :
//   pnpm exec supabase db query --remote --yes -f <fichier>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Retire le « begin; » et le « rollback; » propres au test. */
export function stripTransaction(sql) {
  return sql
    .split(/\r?\n/)
    .filter((line) => !/^\s*(begin|rollback)\s*;\s*$/i.test(line))
    .join("\n");
}

export function rehearsal(migrationSql, testSql) {
  return `begin;\n${migrationSql}\n\n${stripTransaction(testSql)}\nrollback;\n`;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
const [migration, outDir, ...tests] = isMain ? process.argv.slice(2) : [];
if (migration && outDir) {
  mkdirSync(outDir, { recursive: true });
  const migrationSql = readFileSync(migration, "utf8");
  for (const test of tests) {
    const out = join(outDir, `repetition-${basename(test)}`);
    writeFileSync(out, rehearsal(migrationSql, readFileSync(test, "utf8")));
    console.log(out);
  }
}
