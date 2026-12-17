// Loads the demonstration data through the API, as a real seller would: the shops and articles
// of "seller-test" go through the automatic control. Two articles are faulty on purpose
// (phone number, no photo): they are REJECTED and never appear in the catalog.
// Requires the development environment: npm run dev:up.
import { existsSync } from 'node:fs';

const KEYCLOAK_TOKEN_URL = 'http://localhost:8080/realms/collector/protocol/openid-connect/token';
const CATALOG_URL = 'http://localhost:3001';
// Fictitious addresses for now: the front-end shows its placeholder image.
// To serve real demo images later, only this line changes.
const IMAGES_BASE_URL = 'https://images.collector.example/demo/';

const DESCRIPTION =
  'Objet de collection en très bon état, conservé à l’abri de la lumière et de l’humidité. ' +
  'Envoi soigné, emballage renforcé.';

/** One article: category, title, price and shipping in cents, photo file (none: no photo). */
const article = (category, title, priceCents, shippingCents, photo, description = DESCRIPTION) => ({
  category,
  title,
  priceCents,
  shippingCents,
  photo,
  description,
});

const SHOPS = [
  {
    name: 'Le coin Pokémon',
    articles: [
      article(
        'Cartes à collectionner',
        'Pokémon 151 — Ultra Premium Collection (UPC)',
        14990,
        990,
        'upc.jpg',
      ),
      article(
        'Cartes à collectionner',
        'Pokémon Évolutions Prismatiques — Elite Trainer Box (ETB)',
        8990,
        790,
        'etb.jpg',
      ),
      article(
        'Cartes à collectionner',
        'Pokémon Écarlate et Violet — Display de 36 boosters',
        17900,
        1200,
        'display.jpg',
      ),
      article(
        'Cartes à collectionner',
        'Pokémon Aventures Ensemble — Booster',
        650,
        250,
        'booster.jpg',
      ),
      article(
        'Cartes à collectionner',
        'Magic: The Gathering — Collector Booster',
        3200,
        350,
        'collector-booster.jpg',
      ),
      article(
        'Cartes à collectionner',
        'One Piece Card Game — Coffret collector édition limitée',
        6990,
        790,
        'coffret.jpg',
      ),
      article(
        'Cartes à collectionner',
        'Yu-Gi-Oh! — Booster première édition',
        1490,
        250,
        'booster.jpg',
      ),
      // Faulty on purpose: phone number in the description (rejected: CONTACT_DETAILS).
      article(
        'Cartes à collectionner',
        'Pokémon 151 — ETB à vendre rapidement',
        7990,
        790,
        'etb.jpg',
        `${DESCRIPTION} Pour aller plus vite, appelez-moi au 06 12 34 56 78.`,
      ),
    ],
  },
  {
    name: 'Grenier vintage',
    articles: [
      article(
        'Figurines',
        "Figurine Star Wars de 1978 sur carte d'origine",
        24000,
        990,
        'figurine.jpg',
      ),
      article(
        'Cassettes et vidéo vintage',
        'Cassette V2000 — film culte des années 80',
        4500,
        500,
        'cassette.jpg',
      ),
      article(
        'Baskets en édition limitée',
        'Baskets édition limitée, taille 42',
        22000,
        1200,
        'baskets.jpg',
      ),
      article(
        'Posters et affiches dédicacés',
        'Affiche de film dédicacée par le réalisateur',
        12000,
        800,
        'poster.jpg',
      ),
      article('Vinyles', 'Vinyle 33 tours — pressage original de 1977', 3500, 600, 'vinyle.jpg'),
      article(
        'Jeux vidéo rétro',
        "Console portable rétro dans sa boîte d'origine",
        15000,
        900,
        'jeu-video.jpg',
      ),
      // Faulty on purpose: no photo (rejected: NO_PHOTO).
      article('Cassettes et vidéo vintage', 'VHS collector sans photo', 2500, 500, undefined),
    ],
  },
];

async function sellerToken() {
  if (!existsSync('.env')) throw new Error('No .env file: run "npm run env:init" first');
  process.loadEnvFile('.env');
  const response = await fetch(KEYCLOAK_TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: 'collector-tester',
      username: 'seller-test',
      password: process.env.SELLER_TEST_PASSWORD ?? '',
    }),
  });
  if (!response.ok) throw new Error(`Keycloak: ${response.status} (is "npm run dev:up" running?)`);
  return (await response.json()).access_token;
}

/** Calls the catalog API as seller-test; stops on the first error. */
async function call(method, path, token, body) {
  const response = await fetch(`${CATALOG_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
  return response.json();
}

const token = await sellerToken();

const myShops = (await call('GET', '/shops/mine', token)).items;
if (myShops.some((shop) => SHOPS.some((demo) => demo.name === shop.name))) {
  console.log(
    'Demo data already loaded. To start again: npm run dev:down -- -v, then npm run dev:up.',
  );
  process.exit(0);
}

const categories = (await call('GET', '/categories', token)).items;
const categoryId = (name) => categories.find((category) => category.name === name).id;

const results = [];
for (const demoShop of SHOPS) {
  const shop = await call('POST', '/shops', token, { name: demoShop.name });
  for (const demo of demoShop.articles) {
    const saved = await call('POST', '/articles', token, {
      shopId: shop.id,
      categoryId: categoryId(demo.category),
      title: demo.title,
      description: demo.description,
      priceCents: demo.priceCents,
      shippingCents: demo.shippingCents,
      photos: demo.photo ? [IMAGES_BASE_URL + demo.photo] : [],
    });
    results.push({
      shop: demoShop.name,
      title: saved.title,
      status: saved.status,
      reasons: saved.rejectionReasons.join(', '),
    });
  }
}
console.table(results);
