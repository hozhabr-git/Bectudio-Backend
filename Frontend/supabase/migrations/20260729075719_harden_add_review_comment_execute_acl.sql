-- Keep privileged review-comment writes behind the server-side service role.
revoke execute on function public.add_review_comment(
  uuid, text, text, uuid, text, text, text, uuid, text, text, text, text
) from public;
revoke execute on function public.add_review_comment(
  uuid, text, text, uuid, text, text, text, uuid, text, text, text, text
) from anon;
revoke execute on function public.add_review_comment(
  uuid, text, text, uuid, text, text, text, uuid, text, text, text, text
) from authenticated;
revoke execute on function public.add_review_comment(
  uuid, text, text, uuid, text, text, text, uuid, text, text, text, text
) from authenticator;
grant execute on function public.add_review_comment(
  uuid, text, text, uuid, text, text, text, uuid, text, text, text, text
) to service_role;

revoke execute on function public.add_review_comment(
  uuid, text, text, uuid, text, text, text, uuid, text, text, text, text,
  integer, integer, text
) from public;
revoke execute on function public.add_review_comment(
  uuid, text, text, uuid, text, text, text, uuid, text, text, text, text,
  integer, integer, text
) from anon;
revoke execute on function public.add_review_comment(
  uuid, text, text, uuid, text, text, text, uuid, text, text, text, text,
  integer, integer, text
) from authenticated;
revoke execute on function public.add_review_comment(
  uuid, text, text, uuid, text, text, text, uuid, text, text, text, text,
  integer, integer, text
) from authenticator;
grant execute on function public.add_review_comment(
  uuid, text, text, uuid, text, text, text, uuid, text, text, text, text,
  integer, integer, text
) to service_role;
