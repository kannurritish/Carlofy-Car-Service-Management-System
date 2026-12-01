package com.carlofy.backend.notification;

import com.carlofy.backend.model.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Pluggable SMS payment-link sender stub. Enable with app.sms.enabled=true
 * and wire your SMS provider SDK (Twilio, MSG91, AWS SNS) here.
 */
@Component
public class SmsPaymentLinkSender implements PaymentLinkSender {

    @Value("${app.sms.enabled:false}")
    private boolean smsEnabled;

    @Override
    public boolean isConfigured() {
        return smsEnabled;
    }

    @Override
    public String channelName() {
        return "SMS";
    }

    @Override
    public boolean sendPaymentLink(User customer, PaymentLinkPayload payload) {
        if (!smsEnabled || payload.getCustomerPhone() == null || payload.getCustomerPhone().isBlank()) {
            return false;
        }
        System.out.printf("[SMS PAYMENT LINK] To %s: Pay ₹%.2f for Carlofy SR-%d via %s -> %s%n",
                payload.getCustomerPhone(),
                payload.getAmount(),
                payload.getRequestId(),
                payload.getGarageUpiId(),
                payload.getUpiLink());
        return true;
    }
}
