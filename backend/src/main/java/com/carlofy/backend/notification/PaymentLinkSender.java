package com.carlofy.backend.notification;

import com.carlofy.backend.model.User;

/**
 * Pluggable interface for sending UPI payment links to customers
 * (e.g., in-app notification, SMS gateway, WhatsApp API, or dev console log).
 */
public interface PaymentLinkSender {
    boolean isConfigured();

    String channelName();

    boolean sendPaymentLink(User customer, PaymentLinkPayload payload);
}
