-- Fabzio 3D: enable multiple product photos.
-- Run in Supabase Dashboard > SQL Editor > New query.
-- Safe for existing products: legacy image_url/image_path are copied into arrays.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS image_urls text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS image_paths text[] NOT NULL DEFAULT '{}'::text[];

UPDATE public.products
SET
  image_urls = CASE
    WHEN COALESCE(cardinality(image_urls), 0) = 0 AND image_url IS NOT NULL
      THEN ARRAY[image_url]::text[]
    ELSE image_urls
  END,
  image_paths = CASE
    WHEN COALESCE(cardinality(image_paths), 0) = 0 AND image_path IS NOT NULL
      THEN ARRAY[image_path]::text[]
    ELSE image_paths
  END
WHERE (COALESCE(cardinality(image_urls), 0) = 0 AND image_url IS NOT NULL)
   OR (COALESCE(cardinality(image_paths), 0) = 0 AND image_path IS NOT NULL);

NOTIFY pgrst, 'reload schema';
