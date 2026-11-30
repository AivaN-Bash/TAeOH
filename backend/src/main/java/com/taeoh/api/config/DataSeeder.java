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
        // Ensure 'featured' columns exist on pre-existing PostgreSQL tables safely
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.merch_items ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT TRUE"
        );
        jdbcTemplate.execute(
                "ALTER TABLE IF EXISTS public.songs ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE"
        );

        if (adminUserRepository.findByUsername(defaultAdminUsername).isEmpty()) {
            AdminUser admin = new AdminUser();
            admin.setUsername(defaultAdminUsername);
            admin.setPasswordHash(passwordEncoder.encode(defaultAdminPassword));
            admin.setRole("ROLE_ADMIN");
            adminUserRepository.save(admin);
        }
    }
}
