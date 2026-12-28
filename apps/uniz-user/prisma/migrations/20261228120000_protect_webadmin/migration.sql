-- The webadmin profile cannot be deleted, renamed or demoted.

CREATE OR REPLACE FUNCTION protect_webadmin_profile() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' THEN
    IF EXISTS (SELECT 1 FROM "AdminProfile" WHERE lower(trim(username)) = 'webadmin') THEN
      RAISE EXCEPTION 'The webadmin account cannot be deleted';
    END IF;
    RETURN NULL;
  END IF;

  IF lower(trim(OLD.username)) <> 'webadmin' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'The webadmin account cannot be deleted';
  END IF;
  IF lower(trim(NEW.username)) <> 'webadmin' THEN
    RAISE EXCEPTION 'The webadmin account cannot be renamed';
  END IF;
  IF lower(trim(OLD.role)) = 'webadmin' AND lower(trim(NEW.role)) <> 'webadmin' THEN
    RAISE EXCEPTION 'The webadmin role cannot be removed';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER protect_webadmin_row
  BEFORE UPDATE OR DELETE ON "AdminProfile"
  FOR EACH ROW EXECUTE FUNCTION protect_webadmin_profile();

CREATE TRIGGER protect_webadmin_truncate
  BEFORE TRUNCATE ON "AdminProfile"
  FOR EACH STATEMENT EXECUTE FUNCTION protect_webadmin_profile();
