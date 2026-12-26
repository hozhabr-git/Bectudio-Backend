-- Local platform owner for brain administration.
-- Login: qa-admin@bextudio.test / Bextudio-Admin-QA!2026

create extension if not exists pgcrypto;

do $$
declare
  admin_id uuid := '8f3c1a2e-6b47-4d91-9c0e-2a7b5d4e1f60';
  admin_email text := 'qa-admin@bextudio.test';
begin
  if not exists (select 1 from auth.users where email = admin_email) then
    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      email_change,
      email_change_token_new,
      recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000',
      admin_id,
      'authenticated',
      'authenticated',
      admin_email,
      crypt('Bextudio-Admin-QA!2026', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Bextudio QA Admin","test_account":true}'::jsonb,
      now(),
      now(),
      '',
      '',
      '',
      ''
    );

    insert into auth.identities (
      id,
      user_id,
      identity_data,
      provider,
      provider_id,
      last_sign_in_at,
      created_at,
      updated_at
    ) values (
      admin_id,
      admin_id,
      jsonb_build_object('sub', admin_id::text, 'email', admin_email),
      'email',
      admin_id::text,
      now(),
      now(),
      now()
    );
  end if;

  insert into public.users_profile (
    auth_user_id,
    email,
    full_name,
    global_role,
    updated_at
  )
  select
    users.id,
    users.email,
    'Bextudio QA Admin',
    'PLATFORM_OWNER',
    now()
  from auth.users as users
  where users.email = admin_email
  on conflict (auth_user_id) do update
    set
      email = excluded.email,
      full_name = excluded.full_name,
      global_role = excluded.global_role,
      updated_at = excluded.updated_at;
end $$;
