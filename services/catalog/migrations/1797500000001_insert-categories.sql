-- Up Migration

-- Everyday collectibles, the market segment of Collector (no luxury goods, no classic flea market).
INSERT INTO categories (name) VALUES
  ('Baskets en édition limitée'),
  ('Posters et affiches dédicacés'),
  ('Figurines'),
  ('Cassettes et vidéo vintage'),
  ('Cartes à collectionner'),
  ('Jeux vidéo rétro'),
  ('Vinyles');

-- Down Migration

DELETE FROM categories WHERE name IN (
  'Baskets en édition limitée',
  'Posters et affiches dédicacés',
  'Figurines',
  'Cassettes et vidéo vintage',
  'Cartes à collectionner',
  'Jeux vidéo rétro',
  'Vinyles'
);
