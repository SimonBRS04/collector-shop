# ADR-0003 — Exécuter le TypeScript directement avec Node.js, sans compilation

- **Date** : 2026-12-14
- **Statut** : accepté

## Contexte
Les services sont écrits en TypeScript. Classiquement, le code est d'abord compilé en JavaScript (dossier `dist/`) avant d'être exécuté. Depuis Node.js 22.18, et de façon stable dans Node.js 26 utilisé par le projet, Node exécute directement les fichiers `.ts` en retirant les annotations de type (*type stripping*).

## Décision
- Les services et `packages/shared` sont exécutés **directement depuis leurs sources TypeScript**, sans étape de compilation.
- TypeScript sert uniquement à **vérifier les types** (`npm run typecheck`, option `noEmit`), dans la pipeline et en local.
- `tsconfig.base.json` active `erasableSyntaxOnly` et `verbatimModuleSyntax` : le compilateur refuse toute syntaxe que Node ne sait pas retirer (ex. `enum`, propriétés de paramètre de constructeur).
- Les imports internes indiquent l'extension `.ts` (`import { x } from './config.ts'`), comme l'exige Node.

## Alternatives écartées
- **Compilation avec `tsc` vers `dist/`** : étape de build et dossier généré supplémentaires, code exécuté différent du code lu.
- **Exécuteur tiers (`tsx`, `ts-node`)** : dépendance supplémentaire à maintenir et à surveiller, sans bénéfice pour la taille du projet.

## Conséquences
- Le code lu est exactement le code exécuté : plus simple à comprendre et à modifier, images Docker plus légères.
- Node ne vérifie pas les types à l'exécution : `npm run typecheck` est un contrôle obligatoire de la pipeline.
- Node refuse le TypeScript situé sous `node_modules` : les paquets internes passent par les liens des workspaces npm, qui pointent vers `packages/` (vérifié par un essai le 14/12/2026).
