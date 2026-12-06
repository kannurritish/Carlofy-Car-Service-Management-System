package com.carlofy.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import jakarta.mail.MessagingException;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.io.ByteArrayOutputStream;
import java.io.UnsupportedEncodingException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.Map;
import java.util.Properties;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);
    private static final String OAUTH_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
    private static final String GMAIL_SEND_ENDPOINT = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${app.email.gmail.client-id:}")
    private String gmailClientId;

    @Value("${app.email.gmail.client-secret:}")
    private String gmailClientSecret;

    @Value("${app.email.gmail.refresh-token:}")
    private String gmailRefreshToken;

    @Value("${app.email.gmail.sender:ritish1808@gmail.com}")
    private String gmailSender;

    @Value("${spring.mail.username:}")
    private String smtpUsername;

    @PostConstruct
    public void logMailConfigStatus() {
        boolean hasClientId = StringUtils.hasText(gmailClientId);
        boolean hasClientSecret = StringUtils.hasText(gmailClientSecret);
        boolean hasRefreshToken = StringUtils.hasText(gmailRefreshToken);
        boolean hasSender = StringUtils.hasText(gmailSender);
        String activeProvider = isGmailApiConfigured()
                ? "Gmail API (HTTPS)"
                : (mailSender != null && StringUtils.hasText(smtpUsername) ? "SMTP fallback" : "NONE (unconfigured)");
        log.info("Mail provider active: {} | GMAIL_CLIENT_ID={}, GMAIL_CLIENT_SECRET={}, GMAIL_REFRESH_TOKEN={}, GMAIL_SENDER={}",
                activeProvider, hasClientId, hasClientSecret, hasRefreshToken, hasSender);
    }

    public void sendOtpEmail(String toEmail, String otp) {
        String htmlContent = String.format(
            "<div style='font-family: sans-serif; max-width: 400px; margin: auto; padding: 30px; border: 1px solid #222; background-color: #000; color: #fff; border-radius: 15px; text-align: center;'>" +
            "<h2 style='color: #bbf7d0; font-style: italic; font-weight: 900; letter-spacing: -0.02em;'>RESET PASSWORD</h2>" +
            "<p style='color: #94a3b8; font-weight: 500;'>Your verification code is below. Enter this code to reset your password.</p>" +
            "<div style='background: #111; padding: 20px; border-radius: 10px; margin: 25px 0; border: 1px solid #333;'>" +
            "<span style='font-size: 32px; letter-spacing: 12px; font-weight: 900; color: #bbf7d0; margin-left: 12px;'>%s</span>" +
            "</div>" +
            "<p style='color: #64748b; font-size: 12px;'>This code will expire in 100 seconds. If you didn't request this, you can safely ignore this email.</p>" +
            "</div>",
            otp
        );
        sendEmail(toEmail, "Carlofy - Password Reset OTP", htmlContent);
    }

    public void sendContactInquiry(String name, String fromEmail, String subject, String messageContent) {
        String htmlContent = String.format(
            "<div style='font-family: sans-serif; padding: 20px; border: 1px solid #eee;'>" +
            "<h2>New Performance Inquiry</h2>" +
            "<p><strong>From:</strong> %s (%s)</p>" +
            "<p><strong>Subject:</strong> %s</p>" +
            "<div style='background: #f9f9f9; padding: 15px; border-radius: 5px; margin-top: 10px;'>%s</div>" +
            "</div>",
            name, fromEmail, subject, messageContent.replace("\n", "<br/>")
        );
        String recipient = StringUtils.hasText(gmailSender) ? gmailSender : smtpUsername;
        sendEmail(recipient, "New Contact Inquiry: " + subject, htmlContent);
    }

    private void sendEmail(String toEmail, String subject, String htmlContent) {
        if (isGmailApiConfigured()) {
            sendViaGmailApi(toEmail, subject, htmlContent);
            return;
        }
        sendViaSmtp(toEmail, subject, htmlContent);
    }

    private boolean isGmailApiConfigured() {
        return StringUtils.hasText(gmailClientId)
                && StringUtils.hasText(gmailClientSecret)
                && StringUtils.hasText(gmailRefreshToken);
    }

    private void sendViaGmailApi(String toEmail, String subject, String htmlContent) {
        try {
            String accessToken = fetchGmailAccessToken();
            String rawMime = buildBase64UrlMimeMessage(toEmail, subject, htmlContent);
            String payload = objectMapper.writeValueAsString(Map.of("raw", rawMime));

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(GMAIL_SEND_ENDPOINT))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + accessToken)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                log.error("Gmail API send error for {} (HTTP {}): {}", toEmail, resp.statusCode(), resp.body());
                throw new RuntimeException("Gmail API failed (HTTP " + resp.statusCode() + ")");
            }
            log.info("Email sent via Gmail API to {} (HTTP {})", toEmail, resp.statusCode());
        } catch (RuntimeException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Gmail API send failed for {}: {}", toEmail, ex.getMessage(), ex);
            throw new RuntimeException("Failed to send email via Gmail API: " + ex.getMessage(), ex);
        }
    }

    private String fetchGmailAccessToken() throws Exception {
        String form = "client_id=" + urlEncode(gmailClientId.trim())
                + "&client_secret=" + urlEncode(gmailClientSecret.trim())
                + "&refresh_token=" + urlEncode(gmailRefreshToken.trim())
                + "&grant_type=refresh_token";

        HttpRequest tokenReq = HttpRequest.newBuilder()
                .uri(URI.create(OAUTH_TOKEN_ENDPOINT))
                .timeout(Duration.ofSeconds(15))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form))
                .build();

        HttpResponse<String> resp = httpClient.send(tokenReq, HttpResponse.BodyHandlers.ofString());
        JsonNode node = objectMapper.readTree(resp.body());

        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            String errCode = node.path("error").asText("");
            String errDesc = node.path("error_description").asText(resp.body());
            if ("invalid_grant".equalsIgnoreCase(errCode)) {
                log.error("Gmail OAuth2 token refresh failed (HTTP {}, error='invalid_grant'): {}. "
                        + "Hint: The GMAIL_REFRESH_TOKEN has expired or been revoked. Generate a new refresh token and update GMAIL_REFRESH_TOKEN.",
                        resp.statusCode(), errDesc);
                throw new RuntimeException("Gmail authorization expired or was revoked (invalid_grant).");
            }
            log.error("Gmail OAuth2 token refresh failed (HTTP {}, error='{}'): {}",
                    resp.statusCode(), errCode, errDesc);
            throw new RuntimeException("Gmail OAuth2 error (" + errCode + "): " + errDesc);
        }

        String accessToken = node.path("access_token").asText("");
        if (!StringUtils.hasText(accessToken)) {
            log.error("Gmail OAuth2 token response missing access_token: {}", resp.body());
            throw new RuntimeException("Gmail OAuth2 response did not include an access token.");
        }
        return accessToken;
    }

    private String buildBase64UrlMimeMessage(String toEmail, String subject, String htmlContent)
            throws MessagingException, UnsupportedEncodingException, java.io.IOException {
        Session session = Session.getInstance(new Properties());
        MimeMessage mime = new MimeMessage(session);
        MimeMessageHelper helper = new MimeMessageHelper(mime, true, StandardCharsets.UTF_8.name());
        String senderAddr = StringUtils.hasText(gmailSender) ? gmailSender.trim() : "ritish1808@gmail.com";
        helper.setFrom(senderAddr, "Carlofy");
        helper.setTo(toEmail);
        helper.setSubject(subject);
        helper.setText(htmlContent, true);
        mime.saveChanges();

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        mime.writeTo(out);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(out.toByteArray());
    }

    private void sendViaSmtp(String toEmail, String subject, String htmlContent) {
        if (mailSender == null) {
            throw new RuntimeException("Email delivery is not configured (set GMAIL_* OAuth2 vars or SMTP settings).");
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true);
            String fromAddress = StringUtils.hasText(smtpUsername) ? smtpUsername : gmailSender;
            helper.setFrom(fromAddress, "Carlofy");
            helper.setTo(toEmail);
            helper.setSubject(subject);
            helper.setText(htmlContent, true);
            mailSender.send(message);
            log.info("Email sent via SMTP fallback to {}", toEmail);
        } catch (MailException | MessagingException | UnsupportedEncodingException ex) {
            log.error("SMTP email delivery failed for {}: {}", toEmail, ex.getMessage(), ex);
            throw new RuntimeException("SMTP email delivery failed: " + ex.getMessage(), ex);
        }
    }

    private static String urlEncode(String val) {
        return URLEncoder.encode(val, StandardCharsets.UTF_8);
    }
}
