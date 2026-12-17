# Collector.shop — POC

Plateforme de vente d'objets de collection entre particuliers (projet BLOC 3 — Superviser et assurer le développement des applications logicielles).

Fonctionnalité métier du POC : **mise en vente d'un article** (contrôle automatisé) et **changement de prix** (notification des acheteurs + détection de fraude).

## Structure du dépôt

| Dossier | Rôle |
|---|---|
| `services/` | Microservices Node.js / TypeScript / Express (`catalog`, `notification`, `fraud`), même structure en couches |
| `packages/shared/` | Code commun : vérification JWT, logs, métriques, types d'événements |
| `frontend/` | Mini front React + Vite (FR/EN, accessible) |
| `infra/docker/` | `docker-compose.yml` pour le développement local |
| `infra/k8s/` | Manifestes Kubernetes (Kustomize) pour Minikube |
| `infra/keycloak/` | Configuration du realm Keycloak (rôles, clients) |
| `tests/load/` | Scénarios de test de charge k6 |
| `tests/security/` | Configuration OWASP ZAP et tests d'accessibilité |
| `sandbox/` | Expérimentations technologiques isolées (une par dossier), préalables à l'intégration |
| `docs/` | Livrables écrits et décisions d'architecture (`adr/`) |
| `scripts/` | Scripts d'installation et de déploiement (`dev/` : environnement local, `github/` : dépôt et tickets) |

## Structure d'un service

```
services/<nom>/
├── src/
│   ├── config/         # lecture des variables d'environnement
│   ├── routes/         # association URL → contrôleur
│   ├── controllers/    # lecture de la requête, envoi de la réponse HTTP
│   ├── services/       # règles métier
│   ├── repositories/   # accès à PostgreSQL
│   └── events/         # publication / consommation RabbitMQ
├── migrations/         # création et évolution des tables
└── tests/              # unit/ · integration/ · acceptance/
```

## Prérequis

- Node.js 26 LTS (voir `.nvmrc`)
- Docker Desktop, lancé
- Minikube, kubectl (déploiement uniquement)

## Démarrer en local

```powershell
npm ci             # installe les dépendances
npm run env:init   # crée .env avec des mots de passe aléatoires (jamais versionné)
npm run dev:up     # construit les services, démarre l'environnement, attend qu'il soit prêt
```

| Composant | Adresse | Connexion |
|---|---|---|
| PostgreSQL | `localhost:5432` | une base et un compte par service : `catalog`, `notification`, `fraud` |
| RabbitMQ (console) | http://localhost:15672 | `collector` / `RABBITMQ_PASSWORD` |
| Keycloak (console) | http://localhost:8080 | `admin` / `KEYCLOAK_ADMIN_PASSWORD` |
| Service catalog (API) | http://localhost:3001 | Jeton Keycloak (`/health/live` sans jeton) |

Utilisateurs de test du realm `collector` : `seller-test` (seller, buyer), `buyer-test` (buyer), `admin-test` (admin). Tous les mots de passe sont dans `.env`. Les ports ne sont ouverts que sur `127.0.0.1`.

| Besoin | Commande |
|---|---|
| Arrêter (données conservées) | `npm run dev:down` |
| Repartir de zéro (données supprimées) | `npm run dev:down -- -v` |
| Charger les données de démonstration (boutiques et articles) | `npm run seed:demo` |
| Nouvelle variable dans `.env.example` | `npm run env:init` (complète `.env` sans rien écraser) |
| Vérifier le code avant un commit | `npm run lint`, `npm run typecheck`, `npm run test:coverage`, `npm run format:check` |

## Documentation

Voir [`docs/`](docs/README.md).
