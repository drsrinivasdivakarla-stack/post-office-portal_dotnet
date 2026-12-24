-- OPTIONAL sample data for demos (same as the in-memory demo data). Run once, on an empty database.
SET search_path TO "PO_SAMPLE";

INSERT INTO post_offices (country_code, zip_code, name, street, city, municipality, province, lat, lon) VALUES
 ('NL', '1011AB', 'Amsterdam Post Office', 'De Ruijterkade',      'Amsterdam',    'Amsterdam',    'Noord-Holland', 52.3778, 4.9057),
 ('NL', '3011AD', 'Rotterdam Post Office', 'Coolsingel',          'Rotterdam',    'Rotterdam',    'Zuid-Holland',  51.9228, 4.4791),
 ('NL', '3511AA', 'Utrecht Post Office',   'Zakkendragerssteeg',  'Utrecht',      'Utrecht',      'Utrecht',       52.0926, 5.1155),
 ('IN', '110001', 'New Delhi GPO',         'Baroda House',        'Central Delhi','New Delhi',    'Delhi',         NULL,    NULL),
 ('IN', '400001', 'Mumbai GPO',            'Mumbai G.P.O.',       'Mumbai',       'Mumbai',       'Maharashtra',   NULL,    NULL)
ON CONFLICT DO NOTHING;

DO $$
DECLARE
    nl_ids uuid[];
    in_ids uuid[];
    statuses text[] := ARRAY['ORIGIN_PROCESSED', 'DESTINATION_PROCESSED', 'DELIVERED'];
    weights numeric[] := ARRAY[0.2, 0.5, 2, 4.5, 7, 12];
    i int; o uuid; d uuid; st text; w numeric; band text; ids uuid[]; cc char(2);
BEGIN
    SELECT array_agg(id ORDER BY zip_code) INTO nl_ids FROM post_offices WHERE country_code = 'NL';
    SELECT array_agg(id ORDER BY zip_code) INTO in_ids FROM post_offices WHERE country_code = 'IN';
    IF EXISTS (SELECT 1 FROM shipments) THEN RETURN; END IF;

    FOR i IN 0..32 LOOP
        IF i < 25 THEN ids := nl_ids; cc := 'NL'; ELSE ids := in_ids; cc := 'IN'; END IF;
        o  := ids[1 + (i % array_length(ids, 1))];
        d  := ids[1 + ((i + 1) % array_length(ids, 1))];
        st := statuses[1 + (i % 3)];
        w  := weights[1 + (i % 6)];
        SELECT code INTO band FROM weight_bands
         WHERE max_kg IS NULL OR (CASE WHEN inclusive THEN w <= max_kg ELSE w < max_kg END)
         ORDER BY sort_order LIMIT 1;
        INSERT INTO shipments (shipment_number, type_code, status_code, weight_kg, weight_band_code, origin_id, destination_id, location_id)
        VALUES (next_shipment_number(cc), CASE WHEN i % 2 = 1 THEN 'PACKAGE' ELSE 'LETTER' END, st, w, band,
                o, d, CASE WHEN st = 'ORIGIN_PROCESSED' THEN o ELSE d END);
    END LOOP;
END $$;
