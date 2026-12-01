package com.taeoh.api.config;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.taeoh.api.entity.AdminUser;
import com.taeoh.api.repository.AdminUserRepository;
import com.taeoh.api.service.CatalogCacheService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

@Component
public class DataSeeder implements CommandLineRunner {

    private static final Pattern VALID_YT_ID = Pattern.compile("^[a-zA-Z0-9_-]{6,32}$");
    private static final Pattern ISO_DATE_PREFIX = Pattern.compile("^\\d{4}-\\d{2}-\\d{2}$");

    private final AdminUserRepository adminUserRepository;
    private final PasswordEncoder passwordEncoder;
    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;
    private final CatalogCacheService catalogCacheService;
    private final String defaultAdminUsername;
    private final String defaultAdminPassword;
    private final String youtubeApiKey;

    public DataSeeder(
            AdminUserRepository adminUserRepository,
            PasswordEncoder passwordEncoder,
            JdbcTemplate jdbcTemplate,
            ObjectMapper objectMapper,
            CatalogCacheService catalogCacheService,
            @Value("${app.admin.username}") String defaultAdminUsername,
            @Value("${app.admin.password}") String defaultAdminPassword,
            @Value("${app.youtube.api-key:}") String youtubeApiKey
    ) {
        this.adminUserRepository = adminUserRepository;
        this.passwordEncoder = passwordEncoder;
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
        this.catalogCacheService = catalogCacheService;
        this.defaultAdminUsername = defaultAdminUsername;
        this.defaultAdminPassword = defaultAdminPassword;
        this.youtubeApiKey = youtubeApiKey != null ? youtubeApiKey.trim() : "";
    }

    @Override
    public void run(String... args) {
        // Ensure 'featured', 'display_order', and unlimited TEXT image columns exist on pre-existing PostgreSQL tables
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.merch_items ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT TRUE"
        );
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.songs ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE"
        );
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.merch_items ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 0"
        );
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.merch_items ADD COLUMN IF NOT EXISTS category VARCHAR(60) NOT NULL DEFAULT 'Collectibles'"
        );
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.merch_items ADD COLUMN IF NOT EXISTS categories TEXT[]"
        );
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.merch_items ADD COLUMN IF NOT EXISTS statuses TEXT[]"
        );
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.songs ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 0"
        );
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.songs ADD COLUMN IF NOT EXISTS release_date VARCHAR(20)"
        );
        jdbcTemplate.execute(
                "WITH ranked AS (SELECT id, ROW_NUMBER() OVER (ORDER BY id ASC) AS rn FROM public.songs) " +
                "UPDATE public.songs s SET display_order = r.rn FROM ranked r WHERE s.id = r.id AND s.display_order <= 0"
        );
        jdbcTemplate.execute(
                "WITH ranked AS (SELECT id, ROW_NUMBER() OVER (ORDER BY id ASC) AS rn FROM public.merch_items) " +
                "UPDATE public.merch_items m SET display_order = r.rn FROM ranked r WHERE m.id = r.id AND m.display_order <= 0"
        );
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.merch_items ALTER COLUMN image_url TYPE TEXT"
        );
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.songs ALTER COLUMN cover_url TYPE TEXT"
        );
        jdbcTemplate.execute(
                "CREATE TABLE IF NOT EXISTS public.site_settings (" +
                "setting_key VARCHAR(120) PRIMARY KEY, " +
                "setting_value TEXT NOT NULL, " +
                "updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()" +
                ")"
        );
        jdbcTemplate.execute(
                "CREATE TABLE IF NOT EXISTS public.upcoming_events (" +
                "id BIGSERIAL PRIMARY KEY, " +
                "title VARCHAR(200) NOT NULL, " +
                "event_date VARCHAR(40) NOT NULL, " +
                "subtitle VARCHAR(200) NOT NULL DEFAULT 'YouTube Live', " +
                "image_url TEXT NOT NULL, " +
                "cta_label VARCHAR(80) NOT NULL DEFAULT 'Set Reminder', " +
                "cta_url VARCHAR(1000) NOT NULL DEFAULT 'https://www.youtube.com/c/TAeOH', " +
                "display_order INTEGER NOT NULL DEFAULT 0, " +
                "created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), " +
                "updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()" +
                ")"
        );
        jdbcTemplate.execute(
                "CREATE INDEX IF NOT EXISTS idx_upcoming_events_date ON public.upcoming_events (event_date ASC, id ASC)"
        );
        seedUpcomingEventsTableOnce();
        jdbcTemplate.execute(
                "CREATE INDEX IF NOT EXISTS idx_songs_display_order ON public.songs (display_order, id)"
        );
        jdbcTemplate.execute(
                "CREATE INDEX IF NOT EXISTS idx_songs_release_date ON public.songs (release_date DESC, id DESC)"
        );
        jdbcTemplate.execute(
                "CREATE INDEX IF NOT EXISTS idx_merch_display_order ON public.merch_items (display_order, id)"
        );
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.merch_items DROP CONSTRAINT IF EXISTS merch_items_status_check"
        );
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.merch_items ADD CONSTRAINT merch_items_status_check " +
                "CHECK (status IN ('AVAILABLE', 'PRE_ORDER', 'LIMITED', 'COMING_SOON', 'SOLD_OUT'))"
        );

        var existingAdmin = adminUserRepository.findByUsername(defaultAdminUsername);
        if (existingAdmin.isEmpty()) {
            AdminUser admin = new AdminUser();
            admin.setUsername(defaultAdminUsername);
            admin.setPasswordHash(passwordEncoder.encode(defaultAdminPassword));
            admin.setRole("ROLE_ADMIN");
            adminUserRepository.save(admin);
        } else if (defaultAdminPassword != null
                && !defaultAdminPassword.isBlank()
                && !"change-me-in-env".equals(defaultAdminPassword)
                && !passwordEncoder.matches(defaultAdminPassword, existingAdmin.get().getPasswordHash())) {
            AdminUser admin = existingAdmin.get();
            admin.setPasswordHash(passwordEncoder.encode(defaultAdminPassword));
            adminUserRepository.save(admin);
        }

        if (!youtubeApiKey.isEmpty()) {
            Thread.ofVirtual().name("yt-release-date-backfill").start(this::backfillMissingSongReleaseDates);
        }
    }

    private void seedUpcomingEventsTableOnce() {
        try {
            Integer seededFlag = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM public.site_settings WHERE setting_key = 'upcomingEventsTableSeeded'",
                    Integer.class
            );
            if (seededFlag != null && seededFlag > 0) {
                return;
            }

            Integer existingRows = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM public.upcoming_events",
                    Integer.class
            );
            if (existingRows != null && existingRows > 0) {
                markUpcomingTableSeeded();
                return;
            }

            List<String> jsonRows = jdbcTemplate.query(
                    "SELECT setting_value FROM public.site_settings WHERE setting_key = 'upcomingEventsJson'",
                    (rs, rowNum) -> rs.getString("setting_value")
            );

            int inserted = 0;
            if (!jsonRows.isEmpty() && jsonRows.get(0) != null && !jsonRows.get(0).isBlank()) {
                JsonNode arr = objectMapper.readTree(jsonRows.get(0));
                if (arr.isArray()) {
                    int order = 1;
                    for (JsonNode n : arr) {
                        String title = n.path("title").asText("").trim();
                        String eventDate = n.path("eventDate").asText("").trim();
                        if (title.isEmpty() || eventDate.isEmpty()) continue;
                        String subtitle = n.path("subtitle").asText("YouTube Live").trim();
                        String imageUrl = n.path("imageUrl").asText("/images/Song_1.jpg").trim();
                        String ctaLabel = n.path("ctaLabel").asText("Set Reminder").trim();
                        String ctaUrl = n.path("ctaUrl").asText("https://www.youtube.com/c/TAeOH").trim();
                        jdbcTemplate.update(
                                "INSERT INTO public.upcoming_events (title, event_date, subtitle, image_url, cta_label, cta_url, display_order) " +
                                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                                title,
                                eventDate,
                                subtitle.isEmpty() ? "YouTube Live" : subtitle,
                                imageUrl.isEmpty() ? "/images/Song_1.jpg" : imageUrl,
                                ctaLabel.isEmpty() ? "Set Reminder" : ctaLabel,
                                ctaUrl.isEmpty() ? "https://www.youtube.com/c/TAeOH" : ctaUrl,
                                order++
                        );
                        inserted++;
                    }
                }
            }

            if (inserted == 0) {
                LocalDate today = LocalDate.now(ZoneId.of("Asia/Bangkok"));
                Object[][] starters = new Object[][]{
                        {"Starlight Acoustic Night", today.plusDays(4) + "T20:00", "YouTube Live · Special Cover Set", "/images/Song_2.jpg", "Set Reminder", "https://www.youtube.com/c/TAeOH", 1},
                        {"TAeOH × Friends Collab", today.plusDays(9) + "T21:00", "Special Guest Stream", "/images/Song_5.jpg", "Watch Channel", "https://www.youtube.com/c/TAeOH", 2},
                        {"Next Merch Drop Reveal", today.plusDays(15) + "T19:00", "Limited Edition Preview", "/images/Merch_2.jpg", "Follow Updates", "https://x.com/taeotsunaide", 3},
                        {"Late-Night Chatting & Q&A", today.plusDays(21) + "T22:00", "Chill Talk · Starlight Lounge", "/images/Song_6.jpg", "Join Stream", "https://www.youtube.com/c/TAeOH", 4}
                };
                for (Object[] row : starters) {
                    jdbcTemplate.update(
                            "INSERT INTO public.upcoming_events (title, event_date, subtitle, image_url, cta_label, cta_url, display_order) " +
                            "VALUES (?, ?, ?, ?, ?, ?, ?)",
                            row
                    );
                }
            }

            markUpcomingTableSeeded();
            catalogCacheService.invalidateUpcomingEvents();
        } catch (Exception ignored) {
            // Non-blocking fallback
        }
    }

    private void markUpcomingTableSeeded() {
        jdbcTemplate.update(
                "INSERT INTO public.site_settings (setting_key, setting_value, updated_at) VALUES ('upcomingEventsTableSeeded', 'true', NOW()) " +
                "ON CONFLICT (setting_key) DO UPDATE SET setting_value = 'true', updated_at = NOW()"
        );
    }

    private void backfillMissingSongReleaseDates() {
        try {
            record PendingSong(long id, String youtubeId) {}
            List<PendingSong> pending = jdbcTemplate.query(
                    "SELECT id, youtube_id FROM public.songs WHERE release_date IS NULL OR release_date = ''",
                    (rs, rowNum) -> new PendingSong(rs.getLong("id"), rs.getString("youtube_id"))
            );
            if (pending.isEmpty()) return;

            List<PendingSong> valid = pending.stream()
                    .filter(p -> p.youtubeId() != null && VALID_YT_ID.matcher(p.youtubeId().trim()).matches())
                    .toList();
            if (valid.isEmpty()) return;

            HttpClient client = HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(5))
                    .followRedirects(HttpClient.Redirect.NORMAL)
                    .build();

            int updatedCount = 0;
            for (int start = 0; start < valid.size(); start += 50) {
                List<PendingSong> chunk = valid.subList(start, Math.min(valid.size(), start + 50));
                List<String> ids = new ArrayList<>(chunk.size());
                for (PendingSong p : chunk) {
                    String clean = p.youtubeId().trim();
                    if (!ids.contains(clean)) ids.add(clean);
                }
                String url = "https://www.googleapis.com/youtube/v3/videos?part=snippet&id="
                        + URLEncoder.encode(String.join(",", ids), StandardCharsets.UTF_8)
                        + "&key=" + URLEncoder.encode(youtubeApiKey, StandardCharsets.UTF_8);

                HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                        .timeout(Duration.ofSeconds(8))
                        .header("Accept", "application/json")
                        .GET()
                        .build();

                HttpResponse<InputStream> res = client.send(req, HttpResponse.BodyHandlers.ofInputStream());
                Map<String, String> dateByYtId = new HashMap<>();
                try (InputStream in = res.body()) {
                    if (res.statusCode() != 200) continue;
                    ByteArrayOutputStream out = new ByteArrayOutputStream(8192);
                    byte[] buf = new byte[4096];
                    int rem = 64 * 1024;
                    int n;
                    while (rem > 0 && (n = in.read(buf, 0, Math.min(buf.length, rem))) != -1) {
                        out.write(buf, 0, n);
                        rem -= n;
                    }
                    JsonNode items = objectMapper.readTree(out.toString(StandardCharsets.UTF_8)).path("items");
                    if (items.isArray()) {
                        for (JsonNode item : items) {
                            String ytId = item.path("id").asText("").trim();
                            String pub = item.path("snippet").path("publishedAt").asText("").trim();
                            if (!ytId.isEmpty() && pub.length() >= 10) {
                                String datePart = pub.substring(0, 10);
                                if (ISO_DATE_PREFIX.matcher(datePart).matches()) {
                                    dateByYtId.put(ytId, datePart);
                                }
                            }
                        }
                    }
                }

                for (PendingSong p : chunk) {
                    String date = dateByYtId.get(p.youtubeId().trim());
                    if (date != null) {
                        int year = Integer.parseInt(date.substring(0, 4));
                        int rows = jdbcTemplate.update(
                                "UPDATE public.songs SET release_date = ?, release_year = ? " +
                                "WHERE id = ? AND (release_date IS NULL OR release_date = '')",
                                date, year, p.id()
                        );
                        updatedCount += rows;
                    }
                }
            }

            if (updatedCount > 0) {
                catalogCacheService.invalidateSongs();
            }
        } catch (Exception ignored) {
            // Non-critical startup backfill; admin can always edit or auto-fill per song
        }
    }
}
