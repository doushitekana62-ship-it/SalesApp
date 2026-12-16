alter table public.quotations add column if not exists document_status text not null default 'DRAFT' check (document_status in ('DRAFT','GENERATED'));
alter table public.quotations add column if not exists pdf_generated_at timestamptz;
