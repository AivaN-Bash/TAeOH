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
