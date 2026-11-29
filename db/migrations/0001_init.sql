-- JADA site content. Only the Next.js server talks to the database: public pages read it,
-- and every write goes through a server action that checks the Clerk admin first.

create or replace function jada_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- One row per homepage section. content is validated by the zod schema for that key.
create table jada_sections (
  key        text primary key,
  content    jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table jada_page_seo (
  path        text primary key,
  title       text not null check (char_length(title) between 1 and 70),
  description text not null check (char_length(description) between 1 and 170),
  og_image    text,
  updated_at  timestamptz not null default now()
);

create table jada_posts (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title           text not null check (char_length(title) between 1 and 140),
  excerpt         text not null default '' check (char_length(excerpt) <= 300),
  body_html       text not null default '',
  cover_image     text,
  cover_alt       text not null default '',
  status          text not null default 'draft' check (status in ('draft','published')),
  published_at    timestamptz,
  seo_title       text check (char_length(seo_title) <= 70),
  seo_description text check (char_length(seo_description) <= 170),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (status = 'draft' or published_at is not null)
);
create index jada_posts_published_idx on jada_posts (published_at desc) where status = 'published';

create table jada_bookings (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  email      text not null,
  phone      text,
  event_type text not null,
  event_date date,
  location   text,
  budget     text,
  message    text not null,
  status     text not null default 'new' check (status in ('new','replied','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jada_bookings_created_idx on jada_bookings (created_at desc);
create index jada_bookings_email_idx on jada_bookings (email, created_at desc);

create table jada_gallery (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('image','video')),
  category   text not null default 'project' check (category in ('project','behind-the-scenes')),
  image      text,                 -- the photo, or a video's cover image
  video_url  text,                 -- an uploaded video file
  youtube_id text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  caption    text not null default '' check (char_length(caption) <= 140),
  alt        text not null default '' check (char_length(alt) <= 160),
  width      int check (width > 0),
  height     int check (height > 0),
  position   double precision not null default extract(epoch from now()),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'video' or image is not null),
  check (kind = 'image' or video_url is not null or youtube_id is not null)
);
create index jada_gallery_position_idx on jada_gallery (position);

create trigger jada_sections_updated before update on jada_sections for each row execute function jada_set_updated_at();
create trigger jada_page_seo_updated before update on jada_page_seo for each row execute function jada_set_updated_at();
create trigger jada_posts_updated before update on jada_posts for each row execute function jada_set_updated_at();
create trigger jada_bookings_updated before update on jada_bookings for each row execute function jada_set_updated_at();
create trigger jada_gallery_updated before update on jada_gallery for each row execute function jada_set_updated_at();

-- The gallery's starting items: the album trailer, two visual review films and the lyric video.
insert into jada_gallery (kind, category, image, video_url, youtube_id, caption, alt, width, height, position) values
  ('video', 'project', '/media/film-past-and-present.webp', '/media/past-and-present-trailer.mp4', null, 'Past & Present · Album trailer', 'Past & Present album trailer still', 1600, 900, 1),
  ('video', 'project', '/media/still-lyric-video.webp', null, 'oi8ZUCHzJcc', 'That''s What I Like · Lyric video', 'That''s What I Like lyric video still', 1600, 900, 1.5),
  ('video', 'project', '/media/film-visual-review-01.webp', '/media/visual-review-01.mp4', null, 'Inside the visual world', 'JADA visual review still', 735, 1600, 2),
  ('video', 'behind-the-scenes', '/media/film-visual-review-02.webp', '/media/visual-review-02.mp4', null, 'Process & movement', 'JADA visual review still', 1600, 1092, 3);
