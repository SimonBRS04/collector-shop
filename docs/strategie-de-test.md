# Politique et stratégie de test — Collector.shop

Ce document suit la démarche *politique → stratégie → plan*. La politique fixe les règles communes, la stratégie les applique aux risques du POC, le plan organise une campagne sur une version donnée. Vocabulaire qualité : ISO/IEC 25010:2023.

- **Propriétaire** : Lead Developer. **Révision** : à la fin de chaque jalon (M1 à M6) et après tout incident.
- **Indicateurs qualité** : les cinq indicateurs définis en phase 1 (voir la section 1.6).

---

## Partie 1 — Politique de test

### 1.1 Vision et périmètre
Un défaut ne doit jamais atteindre `main` sans avoir été détecté par un contrôle automatique. La politique s'applique à tout le code du dépôt : services, paquet partagé, front, infrastructure et workflows.

### 1.2 Objectifs qualité (ISO/IEC 25010:2023)
| Priorité | Caractéristique | Pourquoi pour Collector.shop |
|---|---|---|
| 1 | Sécurité | Comptes, rôles acheteur / vendeur / admin, interdiction d'échanger des coordonnées |
| 2 | Adéquation fonctionnelle | Mise en vente contrôlée automatiquement, changement de prix notifié |
| 3 | Fiabilité | Un événement de prix perdu = un acheteur non prévenu ou une fraude non détectée |
| 4 | Efficacité des performances | Catalogue public consulté par tous les visiteurs |
| 5 | Maintenabilité | Équipe de trois développeurs, règles métier appelées à évoluer |

### 1.3 Principes directeurs
1. **Tester tôt** : chaque user story porte ses critères d'acceptation (*Étant donné / Quand / Alors*) avant le code.
2. **Tout changement passe par une PR** : la pipeline le vérifie, aucun push direct sur `main`.
3. **Une règle métier = une fonction isolée + ses tests unitaires**, valeurs aux limites comprises.
4. **Chaque correction est confirmée** (le cas en échec repasse) **et suivie de la non-régression** (toute la suite est rejouée à chaque PR).
5. **On automatise ce qui est répétable** ; les parcours visuels et l'exploration restent manuels.

### 1.4 Contrôles et preuves attendus
| Contrôle | Règle | Preuve conservée |
|---|---|---|
| Format, lint, typage, tests | Toujours bloquants | Journal du job *Quality* |
| Couverture | ≥ 80 %, sinon les tests échouent | Rapport LCOV (artefact) |
| SonarQube Cloud | Porte qualité « Sonar way » sur le nouveau code | Tableau de bord SonarQube |
| CodeQL | Alerte de sécurité élevée ou critique bloquante | Onglet *Security* |
| Dépendances, secrets | Selon `SECURITY.md` (npm audit, gitleaks) | Journal du job *Security* |

### 1.5 Responsabilités
| Activité | Responsable |
|---|---|
| Écrire et entretenir les tests, corriger les défauts | Développeur de la fonctionnalité |
| Relire la PR et les preuves | Un autre développeur |
| Tenir la politique et la stratégie à jour, qualifier les anomalies | Lead Developer |
| Valider l'attendu métier, accepter un risque résiduel, décider d'une livraison | Direction (porteurs du produit), sur proposition du Lead Developer |

Dans le POC, réalisé par une seule personne, la relecture par un second développeur ne peut pas avoir lieu : `main` exige une PR et des contrôles verts, mais aucune approbation. Avec l'équipe complète, une approbation sera exigée.

### 1.6 Processus, dérogations et indicateurs
- **Processus** : exigence → critères d'acceptation → tests → PR → contrôles verts → fusion → version candidate → campagne → décision.
- **Dérogation** : uniquement via `SECURITY.md` (propriétaire, justification, mesure compensatoire, échéance). Aucun contrôle n'est désactivé pour faire passer une PR.

| # | Indicateur | ISO/IEC 25010 | Seuil |
|---|---|---|---|
| 1 | Taux de réussite des tests d'acceptation | Adéquation fonctionnelle | 100 % |
| 2 | Couverture du code | Fiabilité, maintenabilité | ≥ 80 % |
| 3 | Dette technique et duplication | Maintenabilité | Note A, < 3 % |
| 4 | Vulnérabilités | Sécurité | Selon `SECURITY.md` |
| 5 | p95 et taux d'erreur sous charge (k6) | Efficacité des performances, fiabilité | p95 < 500 ms, erreurs < 1 % |

---

## Partie 2 — Stratégie de test du POC

### 2.1 Contexte et périmètre
- **Produit** : trois services Node.js / TypeScript (`catalog`, `notification`, `fraud`), PostgreSQL, RabbitMQ, Keycloak, mini front React ; déploiement Minikube derrière un Ingress HTTPS.
- **Dans le périmètre** : mise en vente d'un article (US-A0 à A3) et changement de prix (US-B1 à B4).
- **Exclus** (hors POC) : paiement, chat, recommandations, e-mails réels.
- **Hypothèses** : un seul nœud Kubernetes, données de test générées, utilisateurs de test du realm `collector`.

### 2.2 Risques et priorités
Échelles paires, sans valeur centrale, pour obliger à trancher :
- **Impact (I)** : 1 négligeable · 2 limité · 3 important · 4 critique.
- **Probabilité (P)** : 1 rare · 2 possible · 3 probable · 4 quasi certaine.
- **Priorité = I × P** : **élevée** de 8 à 16 · **moyenne** de 4 à 6 · **faible** de 1 à 3.

| Fonction | Risque | I | P | Priorité | Réponse |
|---|---|---|---|---|---|
| Dépendances | Vulnérabilité connue dans une bibliothèque | 4 | 3 | **12 — élevée** | npm audit, Dependabot, CodeQL, Trivy |
| Contrôle des articles | Coordonnées publiées malgré l'interdiction | 3 | 3 | **9 — élevée** | Tests unitaires par règle, valeurs aux limites |
| Autorisation | Un vendeur modifie l'article d'un autre | 4 | 2 | **8 — élevée** | Tests d'acceptation 403 sur chaque route protégée |
| Anti-fraude | Variation anormale non détectée | 4 | 2 | **8 — élevée** | Valeurs aux limites 50 % / 50,01 %, hausse et baisse |
| Changement de prix | Événement perdu, acheteur non prévenu | 3 | 2 | 6 — moyenne | Intégration RabbitMQ, test du consommateur arrêté |
| Catalogue | Lenteur sous charge | 2 | 3 | 6 — moyenne | k6 sur le POC, autoscaling |
| Notifications | Événement reçu deux fois, double notification | 2 | 3 | 6 — moyenne | Test d'idempotence (même `eventId` deux fois) |
| Authentification | Accès sans jeton ou avec un jeton falsifié | 4 | 1 | 4 — moyenne | Tests du middleware JWT (fait : 14 tests) |

### 2.3 Approche et couverture
| Niveau | Ce qu'on vérifie | Outil | Exécution |
|---|---|---|---|
| Unitaire | Règles métier isolées | Vitest | Automatique (PR) |
| Intégration | Base de données, RabbitMQ, middlewares HTTP | Vitest + Supertest, PostgreSQL et RabbitMQ réels | Automatique (PR) |
| Système | Application assemblée dans Minikube, parcours dans le navigateur | Parcours manuels, axe-core | Version candidate |
| Acceptation | Critères *Étant donné / Quand / Alors* des user stories | Vitest + Supertest sur l'API | Automatique (PR) et version candidate |
| Performance | p95 et erreurs sous charge, autoscaling | k6, Prometheus / Grafana | Version candidate |
| Sécurité | Code, dépendances, secrets, images, application déployée | CodeQL, SonarQube, npm audit, gitleaks, Trivy, OWASP ZAP | PR, hebdomadaire, version candidate |

**Techniques de conception** : partitions d'équivalence et valeurs aux limites sur chaque règle chiffrée.

| Règle | Valeurs testées | Attendu |
|---|---|---|
| Description ≥ 50 caractères | 49 / 50 / 51 | Rejet / accepté / accepté |
| Prix > 0 | 0 / 0,01 | Rejet / accepté |
| Frais de port ≥ 0 | -0,01 / 0 | Rejet / accepté |
| Au moins une photo | 0 / 1 | Rejet / accepté |
| Alerte si variation > 50 % (hausse ou baisse) | 50 % / 50,01 % | Pas d'alerte / alerte |

**Matrice de couverture** : chaque user story référence ses tests d'acceptation ; chaque test d'acceptation porte l'identifiant de la story dans son nom (ex. `US-A2 — rejects a 49-character description`). Le rapport Vitest suffit ainsi à relier exigence, test et résultat.

### 2.4 Automatisation et outils
```mermaid
flowchart LR
    PR[Pull request] --> Q[Quality<br/>format, lint, typage,<br/>tests + couverture]
    PR --> S[Security<br/>gitleaks, npm audit]
    PR --> C[CodeQL]
    Q --> SQ[SonarQube<br/>porte qualité]
    Q & S & C & SQ --> M{Fusion<br/>autorisée ?}
    W[Chaque semaine] --> C
    W --> D[Dependabot]
    V[Version candidate<br/>Minikube] --> A[Acceptation,<br/>k6, ZAP, Trivy]
```
Un échec bloque la fusion : les contrôles *Validate PR title*, *Quality*, *Security* et *SonarQube* sont obligatoires sur `main`, et CodeQL bloque les alertes élevées ou critiques. Les rapports sont publiés même en cas d'échec.

### 2.5 Environnements, données et ressources
| Environnement | Usage | Données |
|---|---|---|
| Poste du développeur | Développement, tests locaux | `docker compose` (`npm run dev:up`), mots de passe générés |
| GitHub Actions | Contrôles de PR | Données créées et nettoyées par chaque test |
| Minikube (`collector-poc`) | Version candidate, charge, démonstration | Utilisateurs de test du realm, jeu de données chargé avant la campagne |

Limite connue : un seul poste de 16 Go pour Minikube et la génération de charge ; les mesures k6 sont répétées et comparées (médiane).

### 2.6 Critères et anomalies
| Critère | Condition |
|---|---|
| Entrée de campagne | Version identifiée (tag), pipeline verte, environnement *healthy*, données chargées |
| Réussite d'un cas | Résultat observé = résultat attendu, preuve jointe |
| Sortie de campagne | 100 % des tests d'acceptation réussis, indicateurs 2 à 5 dans les seuils, aucune anomalie bloquante ouverte |
| Suspension | Environnement indisponible ou anomalie bloquante empêchant de poursuivre |

Les anomalies sont saisies avec le modèle de ticket *Anomalie*, qui sépare la **gravité** (impact : bloquante, majeure, mineure) de la **priorité** (urgence : P1, P2, P3). Une anomalie corrigée est confirmée sur le cas en échec, puis la suite complète est rejouée.

### 2.7 Jalons et risques de campagne
| Jalon | Activités de test |
|---|---|
| M2 — Mise en vente | Tests unitaires, d'intégration et d'acceptation de l'Epic A |
| M3 — Changement de prix | Idem pour l'Epic B ; consommateur arrêté, doublon d'événement |
| M4 — Front | Parcours dans le navigateur, FR / EN, accessibilité (axe-core) |
| M5 — Déploiement | Campagne sur la version candidate : acceptation, k6, Trivy |
| M6 — Sécurité | OWASP ZAP, plan de remédiation, bilan des indicateurs |

| Risque de campagne | Réponse |
|---|---|
| Poste saturé pendant la charge | Profil k6 adapté, Grafana limité en mémoire, mesures répétées |
| Environnement Minikube instable | Sondes de santé, redéploiement scripté, vidéo de secours pour la soutenance |
| Données de test incohérentes | Jeu de données rechargé avant chaque campagne |

### 2.8 Rapports, responsabilités et révision
- **Rapports** : journaux GitHub Actions, rapport de couverture, SonarQube Cloud, onglet *Security*, résumé k6 ; bilan de campagne dans `docs/`.
- **Faisabilité vérifiée** (étape « provoquer un échec connu ») :
  - test volontairement faux → PR #52 bloquée, puis corrigée et fusionnée ([fusion bloquée](captures/pr-52-rouge-fusion-bloquee.png), [détail](captures/pr-52-rouge-detail-test.png)) ;
  - mise à jour TypeScript 7 proposée par Dependabot → bloquée automatiquement, PR #57 fermée ([PR](captures/pr-57-dependabot-typescript7-bloquee.png), [détail](captures/pr-57-dependabot-typescript7-detail.png)).
- **Révision** : à chaque fin de jalon ; la politique est révisée si un changement concerne tout le projet.

---

## Partie 3 — Modèle de plan de test (par campagne)

| Rubrique | Contenu |
|---|---|
| Version testée | Tag et SHA du commit |
| Périmètre | User stories couvertes, exclusions |
| Calendrier et responsables | Dates, responsable de chaque cas |
| Environnement et données | Minikube `collector-poc`, jeu de données |
| Cas exécutés | Identifiants (`US-A2-01`…), résultat : réussi / échoué / bloqué / non exécuté, preuve |
| Anomalies | Tickets ouverts, gravité, priorité |
| Bilan et décision | Indicateurs mesurés, risques résiduels, décision de livraison et décideur |
