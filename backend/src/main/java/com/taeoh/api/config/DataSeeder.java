package com.taeoh.api.config;

import com.taeoh.api.entity.AdminUser;
import com.taeoh.api.repository.AdminUserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class DataSeeder implements CommandLineRunner {

    private final AdminUserRepository adminUserRepository;
    private final PasswordEncoder passwordEncoder;
    private final JdbcTemplate jdbcTemplate;
    private final String defaultAdminUsername;
    private final String defaultAdminPassword;

    public DataSeeder(
            AdminUserRepository adminUserRepository,
            PasswordEncoder passwordEncoder,
            JdbcTemplate jdbcTemplate,
            @Value("${app.admin.username}") String defaultAdminUsername,
            @Value("${app.admin.password}") String defaultAdminPassword
    ) {
        this.adminUserRepository = adminUserRepository;
        this.passwordEncoder = passwordEncoder;
        this.jdbcTemplate = jdbcTemplate;
        this.defaultAdminUsername = defaultAdminUsername;
        this.defaultAdminPassword = defaultAdminPassword;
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
    }
}
