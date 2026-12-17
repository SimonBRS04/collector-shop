-- Up Migration

-- Categories are created by the platform administrator only (see the next migration).
CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE
);

-- A seller can own several shops. owner_id is the Keycloak user id (the "sub" claim of the token):
-- users are managed by Keycloak only.
CREATE TABLE shops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, name) -- also serves as the index to find the shops of a seller
);

-- Amounts are stored in cents (integers): no rounding error on money.
-- Business rules (price > 0, description length...) are NOT constraints here: an article that
-- breaks them is stored as REJECTED with its reasons, by the automatic control.
CREATE TABLE articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES shops (id) ON DELETE RESTRICT, -- a shop with articles cannot be deleted
  category_id uuid NOT NULL REFERENCES categories (id),
  title text NOT NULL,
  description text NOT NULL,
  price_cents integer NOT NULL,
  shipping_cents integer NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VALIDATED', 'REJECTED')),
  rejection_reasons text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX articles_status_idx ON articles (status); -- public catalog: validated articles only
CREATE INDEX articles_shop_id_idx ON articles (shop_id);

-- Photos are links, never downloaded by the service. HTTPS only and bounded length:
-- also checked by the API, kept here as a second line of defence.
CREATE TABLE article_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
  url text NOT NULL CHECK (url LIKE 'https://%' AND char_length(url) <= 2048),
  position integer NOT NULL,
  UNIQUE (article_id, position)
);

-- Every price change is kept (used by the price change feature, milestone M3).
CREATE TABLE price_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
  old_price_cents integer NOT NULL,
  new_price_cents integer NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX price_history_article_id_idx ON price_history (article_id);

-- Down Migration

DROP TABLE price_history;
DROP TABLE article_photos;
DROP TABLE articles;
DROP TABLE shops;
DROP TABLE categories;
