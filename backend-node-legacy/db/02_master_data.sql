-- Default master data. Safe to run more than once (existing rows are kept).
SET search_path TO "PO_SAMPLE";

INSERT INTO countries (code, name, postal_label, example, pattern, lookup_provider, is_builtin, is_default) VALUES
 ('NL', 'Netherlands', 'Postcode', '1011AB', '^[1-9]\d{3}\s?[A-Za-z]{2}$', 'PDOK',             true, true),
 ('IN', 'India',       'PIN code', '110001', '^[1-9]\d{5}$',               'postalpincode.in', true, false)
ON CONFLICT (code) DO NOTHING;

INSERT INTO shipment_types (code, label, sort_order) VALUES
 ('LETTER',  'Letter',  1),
 ('PACKAGE', 'Package', 2)
ON CONFLICT (code) DO NOTHING;

INSERT INTO shipment_statuses (code, label, is_final, sort_order) VALUES
 ('ORIGIN_PROCESSED',      'Processed at origin centre',      false, 1),
 ('DESTINATION_PROCESSED', 'Processed at destination centre', false, 2),
 ('DELIVERED',             'Delivered',                       true,  3)
ON CONFLICT (code) DO NOTHING;

INSERT INTO weight_bands (code, label, max_kg, inclusive, sort_order) VALUES
 ('LT_1KG',        'Less than 1 kg', 1,    false, 1),
 ('BETWEEN_1_5KG', '1 - 5 kg',       5,    true,  2),
 ('GT_5KG',        'More than 5 kg', NULL, true,  3)
ON CONFLICT (code) DO NOTHING;
