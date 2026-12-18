# Difficultés rencontrées

Problèmes rencontrés pendant le développement, leur cause et leur solution. Une difficulté qui a conduit à un choix d'architecture renvoie à son ADR ; les autres renvoient à la PR qui les corrige. Les difficultés du bac à sable sont décrites dans le [protocole d'expérimentation](protocole-experimentation.md#4-difficultés-rencontrées).

Chaque PR qui rencontre une difficulté ajoute sa ligne.

## Outillage

| Difficulté | Cause | Solution | Preuve |
|---|---|---|---|
| ESLint refuse de s'installer avec TypeScript 7 | typescript-eslint n'accepte que TypeScript < 6.1 | TypeScript figé en 6.0 ; les montées majeures de TypeScript sont ignorées par Dependabot | [ADR-0002](adr/0002-typescript-6-for-eslint-compatibility.md), PR #45, #59 |
| Dependabot propose TypeScript 7 | Mise à jour automatique d'une version majeure | La CI bloque la PR (installation impossible), PR fermée | PR #57, [capture](captures/pr-57-dependabot-typescript7-bloquee.png), [détail](captures/pr-57-dependabot-typescript7-detail.png) |
| Avertissement Vite « ESM chargé comme CommonJS » | Projet non déclaré comme module ES | `"type": "module"` dans `package.json` | PR #47 |
| Bibliothèque de métriques dépréciée | `prom-client` renommé `@prometheus-io/client` par l'organisation Prometheus | Remplacement, même API | PR #49 |
| Tests d'intégration en échec aléatoire (« Another migration is already running ») | Les fichiers de test tournent en parallèle et le verrou des migrations est commun à toute la base | Verrou désactivé dans les tests seulement (chaque fichier migre son propre schéma) ; conservé pour les vraies migrations | Ticket #12 (US-A0) |

## Sécurité et pipeline

| Difficulté | Cause | Solution | Preuve |
|---|---|---|---|
| La PR de release ne déclenche aucun contrôle | Une PR ouverte avec le jeton par défaut de GitHub Actions ne lance pas les workflows | Jeton personnel dédié `RELEASE_PLEASE_TOKEN` | PR #1 |
| Première version proposée en 1.0.0 | Comportement par défaut de release-please | Version initiale fixée à 0.1.0 | PR #3 |
| Action officielle gitleaks soumise à licence | Licence exigée pour les dépôts d'organisation | Binaire gitleaks téléchargé, empreinte SHA-256 vérifiée | [ADR-0004](adr/0004-run-gitleaks-binary-in-ci.md), PR #51 |
| gitleaks signale un secret dans le bac à sable | Faux positif : `5432/keycloak` (port et base d'une URL JDBC) | Alerte ignorée par son empreinte dans `.gitleaksignore`, règle conservée | [ADR-0004](adr/0004-run-gitleaks-binary-in-ci.md), PR #51 |
| Première analyse SonarQube : note de sécurité C | Manifestes du bac à sable sans limites de ressources ; `npm ci` et `curl` non durcis dans la CI | Bac à sable exclu (preuve figée), exigence reportée sur `infra/k8s/` ; `--ignore-scripts` et `--proto '=https'` | PR #52, [protocole](protocole-experimentation.md) |
| Les PR de Dependabot échoueraient sur SonarQube | Elles n'ont pas accès aux secrets Actions | `SONAR_TOKEN` enregistré aussi comme secret Dependabot | PR #53 |
| Alertes de vulnérabilité Dependabot inactives | Désactivées par défaut sur le dépôt | Alertes et correctifs de sécurité Dependabot activés | Paramètres du dépôt (15/12/2026) |
| Mot de passe écrit en dur dans la CI | PostgreSQL de test configuré avec un mot de passe dans `ci.yml` ; détecté par SonarQube (note de sécurité C) | PostgreSQL de CI sans mot de passe (connexion locale de confiance) | PR #62, [capture](captures/pr-62-sonarqube-mot-de-passe-bloque.png) |
| Route sans limitation de débit | Une route interrogeant la base pouvait être appelée sans limite (déni de service) ; détecté par CodeQL (gravité élevée) | Limitation de débit par client sur toutes les routes (`express-rate-limit`, 429) | PR #62 |
| Détection des e-mails potentiellement lente (ReDoS) | Une première expression régulière était signalée par le plugin de sécurité d'ESLint ; sa version simplifiée restait « super-linéaire » pour SonarQube (un texte piégé pouvait ralentir le serveur) | Recherche mot par mot, avec une expression ancrée au début et à la fin du mot : temps linéaire | PR #66 |
| Faux mot de passe « en dur » signalé dans la CI | RabbitMQ de test protégé par un mot de passe aléatoire généré pendant le job ; SonarQube signale toute valeur affectée à une variable nommée `password`, sans voir qu'elle est générée (note de sécurité C) | Variable renommée `secret` : la valeur reste aléatoire, masquée dans les logs et absente du dépôt | PR #68 |

## Infrastructure

| Difficulté | Cause | Solution | Preuve |
|---|---|---|---|
| Vérification des jetons Keycloak impossible depuis un conteneur | L'émetteur du jeton est l'adresse publique (`localhost:8080`), les clés sont sur l'adresse interne (`keycloak:8080`) | Deux variables distinctes : `KEYCLOAK_ISSUER` et `KEYCLOAK_JWKS_URL` | PR #48 |
| Sonde de santé Keycloak impossible avec `curl` | L'image officielle ne contient pas `curl` | Requête HTTP envoyée par `bash` sur le port de gestion 9000 | PR #50 |
| Dependabot propose PostgreSQL 19 avec une CI verte | La CI ne démarre pas l'environnement complet ; une version majeure exige une migration des données | PR fermée, montées majeures de PostgreSQL ignorées ; limite de la CI notée | PR #55, #59 |
