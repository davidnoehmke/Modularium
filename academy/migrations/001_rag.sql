create table if not exists rag_meta (
  key text primary key,
  value text not null
);

create table if not exists rag_chunks (
  id text primary key,
  course_slug text not null,
  course_title text not null,
  module_slug text not null,
  module_title text not null,
  lesson_slug text not null,
  lesson_title text not null,
  heading text,
  content text not null,
  embedding jsonb not null,
  source_path text not null,
  example boolean not null default true
);

create index if not exists rag_chunks_lesson_idx
  on rag_chunks (course_slug, lesson_slug);
