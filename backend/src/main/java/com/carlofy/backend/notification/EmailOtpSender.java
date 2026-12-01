package com.carlofy.backend.notification;

import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

import java.time.format.DateTimeFormatter;

@Component
@RequiredArgsConstructor
public class EmailOtpSender implements OtpDeliveryChannel {

    private final JavaMailSender mailSender;

    @Value("${spring.mail.username:}")
    private String mailUsername;

    @Override
    public boolean isConfigured() {
        return mailUsername != null && !mailUsername.isBlank();
    }

    @Override
    public String channelName() {
        return "EMAIL";
    }

    @Override
    public boolean sendOtp(OtpNotificationPayload p) {
        if (!isConfigured() || p.getCustomerEmail() == null || p.getCustomerEmail().isBlank()) {
            return false;
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");

            helper.setFrom(mailUsername, "Carlofy Pickup & Delivery");
            helper.setTo(p.getCustomerEmail());
            String actionLabel = p.getOtpType().name().equals("PICKUP") ? "Vehicle Pickup" : "Vehicle Delivery";
            helper.setSubject("Carlofy " + actionLabel + " OTP • SR-" + p.getRequestId());

            String expiryStr = p.getExpiresAt() != null
                    ? p.getExpiresAt().format(DateTimeFormatter.ofPattern("dd MMM yyyy, hh:mm a"))
                    : "24 hours";

            String html = String.format(
                "<div style='font-family:sans-serif;max-width:480px;margin:auto;padding:28px;background:#08090c;color:#fff;border:1px solid #222;border-radius:16px;'>" +
                "<h2 style='color:#d9ff3f;font-style:italic;margin:0 0 8px;'>CARLOFY %s OTP</h2>" +
                "<p style='color:#cbd5e1;font-size:14px;margin:0 0 18px;'>Share this 6-digit code with your assigned mechanic for <strong>%s</strong> (SR-%d).</p>" +
                "<div style='background:#111622;border:1px solid #d9ff3f44;border-radius:12px;padding:18px;text-align:center;margin:18px 0;'>" +
                "<span style='font-size:32px;letter-spacing:10px;font-weight:900;color:#d9ff3f;'>%s</span>" +
                "</div>" +
                "<div style='background:#ffffff08;border-radius:10px;padding:14px;font-size:13px;color:#e2e8f0;line-height:1.6;'>" +
                "<div><strong>Mechanic:</strong> %s (%s)</div>" +
                "<div><strong>Time Window:</strong> %s</div>" +
                "<div><strong>Address:</strong> %s</div>" +
                "<div><strong>Valid Until:</strong> %s</div>" +
                "</div>" +
                "</div>",
                p.getOtpType().name(),
                escape(p.getVehicleLabel()),
                p.getRequestId(),
                escape(p.getPlainOtp()),
                escape(p.getMechanicName()),
                escape(p.getMechanicPhone()),
                escape(p.getPickupWindow()),
                escape(p.getAddressText()),
                escape(expiryStr)
            );

            helper.setText(html, true);
            mailSender.send(message);
            return true;
        } catch (Exception ex) {
            System.err.println("[EMAIL OTP WARNING] Failed to send email to " + p.getCustomerEmail() + ": " + ex.getMessage());
            return false;
        }
    }

    private String escape(String val) {
        if (val == null) return "—";
        return val.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }
}
