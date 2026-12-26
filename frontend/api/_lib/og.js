import { mapGalleryItem, mapMerch, mapSong, withSchemaRecovery } from './db.js'
import { isSafeHttpUrl } from './security.js'

const DEFAULT_ORIGIN = 'https://frontend-cdov.vercel.app'
const DEFAULT_OG_IMAGE = '/images/Body.jpg?v=2'

const STATUS_LABELS = {
  AVAILABLE: 'In Stock',
  PRE_ORDER: 'Pre-Order Open',
  LIMITED: 'Limited Edition',
  COMING_SOON: 'Coming Soon',
  SOLD_OUT: 'Sold Out',
}

function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function truncateText(raw, maxLen = 190) {
  const clean = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
  if (clean.length <= maxLen) return clean
  return clean.slice(0, maxLen - 1).trimEnd() + '…'
}

function resolveOrigin(req) {
  const rawHost = String(req.headers?.['x-forwarded-host'] || req.headers?.host || '').split(',')[0].trim()
  if (/^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost) && !rawHost.startsWith('localhost')) {
    return `https://${rawHost}`
  }
  return DEFAULT_ORIGIN
}

function toAbsoluteOgImage(rawUrl, origin) {
  const trimmed = String(rawUrl || '').trim()
  if (!trimmed || trimmed.startsWith('data:')) {
    return `${origin}${DEFAULT_OG_IMAGE}`
  }
  if (trimmed.startsWith('/')) {
    if (!isSafeHttpUrl(trimmed, { allowRelativePath: true, maxLen: 2048 })) {
      return `${origin}${DEFAULT_OG_IMAGE}`
    }
    return `${origin}${trimmed}`
  }
  if (isSafeHttpUrl(trimmed, { allowRelativePath: false, maxLen: 2048 })) {
    return trimmed
  }
  return `${origin}${DEFAULT_OG_IMAGE}`
}

function parsePositiveId(raw) {
  const clean = String(raw || '').trim()
  if (!/^\d{1,15}$/.test(clean)) return null
  const num = Number(clean)
  return Number.isSafeInteger(num) && num > 0 ? num : null
}

function buildSectionFallback(route, origin) {
  if (route === 'songs') {
    return {
      title: 'Songs & Covers — TAeOH テオ',
      description:
        'Explore TAeOH song covers, Thai adaptations, collaborations, and live music performances.',
      canonicalUrl: `${origin}/songs`,
      imageUrl: `${origin}${DEFAULT_OG_IMAGE}`,
      imageAlt: 'TAeOH テオ — Songs & Covers Archive',
    }
  }
  if (route === 'merch') {
    return {
      title: 'Official Merchandise — TAeOH テオ',
      description:
        'Limited TAeOH collectibles, badges, acrylic standees, and official pre-order drops.',
      canonicalUrl: `${origin}/merch`,
      imageUrl: `${origin}${DEFAULT_OG_IMAGE}`,
      imageAlt: 'TAeOH テオ — Official Merchandise',
    }
  }
  if (route === 'gallery') {
    return {
      title: 'Fan Art Gallery — TAeOH テオ',
      description:
        'Starlight Polaroid memories and community illustrations drawn for VTuber TAeOH テオ.',
      canonicalUrl: `${origin}/gallery`,
      imageUrl: `${origin}${DEFAULT_OG_IMAGE}`,
      imageAlt: 'TAeOH テオ — Starlight Fan Art Gallery',
    }
  }
  return {
    title: 'TAeOH テオ — Songs Sung Under Lavender Skies ✦',
    description:
      'คุณพร้อมเป็นส่วนหนึ่งในเรื่องราวของผมหรือยังครับ? Official hub for TAeOH song covers, live schedule, fan art gallery & limited merch.',
    canonicalUrl: `${origin}/`,
    imageUrl: `${origin}${DEFAULT_OG_IMAGE}`,
    imageAlt: 'TAeOH テオ — Official VTuber Key Visual',
  }
}

export function buildOgHtmlDocument(meta) {
  const title = escapeHtml(meta.title)
  const desc = escapeHtml(truncateText(meta.description, 200))
  const url = escapeHtml(meta.canonicalUrl)
  const image = escapeHtml(meta.imageUrl)
  const imageAlt = escapeHtml(meta.imageAlt || meta.title)

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <meta name="description" content="${desc}" />
  <link rel="canonical" href="${url}" />
  <meta name="theme-color" content="#a288c7" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content="th_TH" />
  <meta property="og:locale:alternate" content="en_US" />
  <meta property="og:site_name" content="TAeOH テオ · Official Site" />
  <meta property="og:url" content="${url}" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  <meta property="og:image" content="${image}" />
  <meta property="og:image:secure_url" content="${image}" />
  <meta property="og:image:alt" content="${imageAlt}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:site" content="@taeotsunaide" />
  <meta name="twitter:creator" content="@taeotsunaide" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${desc}" />
  <meta name="twitter:image" content="${image}" />
  <meta name="twitter:image:alt" content="${imageAlt}" />
</head>
<body>
  <h1>${title}</h1>
  <p>${desc}</p>
  <a href="${url}">${url}</a>
</body>
</html>`
}

export async function renderDynamicOgHtml(req, res, sql, searchParams) {
  const origin = resolveOrigin(req)
  const route = String(searchParams.get('route') || '').trim().toLowerCase()
  let meta = buildSectionFallback(route, origin)

  try {
    if (route === 'songs') {
      const songId = parsePositiveId(searchParams.get('song'))
      if (songId) {
        const rows = await withSchemaRecovery(
          sql,
          () => sql`SELECT * FROM public.songs WHERE id = ${songId} LIMIT 1`
        )
        if (rows[0]) {
          const song = mapSong(rows[0])
          const durationPart = song.duration ? ` (${song.duration})` : ''
          meta = {
            title: `${song.title} — ${song.artist} | TAeOH テオ`,
            description: `Listen to "${song.title}" by ${song.artist}${durationPart} on TAeOH's official music archive.`,
            canonicalUrl: `${origin}/songs?song=${song.id}`,
            imageUrl: toAbsoluteOgImage(song.coverUrl, origin),
            imageAlt: `${song.title} — ${song.artist}`,
          }
        }
      }
    } else if (route === 'merch') {
      const merchId = parsePositiveId(searchParams.get('merch'))
      if (merchId) {
        // Strictly filter is_draft = FALSE so unpublished merch never leaks into OG previews
        const rows = await withSchemaRecovery(
          sql,
          () => sql`SELECT * FROM public.merch_items WHERE id = ${merchId} AND is_draft = FALSE LIMIT 1`
        )
        if (rows[0]) {
          const item = mapMerch(rows[0])
          const statusLabel = STATUS_LABELS[item.status] || item.status
          const prefix = [item.editionLabel, statusLabel].filter(Boolean).join(' · ')
          meta = {
            title: `${item.name} (${item.price}) | TAeOH テオ Merch`,
            description: prefix ? `${prefix} — ${item.description}` : item.description,
            canonicalUrl: `${origin}/merch?merch=${item.id}`,
            imageUrl: toAbsoluteOgImage(item.imageUrl, origin),
            imageAlt: `${item.name} — TAeOH Official Merch`,
          }
        }
      }
    } else if (route === 'gallery') {
      const artId = parsePositiveId(searchParams.get('art'))
      if (artId) {
        const rows = await withSchemaRecovery(
          sql,
          () => sql`SELECT * FROM public.gallery_items WHERE id = ${artId} LIMIT 1`
        )
        if (rows[0]) {
          const art = mapGalleryItem(rows[0])
          meta = {
            title: `${art.title} — Art by ${art.artist} | TAeOH テオ Gallery`,
            description:
              art.description ||
              `Fan art "${art.title}" by ${art.artist} in TAeOH's Starlight Polaroid Gallery.`,
            canonicalUrl: `${origin}/gallery?art=${art.id}`,
            imageUrl: toAbsoluteOgImage(art.imageUrl, origin),
            imageAlt: `${art.title} by ${art.artist}`,
          }
        }
      }
    }
  } catch {
    // Degrade cleanly to section fallback if DB is momentarily unreachable
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600')
  res.setHeader('Vary', 'User-Agent')
  res.setHeader('X-TAeOH-OG', '1')
  if (String(req.method || 'GET').toUpperCase() === 'HEAD') {
    return res.status(200).end()
  }
  return res.status(200).send(buildOgHtmlDocument(meta))
}
