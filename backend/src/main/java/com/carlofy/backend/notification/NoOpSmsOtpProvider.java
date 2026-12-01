package com.carlofy.backend.notification;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Default SMS provider stub. Replace with a real SMS provider bean (e.g. Twilio)
 * and set app.sms.enabled=true when integrating an SMS gateway.
 */
@Component
public class NoOpSmsOtpProvider implements SmsOtpProvider {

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
    public boolean sendOtp(OtpNotificationPayload payload) {
        if (!smsEnabled || payload.getCustomerPhone() == null || payload.getCustomerPhone().isBlank()) {
            return false;
        }
        System.out.printf("[SMS GATEWAY] To %s: Carlofy %s OTP is %s (SR-%d, Mech: %s %s, Window: %s)%n",
                payload.getCustomerPhone(), payload.getOtpType(), payload.getPlainOtp(),
                payload.getRequestId(), payload.getMechanicName(), payload.getMechanicPhone(), payload.getPickupWindow());
        return true;
    }
}
