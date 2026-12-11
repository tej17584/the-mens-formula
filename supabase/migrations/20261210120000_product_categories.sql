create table public.product_categories (
  product_id uuid not null references public.products(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (product_id, category_id)
);

create unique index product_categories_one_primary
  on public.product_categories (product_id) where is_primary;

create index product_categories_category_id_idx on public.product_categories (category_id);

insert into public.product_categories (product_id, category_id, is_primary)
select id, category_id, true
from public.products
on conflict (product_id, category_id) do nothing;

alter table public.product_categories enable row level security;

create policy "Public can read product categories"
  on public.product_categories
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.products
      where products.id = product_categories.product_id
        and products.is_active
    )
  );

grant select on public.product_categories to anon, authenticated;