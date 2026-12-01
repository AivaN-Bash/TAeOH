#!/usr/bin/env node
/**
 * Safe Read-Only Neon Database Region Cloner (e.g. US -> ap-southeast-1 Singapore)
 *
 * Usage:
 *   SOURCE_DATABASE_URL="postgresql://..." TARGET_DATABASE_URL="postgresql://..." node scripts/copy-neon-db.mjs
 *
 * - Reads 100% of existing data (admin_users, songs, merch_items, upcoming_events, site_settings)
 *   from SOURCE_DATABASE_URL WITHOUT modifying or deleting anything in source.
 * - Creates schema on TARGET_DATABASE_URL and upserts every single row + syncs ID sequences.
 */
import { neon } from '@neondatabase/serverless'
import { ensureSchema } from '../api/_lib/db.js'

const srcUrl = (process.env.SOURCE_DATABASE_URL || '').trim()
const dstUrl = (process.env.TARGET_DATABASE_URL || '').trim()

if (!srcUrl || !dstUrl) {
  console.error('Usage: SOURCE_DATABASE_URL="..." TARGET_DATABASE_URL="..." node scripts/copy-neon-db.mjs')
  process.exit(1)
}
if (srcUrl === dstUrl) {
  console.error('SOURCE_DATABASE_URL and TARGET_DATABASE_URL are identical — nothing to copy!')
  process.exit(0)
}

const src = neon(srcUrl)
const dst = neon(dstUrl)

async function main() {
  console.log('1/6 Ensuring schema on target Neon database (ap-southeast-1)...')
  await ensureSchema(dst)

  console.log('2/6 Copying admin_users...')
  const admins = await src`SELECT * FROM public.admin_users ORDER BY id ASC`
  for (const a of admins) {
    await dst`
      INSERT INTO public.admin_users (id, username, password_hash, role, created_at)
      VALUES (${a.id}, ${a.username}, ${a.password_hash}, ${a.role}, ${a.created_at})
      ON CONFLICT (username) DO UPDATE
      SET password_hash = EXCLUDED.password_hash, role = EXCLUDED.role
    `
  }

  console.log('3/6 Copying songs (including base64 covers & publish dates)...')
  const songs = await src`SELECT * FROM public.songs ORDER BY id ASC`
  for (const s of songs) {
    await dst`
      INSERT INTO public.songs (
        id, title, artist, duration, youtube_id, cover_url, categories,
        release_year, release_date, featured, display_order, created_at, updated_at
      ) VALUES (
        ${s.id}, ${s.title}, ${s.artist}, ${s.duration}, ${s.youtube_id}, ${s.cover_url},
        ${s.categories || []}, ${s.release_year}, ${s.release_date || null},
        ${Boolean(s.featured)}, ${s.display_order ?? 0}, ${s.created_at}, ${s.updated_at}
      )
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        artist = EXCLUDED.artist,
        duration = EXCLUDED.duration,
        youtube_id = EXCLUDED.youtube_id,
        cover_url = EXCLUDED.cover_url,
        categories = EXCLUDED.categories,
        release_year = EXCLUDED.release_year,
        release_date = EXCLUDED.release_date,
        featured = EXCLUDED.featured,
        display_order = EXCLUDED.display_order,
        updated_at = EXCLUDED.updated_at
    `
  }

  console.log('4/6 Copying merch_items (including base64 photos & categories)...')
  const merch = await src`SELECT * FROM public.merch_items ORDER BY id ASC`
  for (const m of merch) {
    await dst`
      INSERT INTO public.merch_items (
        id, name, edition_label, category, description, price, status,
        image_url, google_form_url, featured, display_order, created_at, updated_at
      ) VALUES (
        ${m.id}, ${m.name}, ${m.edition_label}, ${m.category || 'Collectibles'},
        ${m.description}, ${m.price}, ${m.status}, ${m.image_url}, ${m.google_form_url},
        ${Boolean(m.featured)}, ${m.display_order ?? 0}, ${m.created_at}, ${m.updated_at}
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        edition_label = EXCLUDED.edition_label,
        category = EXCLUDED.category,
        description = EXCLUDED.description,
        price = EXCLUDED.price,
        status = EXCLUDED.status,
        image_url = EXCLUDED.image_url,
        google_form_url = EXCLUDED.google_form_url,
        featured = EXCLUDED.featured,
        display_order = EXCLUDED.display_order,
        updated_at = EXCLUDED.updated_at
    `
  }

  console.log('5/6 Copying upcoming_events & site_settings...')
  try {
    const events = await src`SELECT * FROM public.upcoming_events ORDER BY id ASC`
    for (const e of events) {
      await dst`
        INSERT INTO public.upcoming_events (
          id, title, event_date, subtitle, image_url, cta_label, cta_url, display_order, created_at, updated_at
        ) VALUES (
          ${e.id}, ${e.title}, ${e.event_date}, ${e.subtitle}, ${e.image_url},
          ${e.cta_label}, ${e.cta_url}, ${e.display_order ?? 0}, ${e.created_at}, ${e.updated_at}
        )
        ON CONFLICT (id) DO UPDATE SET
          title = EXCLUDED.title,
          event_date = EXCLUDED.event_date,
          subtitle = EXCLUDED.subtitle,
          image_url = EXCLUDED.image_url,
          cta_label = EXCLUDED.cta_label,
          cta_url = EXCLUDED.cta_url,
          display_order = EXCLUDED.display_order,
          updated_at = EXCLUDED.updated_at
      `
    }
  } catch {
    console.log('   (source upcoming_events table not created yet — will auto-seed from site_settings)')
  }

  const settings = await src`SELECT * FROM public.site_settings`
  for (const st of settings) {
    await dst`
      INSERT INTO public.site_settings (setting_key, setting_value, updated_at)
      VALUES (${st.setting_key}, ${st.setting_value}, ${st.updated_at})
      ON CONFLICT (setting_key) DO UPDATE SET
        setting_value = EXCLUDED.setting_value,
        updated_at = EXCLUDED.updated_at
    `
  }

  console.log('6/6 Syncing BIGSERIAL sequences...')
  await dst`SELECT setval(pg_get_serial_sequence('public.admin_users', 'id'), COALESCE((SELECT MAX(id) FROM public.admin_users), 1), (SELECT COUNT(*) > 0 FROM public.admin_users))`
  await dst`SELECT setval(pg_get_serial_sequence('public.songs', 'id'), COALESCE((SELECT MAX(id) FROM public.songs), 1), (SELECT COUNT(*) > 0 FROM public.songs))`
  await dst`SELECT setval(pg_get_serial_sequence('public.merch_items', 'id'), COALESCE((SELECT MAX(id) FROM public.merch_items), 1), (SELECT COUNT(*) > 0 FROM public.merch_items))`
  await dst`SELECT setval(pg_get_serial_sequence('public.upcoming_events', 'id'), COALESCE((SELECT MAX(id) FROM public.upcoming_events), 1), (SELECT COUNT(*) > 0 FROM public.upcoming_events))`

  console.log(
    `Done! Copied ${admins.length} admins, ${songs.length} songs, ${merch.length} merch items, and ${settings.length} site settings.`
  )
}

main().catch(err => {
  console.error('Migration failed:', err)
  process.exit(1)
})
