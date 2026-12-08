-- 128 — No "coming soon" sections in the guest app.
--
-- A section of the guest app could be "mock": shown to guests with a "coming
-- soon" badge and page. Guests now see a section only when it is on and has
-- something in it; an empty one stays out of sight on its own. So "mock" goes,
-- and a section saved that way is switched on: it shows once it has content,
-- as the operator meant it to.

update public.guest_app_settings s
set features = (
      select jsonb_agg(
               case
                 when item ->> 'state' = 'mock' then jsonb_set(item, '{state}', '"live"'::jsonb)
                 else item
               end
               order by position
             )
      from jsonb_array_elements(s.features) with ordinality as e(item, position)
    ),
    updated_at = now()
where jsonb_typeof(s.features) = 'array'
  and exists (
    select 1
    from jsonb_array_elements(s.features) as item
    where item ->> 'state' = 'mock'
  );
