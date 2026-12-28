-- The webadmin credential is the main account. It cannot be deleted,
-- renamed, demoted or disabled, from the app, the database console or SQL.

CREATE OR REPLACE FUNCTION protect_webadmin_credential() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' THEN
    IF EXISTS (SELECT 1 FROM "AuthCredential" WHERE lower(trim(username)) = 'webadmin') THEN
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
  IF NEW."isDisabled" AND NOT OLD."isDisabled" THEN
    RAISE EXCEPTION 'The webadmin account cannot be disabled';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER protect_webadmin_row
  BEFORE UPDATE OR DELETE ON "AuthCredential"
  FOR EACH ROW EXECUTE FUNCTION protect_webadmin_credential();

CREATE TRIGGER protect_webadmin_truncate
  BEFORE TRUNCATE ON "AuthCredential"
  FOR EACH STATEMENT EXECUTE FUNCTION protect_webadmin_credential();
