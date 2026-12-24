-- Post Office Portal: schema and tables (PostgreSQL)
-- Database: your_database   Schema: "PO_SAMPLE" (quoted, upper case)
-- Safe to run more than once.

CREATE SCHEMA IF NOT EXISTS "PO_SAMPLE";
SET search_path TO "PO_SAMPLE";

-- ---------- Master data ----------

CREATE TABLE IF NOT EXISTS countries (
    code             char(2)      PRIMARY KEY,                 -- ISO 3166-1 alpha-2, e.g. NL
    name             varchar(100) NOT NULL,
    postal_label     varchar(50)  NOT NULL DEFAULT 'Postal code',
    example          varchar(30)  NOT NULL DEFAULT '',
    pattern          text         NOT NULL,                    -- regular expression for the postal code
    lookup_provider  varchar(50),                              -- PDOK, postalpincode.in, Zippopotam.us or NULL (manual address)
    is_builtin       boolean      NOT NULL DEFAULT false,      -- built-in countries cannot be removed
    is_default       boolean      NOT NULL DEFAULT false,
    created_at       timestamptz  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_countries_one_default ON countries (is_default) WHERE is_default;

CREATE TABLE IF NOT EXISTS shipment_types (
    code        varchar(50)  PRIMARY KEY,                      -- generated once, never changes
    label       varchar(40)  NOT NULL,
    sort_order  integer      NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_shipment_types_label ON shipment_types (lower(label));

CREATE TABLE IF NOT EXISTS shipment_statuses (
    code        varchar(50)  PRIMARY KEY,
    label       varchar(40)  NOT NULL,
    is_final    boolean      NOT NULL DEFAULT false,           -- true = shipment is done (e.g. Delivered)
    sort_order  integer      NOT NULL DEFAULT 0                -- first row is the status of new shipments
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_shipment_statuses_label ON shipment_statuses (lower(label));

CREATE TABLE IF NOT EXISTS weight_bands (
    code        varchar(50)    PRIMARY KEY,
    label       varchar(40)    NOT NULL,
    max_kg      numeric(10,3),                                 -- NULL = no upper limit (last band)
    inclusive   boolean        NOT NULL DEFAULT true,          -- true: weight <= max_kg, false: weight < max_kg
    sort_order  integer        NOT NULL DEFAULT 0,
    CONSTRAINT ck_weight_bands_max_kg CHECK (max_kg IS NULL OR max_kg > 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_weight_bands_label ON weight_bands (lower(label));

-- ---------- Post offices ----------

CREATE TABLE IF NOT EXISTS post_offices (
    id            uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
    country_code  char(2)       NOT NULL REFERENCES countries (code),
    zip_code      varchar(15)   NOT NULL,                      -- cannot be changed by the application once saved
    name          varchar(150)  NOT NULL,
    street        varchar(200),
    city          varchar(150),
    municipality  varchar(150),
    province      varchar(150),
    lat           double precision,
    lon           double precision,
    created_at    timestamptz   NOT NULL DEFAULT now(),
    updated_at    timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT uq_post_offices_country_zip UNIQUE (country_code, zip_code)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_post_offices_name ON post_offices (lower(name));
CREATE INDEX IF NOT EXISTS ix_post_offices_country ON post_offices (country_code);

-- ---------- Shipments ----------

CREATE TABLE IF NOT EXISTS shipments (
    id                uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
    shipment_number   varchar(30)   NOT NULL UNIQUE,           -- e.g. NL-000001, created by next_shipment_number()
    type_code         varchar(50)   NOT NULL REFERENCES shipment_types (code),
    status_code       varchar(50)   NOT NULL REFERENCES shipment_statuses (code),
    weight_kg         numeric(10,3) NOT NULL CHECK (weight_kg > 0),
    weight_band_code  varchar(50)   NOT NULL REFERENCES weight_bands (code),  -- calculated by the application
    origin_id         uuid          NOT NULL REFERENCES post_offices (id),
    destination_id    uuid          NOT NULL REFERENCES post_offices (id),
    location_id       uuid          NOT NULL REFERENCES post_offices (id),     -- where the shipment is now
    created_at        timestamptz   NOT NULL DEFAULT now(),
    updated_at        timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_shipments_status      ON shipments (status_code);
CREATE INDEX IF NOT EXISTS ix_shipments_location    ON shipments (location_id);
CREATE INDEX IF NOT EXISTS ix_shipments_origin      ON shipments (origin_id);
CREATE INDEX IF NOT EXISTS ix_shipments_weight_band ON shipments (weight_band_code);
CREATE INDEX IF NOT EXISTS ix_shipments_type        ON shipments (type_code);
CREATE INDEX IF NOT EXISTS ix_shipments_created_at  ON shipments (created_at DESC);

-- ---------- Shipment numbers (one running counter per country) ----------

CREATE TABLE IF NOT EXISTS shipment_counters (
    country_code  char(2)  PRIMARY KEY REFERENCES countries (code),
    last_number   bigint   NOT NULL DEFAULT 0
);

-- Call inside the same transaction as the INSERT into shipments:
-- if the save fails, the transaction rolls back and the number is not used up.
CREATE OR REPLACE FUNCTION next_shipment_number(p_country char(2)) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
    n bigint;
BEGIN
    INSERT INTO "PO_SAMPLE".shipment_counters (country_code, last_number) VALUES (p_country, 1)
    ON CONFLICT (country_code) DO UPDATE
        SET last_number = "PO_SAMPLE".shipment_counters.last_number + 1
    RETURNING last_number INTO n;
    RETURN btrim(p_country) || '-' || lpad(n::text, 6, '0');
END;
$$;
