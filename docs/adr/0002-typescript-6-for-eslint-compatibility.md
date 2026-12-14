# ADR-0002 — TypeScript 6.0 plutôt que TypeScript 7

- **Date** : 2026-12-14
- **Statut** : accepté

## Contexte
TypeScript 7 (portage natif, juillet 2026) a été installé lors de la mise en place de l'outillage. L'ajout d'ESLint impose **typescript-eslint**, seul moyen pour ESLint d'analyser du TypeScript. En décembre 2026, sa version 8.75 n'accepte que `typescript >=4.8.4 <6.1.0` : avec TypeScript 7, l'installation échoue et ESLint ne peut pas analyser le code.

## Décision
Figer TypeScript sur la branche **6.0** (`~6.0`) tant que typescript-eslint ne prend pas en charge TypeScript 7.

## Alternatives écartées
- **TypeScript 7 sans typescript-eslint** : plus de règles de qualité ni de sécurité sur le code TypeScript, incompatible avec la politique qualité (indicateur 3).
- **Remplacer ESLint par un autre analyseur** : outil non vu en formation, intégration SonarQube Cloud et règles de sécurité moins établies.

## Conséquences
- Compilation plus lente qu'avec TypeScript 7, sans impact notable à la taille du POC.
- Dependabot proposera TypeScript 7 : la mise à jour sera acceptée dès que typescript-eslint l'autorisera.
