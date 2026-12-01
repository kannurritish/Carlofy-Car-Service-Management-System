package com.carlofy.backend.notification;

/**
 * Specialized interface for SMS OTP providers (e.g., Twilio, AWS SNS, MSG91).
 */
public interface SmsOtpProvider extends OtpDeliveryChannel {
}
