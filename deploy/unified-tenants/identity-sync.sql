-- Keep the existing admin/profile workflows and the new login service coherent.
-- Trusted database triggers; no public RPC may invoke these functions.
CREATE OR REPLACE FUNCTION public.unified_profile_to_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE auth_row auth.users;
BEGIN
  IF pg_trigger_depth()>1 THEN RETURN NEW; END IF;
  SELECT * INTO auth_row FROM auth.users WHERE id=NEW.auth_user_id;
  INSERT INTO public.users(id,email,name,"passwordHash","passwordAlgo",role,"globalRole","authUserId","createdAt")
  VALUES(NEW.id,lower(NEW.email),left(coalesce(nullif(NEW.full_name,''),split_part(NEW.email,'@',1)),100),nullif(auth_row.encrypted_password,''),'bcrypt',
    CASE WHEN NEW.global_role='PLATFORM_OWNER' THEN 'admin' ELSE 'user' END::public.users_role_enum,
    lower(NEW.global_role)::public.users_global_role_enum,NEW.auth_user_id,NEW.created_at)
  ON CONFLICT(id) DO UPDATE SET email=EXCLUDED.email,name=EXCLUDED.name,role=EXCLUDED.role,"globalRole"=EXCLUDED."globalRole","authUserId"=CASE WHEN auth_row.id IS NULL AND users."authUserId" IS NULL THEN NULL ELSE EXCLUDED."authUserId" END;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.unified_user_to_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF pg_trigger_depth()>1 THEN RETURN NEW; END IF;
  INSERT INTO public.users_profile(id,email,full_name,global_role,auth_user_id)
  VALUES(NEW.id,NEW.email,NEW.name,upper(NEW."globalRole"::text),coalesce(NEW."authUserId",NEW.id))
  ON CONFLICT(id) DO UPDATE SET email=EXCLUDED.email,full_name=EXCLUDED.full_name,global_role=EXCLUDED.global_role;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.unified_auth_password() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password AND nullif(NEW.encrypted_password,'') IS NOT NULL THEN
    UPDATE public.users SET "passwordHash"=NEW.encrypted_password,"passwordAlgo"='bcrypt',"tokenVersion"="tokenVersion"+1 WHERE "authUserId"=NEW.id;
    UPDATE public.refresh_tokens SET "revokedAt"=now() WHERE "userId" IN (SELECT id FROM public.users WHERE "authUserId"=NEW.id) AND "revokedAt" IS NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.unified_profile_to_user(), public.unified_user_to_profile(), public.unified_auth_password() FROM PUBLIC;
DROP TRIGGER IF EXISTS unified_profile_identity ON public.users_profile;
CREATE TRIGGER unified_profile_identity AFTER INSERT OR UPDATE OF email,full_name,global_role,auth_user_id ON public.users_profile FOR EACH ROW EXECUTE FUNCTION public.unified_profile_to_user();
DROP TRIGGER IF EXISTS unified_user_identity ON public.users;
CREATE TRIGGER unified_user_identity AFTER INSERT OR UPDATE OF email,name,"globalRole" ON public.users FOR EACH ROW EXECUTE FUNCTION public.unified_user_to_profile();
DROP TRIGGER IF EXISTS unified_auth_password ON auth.users;
CREATE TRIGGER unified_auth_password AFTER UPDATE OF encrypted_password ON auth.users FOR EACH ROW EXECUTE FUNCTION public.unified_auth_password();
