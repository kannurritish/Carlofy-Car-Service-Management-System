package com.carlofy.backend.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.mail.MessagingException;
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

import java.io.UnsupportedEncodingException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);
    private static final String BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${app.email.brevo-api-key:}")
    private String brevoApiKey;

    @Value("${app.email.from:}")
    private String emailFrom;

    @Value("${spring.mail.username:}")
    private String smtpUsername;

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
        String recipient = StringUtils.hasText(smtpUsername) ? smtpUsername : extractAddress(emailFrom);
        sendEmail(recipient, "New Contact Inquiry: " + subject, htmlContent);
    }

    private void sendEmail(String toEmail, String subject, String htmlContent) {
        if (StringUtils.hasText(brevoApiKey)) {
            sendViaBrevo(toEmail, subject, htmlContent);
            return;
        }
        sendViaSmtp(toEmail, subject, htmlContent);
    }

    private void sendViaBrevo(String toEmail, String subject, String htmlContent) {
        String senderEmail = extractAddress(StringUtils.hasText(emailFrom) ? emailFrom : smtpUsername);
        if (!StringUtils.hasText(senderEmail)) {
            throw new RuntimeException("EMAIL_FROM is not configured for Brevo email delivery.");
        }
        String senderName = extractName(emailFrom);
        try {
            String payload = objectMapper.writeValueAsString(Map.of(
                    "sender", Map.of("name", senderName, "email", senderEmail),
                    "to", List.of(Map.of("email", toEmail)),
                    "subject", subject,
                    "htmlContent", htmlContent
            ));

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(BREVO_ENDPOINT))
                    .timeout(Duration.ofSeconds(15))
                    .header("api-key", brevoApiKey.trim())
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                log.error("Brevo API error sending email to {} (HTTP {}): {}", toEmail, resp.statusCode(), resp.body());
                throw new RuntimeException("Brevo API rejected email (HTTP " + resp.statusCode() + "): " + resp.body());
            }
            log.info("Email sent via Brevo to {} (HTTP {})", toEmail, resp.statusCode());
        } catch (RuntimeException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Brevo API request failed for {}: {}", toEmail, ex.getMessage(), ex);
            throw new RuntimeException("Failed to send email via Brevo: " + ex.getMessage(), ex);
        }
    }

    private void sendViaSmtp(String toEmail, String subject, String htmlContent) {
        if (mailSender == null) {
            throw new RuntimeException("Email delivery is not configured (set BREVO_API_KEY or SMTP settings).");
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true);
            String fromAddress = StringUtils.hasText(smtpUsername) ? smtpUsername : extractAddress(emailFrom);
            helper.setFrom(fromAddress, "Carlofy Support");
            helper.setTo(toEmail);
            helper.setSubject(subject);
            helper.setText(htmlContent, true);
            mailSender.send(message);
            log.info("Email sent via SMTP to {}", toEmail);
        } catch (MailException | MessagingException | UnsupportedEncodingException ex) {
            log.error("SMTP email delivery failed for {}: {}", toEmail, ex.getMessage(), ex);
            throw new RuntimeException("SMTP email delivery failed: " + ex.getMessage(), ex);
        }
    }

    private String extractAddress(String from) {
        if (!StringUtils.hasText(from)) return "";
        int lt = from.indexOf('<');
        int gt = from.indexOf('>');
        if (lt >= 0 && gt > lt) {
            return from.substring(lt + 1, gt).trim();
        }
        return from.trim();
    }

    private String extractName(String from) {
        if (!StringUtils.hasText(from)) return "Carlofy Support";
        int lt = from.indexOf('<');
        if (lt > 0) {
            String name = from.substring(0, lt).trim();
            if (StringUtils.hasText(name)) return name;
        }
        return "Carlofy Support";
    }
}
