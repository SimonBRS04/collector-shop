# ADR-0004 — Détecter les secrets avec le binaire gitleaks dans la CI

- **Date** : 2026-12-15
- **Statut** : accepté

## Contexte
`SECURITY.md` impose de bloquer toute fusion contenant un secret. gitleaks analyse l'historique Git complet à la recherche de mots de passe, jetons et clés. Deux façons de l'exécuter dans GitHub Actions : l'action officielle `gitleaks/gitleaks-action`, ou le binaire publié par le projet.

## Décision
- La CI télécharge le **binaire gitleaks** dans une **version figée** (8.30.1) et vérifie son **empreinte SHA-256** avant de l'exécuter : un fichier altéré est refusé.
- L'analyse porte sur **tout l'historique** (`fetch-depth: 0`) : un secret supprimé dans un commit ultérieur reste lisible dans Git.
- Les faux positifs sont déclarés **un par un** dans `.gitleaksignore`, par leur empreinte et avec leur justification. La règle de détection reste active pour tout le reste.

## Alternatives écartées
- **Action officielle `gitleaks-action`** : gratuite pour un compte personnel, mais elle exige une licence dès que le dépôt appartient à une organisation GitHub. Le passage du dépôt à l'entreprise casserait la pipeline.
- **Désactiver la règle `generic-api-key`** pour supprimer le faux positif : elle détecte aussi de vrais secrets, la protection serait affaiblie pour tout le dépôt.

## Conséquences
- Aucune dépendance à une licence ; la commande exécutée est visible dans le workflow.
- Mise à jour manuelle de la version et de l'empreinte (deux lignes de `ci.yml`).
- **Difficulté rencontrée** : la première analyse de l'historique a signalé `jdbc:postgresql://…:5432/keycloak` (`sandbox/02-keycloak/30-keycloak.yaml`). La suite `5432/keycloak` ressemble à une clé pour la règle générique, alors qu'il s'agit du port et du nom de la base ; le mot de passe est lu depuis un Secret Kubernetes. Sans traitement, la CI aurait échoué dès sa mise en place. Le faux positif est déclaré dans `.gitleaksignore`.
- Complément : la détection de secrets et la protection au push de GitHub (actives sur le dépôt) refusent un secret connu avant même son arrivée sur GitHub ; gitleaks couvre les autres formats.
