package com.carlofy.backend.notification;

/**
 * Pluggable transport interface for delivering Pickup/Delivery OTP codes.
 */
public interface OtpDeliveryChannel {
    boolean isConfigured();
    String channelName();
    boolean sendOtp(OtpNotificationPayload payload);
}
