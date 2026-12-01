package com.carlofy.backend.service;

import com.carlofy.backend.exception.BadRequestException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * Backend-only Supabase Storage client.
 * Keeps SUPABASE_SERVICE_KEY strictly on the server:
 *  - Private bucket (fault videos, repair evidence, SOS photos, support attachments, profile pictures):
 *    uploads via service_role key and generates short-lived signed URLs on demand.
 *  - Public bucket (brand logos, car images): returns public object URLs.
 */
@Service
public class SupabaseStorageService {

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Value("${supabase.url:}")
    private String supabaseUrl;

    @Value("${supabase.service-key:}")
    private String serviceKey;

    @Value("${supabase.storage.private-bucket:carlofy-private}")
    private String privateBucket;

    @Value("${supabase.storage.public-bucket:carlofy-public}")
    private String publicBucket;

    @Value("${supabase.storage.signed-url-ttl-seconds:3600}")
    private int signedUrlTtlSeconds;

    public boolean isConfigured() {
        return StringUtils.hasText(supabaseUrl) && StringUtils.hasText(serviceKey);
    }

    public void uploadPrivate(String objectPath, byte[] bytes, String contentType) {
        uploadObject(privateBucket, objectPath, bytes, contentType);
    }

    public void deletePrivate(String objectPath) {
        if (!isConfigured() || !StringUtils.hasText(objectPath)) {
            return;
        }
        try {
            String base = normalizeBaseUrl();
            String endpoint = base + "/storage/v1/object/" + privateBucket + "/" + encodePath(objectPath);
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + serviceKey)
                    .header("apikey", serviceKey)
                    .DELETE()
                    .build();
            httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        } catch (Exception ignored) {
            // Best-effort cleanup during scheduled retention
        }
    }

    public String uploadPublic(String objectPath, byte[] bytes, String contentType) {
        uploadObject(publicBucket, objectPath, bytes, contentType);
        String base = normalizeBaseUrl();
        return base + "/storage/v1/object/public/" + publicBucket + "/" + encodePath(objectPath);
    }

    public String createSignedUrl(String objectPath) {
        if (!isConfigured()) {
            throw new BadRequestException("Supabase Storage is not configured.");
        }
        try {
            String base = normalizeBaseUrl();
            String endpoint = base + "/storage/v1/object/sign/" + privateBucket + "/" + encodePath(objectPath);
            String body = "{\"expiresIn\":" + Math.max(60, signedUrlTtlSeconds) + "}";

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + serviceKey)
                    .header("apikey", serviceKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new BadRequestException("Failed to sign Supabase Storage URL (HTTP " + resp.statusCode() + ").");
            }
            JsonNode node = objectMapper.readTree(resp.body());
            String signedPath = node.path("signedURL").asText("");
            if (!StringUtils.hasText(signedPath)) {
                throw new BadRequestException("Supabase Storage did not return a signedURL.");
            }
            if (signedPath.startsWith("http://") || signedPath.startsWith("https://")) {
                return signedPath;
            }
            return base + "/storage/v1" + (signedPath.startsWith("/") ? signedPath : "/" + signedPath);
        } catch (BadRequestException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new BadRequestException("Error generating signed URL: " + ex.getMessage());
        }
    }

    private void uploadObject(String bucket, String objectPath, byte[] bytes, String contentType) {
        if (!isConfigured()) {
            throw new BadRequestException("Supabase Storage is not configured.");
        }
        try {
            String base = normalizeBaseUrl();
            String endpoint = base + "/storage/v1/object/" + bucket + "/" + encodePath(objectPath);
            String ct = StringUtils.hasText(contentType) ? contentType : "application/octet-stream";

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(30))
                    .header("Authorization", "Bearer " + serviceKey)
                    .header("apikey", serviceKey)
                    .header("Content-Type", ct)
                    .header("x-upsert", "true")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(bytes))
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new BadRequestException("Failed to upload file to Supabase Storage (HTTP " + resp.statusCode() + ").");
            }
        } catch (BadRequestException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new BadRequestException("Error uploading to Supabase Storage: " + ex.getMessage());
        }
    }

    private String normalizeBaseUrl() {
        return supabaseUrl
                .trim()
                .replaceAll("/+(rest|storage)/v1/*$", "")
                .replaceAll("/+$", "");
    }

    private String encodePath(String path) {
        String[] parts = path.split("/");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < parts.length; i++) {
            if (i > 0) sb.append('/');
            sb.append(URLEncoder.encode(parts[i], StandardCharsets.UTF_8).replace("+", "%20"));
        }
        return sb.toString();
    }
}
