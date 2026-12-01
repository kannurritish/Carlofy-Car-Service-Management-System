package com.carlofy.backend.notification;

import com.carlofy.backend.model.User;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

/**
 * Pluggable email payment-request / link sender via JavaMail.
 */
@Component
@RequiredArgsConstructor
public class EmailPaymentRequestSender implements PaymentLinkSender {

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
    public boolean sendPaymentLink(User customer, PaymentLinkPayload payload) {
        if (!isConfigured() || payload.getCustomerEmail() == null || payload.getCustomerEmail().isBlank()) {
            return false;
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");

            helper.setFrom(mailUsername, "Carlofy Billing");
            helper.setTo(payload.getCustomerEmail());
            helper.setSubject("Carlofy Payment Requested • SR-" + payload.getRequestId());

            String html = String.format(
                "<div style='font-family:sans-serif;max-width:480px;margin:auto;padding:28px;background:#08090c;color:#fff;border:1px solid #222;border-radius:16px;'>" +
                "<h2 style='color:#d9ff3f;font-style:italic;margin:0 0 8px;'>PAYMENT REQUESTED • SR-%d</h2>" +
                "<p style='color:#cbd5e1;font-size:14px;margin:0 0 16px;'>Your service for <strong>%s</strong> is ready. Open your Carlofy portal and tap <strong>Pay now</strong> to complete payment.</p>" +
                "<div style='background:#111622;border:1px solid #d9ff3f44;border-radius:12px;padding:18px;text-align:center;margin:16px 0;'>" +
                "<div style='font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:2px;'>Total Amount</div>" +
                "<div style='font-size:30px;font-weight:900;color:#d9ff3f;margin-top:4px;'>₹%.2f</div>" +
                "</div>" +
                "<div style='background:#ffffff08;border-radius:10px;padding:14px;font-size:13px;color:#e2e8f0;line-height:1.6;'>" +
                "<div><strong>Garage:</strong> %s</div>" +
                "<div><strong>Garage UPI ID:</strong> %s</div>" +
                "<div><strong>Requested By:</strong> %s</div>" +
                "</div>" +
                "</div>",
                payload.getRequestId(),
                escape(payload.getVehicleLabel()),
                payload.getAmount() != null ? payload.getAmount() : 0.0,
                escape(payload.getGarageName()),
                escape(payload.getGarageUpiId()),
                escape(payload.getSentByName())
            );

            helper.setText(html, true);
            mailSender.send(message);
            return true;
        } catch (Exception ex) {
            System.err.println("[EMAIL PAYMENT WARNING] Failed to send email to " + payload.getCustomerEmail() + ": " + ex.getMessage());
            return false;
        }
    }

    private String escape(String s) {
        if (s == null) return "N/A";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }
}
