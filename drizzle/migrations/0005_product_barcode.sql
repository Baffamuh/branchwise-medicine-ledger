ALTER TABLE public.products ADD COLUMN barcode text;
ALTER TABLE public.products ADD CONSTRAINT products_barcode_format CHECK (barcode IS NULL OR barcode ~ '^[A-Z0-9._/-]{3,60}$');
CREATE UNIQUE INDEX products_barcode_key ON public.products (barcode) WHERE barcode IS NOT NULL;