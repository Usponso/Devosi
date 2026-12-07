-- Cartes d'événement (Noël 2026…) : nouveau type de carte, dans sa propre migration
-- (une valeur d'enum n'est utilisable qu'une fois validée).
alter type public.card_type add value if not exists 'event';
