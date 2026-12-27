-- The newest exchange rate of each currency, for price estimates (7.3.8 to 7.3.11).
-- Market rates are public and the same for each business, so the table has no account_id. Section 7.7 puts
-- them in a table of each business. 1 shared table is read 1 time a day for all. The fixed rate of a hotel
-- stays in the settings of its business.
CREATE TABLE exchange_rates (
  currency     CHAR(3) PRIMARY KEY CHECK (currency ~ '^[A-Z]{3}$'),
  -- Rupiah for 1 unit of the currency. An estimate only. No amount of money is stored from it.
  idr_per_unit NUMERIC(20,8) NOT NULL CHECK (idr_per_unit > 0),
  fetched_at   TIMESTAMPTZ NOT NULL
);

GRANT SELECT, INSERT, UPDATE ON exchange_rates TO rezervate_app;
