package com.taeoh.api.controller;

import com.taeoh.api.dto.AuthDtos.AuthResponse;
import com.taeoh.api.dto.AuthDtos.LoginRequest;
import com.taeoh.api.entity.AdminUser;
import com.taeoh.api.repository.AdminUserRepository;
import com.taeoh.api.security.JwtService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.concurrent.ConcurrentHashMap;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final int MAX_FAILED_ATTEMPTS = 8;
    private static final long WINDOW_MS = 5 * 60 * 1000L; // 5 minutes
    private static final int MAX_TRACKED_IPS = 2048;

    private record AttemptWindow(int count, long windowStartMs) {}

    private final AdminUserRepository adminUserRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final String dummyPasswordHash;
    private final ConcurrentHashMap<String, AttemptWindow> failedAttempts = new ConcurrentHashMap<>();

    public AuthController(
            AdminUserRepository adminUserRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService
    ) {
        this.adminUserRepository = adminUserRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        // Pre-computed once at boot so unknown-username checks run constant-time BCrypt
        this.dummyPasswordHash = passwordEncoder.encode("taeoh-constant-time-guard");
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest httpRequest) {
        String clientIp = extractClientIp(httpRequest);
        long now = System.currentTimeMillis();

        AttemptWindow window = failedAttempts.get(clientIp);
        if (window != null && (now - window.windowStartMs()) < WINDOW_MS && window.count() >= MAX_FAILED_ATTEMPTS) {
            throw new ResponseStatusException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Too many failed login attempts. Please wait a few minutes and try again."
            );
        }

        AdminUser admin = adminUserRepository.findByUsername(request.username().trim()).orElse(null);
        String hashToCheck = admin != null ? admin.getPasswordHash() : dummyPasswordHash;
        boolean passwordOk = passwordEncoder.matches(request.password(), hashToCheck);

        if (admin == null || !passwordOk) {
            recordFailure(clientIp, now);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        }

        failedAttempts.remove(clientIp);
        String token = jwtService.generateToken(admin.getUsername(), admin.getRole());
        return new AuthResponse(token, admin.getUsername(), admin.getRole());
    }

    private void recordFailure(String clientIp, long now) {
        if (failedAttempts.size() >= MAX_TRACKED_IPS) {
            failedAttempts.entrySet().removeIf(e -> (now - e.getValue().windowStartMs()) >= WINDOW_MS);
            if (failedAttempts.size() >= MAX_TRACKED_IPS) {
                failedAttempts.clear();
            }
        }
        failedAttempts.compute(clientIp, (k, prev) -> {
            if (prev == null || (now - prev.windowStartMs()) >= WINDOW_MS) {
                return new AttemptWindow(1, now);
            }
            return new AttemptWindow(prev.count() + 1, prev.windowStartMs());
        });
    }

    private static String extractClientIp(HttpServletRequest req) {
        String realIp = req.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) {
            int comma = realIp.indexOf(',');
            return (comma > 0 ? realIp.substring(0, comma) : realIp).trim();
        }
        String xff = req.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            int comma = xff.indexOf(',');
            return (comma > 0 ? xff.substring(0, comma) : xff).trim();
        }
        String remote = req.getRemoteAddr();
        return remote != null ? remote : "unknown";
    }
}
