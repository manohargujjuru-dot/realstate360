-- Data-quality guards. Added as NOT VALID: they apply to every new or edited row
-- immediately, and never fail on (or rewrite) records that already exist.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_budget_range_ck') THEN
    ALTER TABLE leads ADD CONSTRAINT leads_budget_range_ck
      CHECK (budget_min IS NULL OR budget_max IS NULL OR budget_min <= budget_max) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_budget_nonneg_ck') THEN
    ALTER TABLE leads ADD CONSTRAINT leads_budget_nonneg_ck
      CHECK (COALESCE(budget_min, 0) >= 0 AND COALESCE(budget_max, 0) >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_bhk_ck') THEN
    ALTER TABLE leads ADD CONSTRAINT leads_bhk_ck CHECK (bhk IS NULL OR bhk BETWEEN 1 AND 10) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tasks_title_nonblank_ck') THEN
    ALTER TABLE tasks ADD CONSTRAINT tasks_title_nonblank_ck CHECK (length(btrim(title)) >= 2) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'enquiries_name_nonblank_ck') THEN
    ALTER TABLE enquiries ADD CONSTRAINT enquiries_name_nonblank_ck CHECK (length(btrim(name)) >= 2) NOT VALID;
  END IF;
END $$;
