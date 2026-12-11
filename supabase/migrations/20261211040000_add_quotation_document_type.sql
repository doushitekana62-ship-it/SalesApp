alter table public.inquiry_files
  add column if not exists document_type text not null default 'MOM';

alter table public.inquiry_files
  drop constraint if exists inquiry_files_document_type_check;

alter table public.inquiry_files
  add constraint inquiry_files_document_type_check
  check (document_type in ('MOM','QUOTATION','OTHER'));
