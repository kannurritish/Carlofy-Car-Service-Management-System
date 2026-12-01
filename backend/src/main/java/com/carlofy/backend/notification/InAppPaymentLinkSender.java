package com.carlofy.backend.notification;

import com.carlofy.backend.model.Notification;
import com.carlofy.backend.model.User;
import com.carlofy.backend.repository.NotificationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

@Component
@RequiredArgsConstructor
public class InAppPaymentLinkSender implements PaymentLinkSender {

    private final NotificationRepository notificationRepository;

    @Override
    public boolean isConfigured() {
        return true;
    }

    @Override
    public String channelName() {
        return "IN_APP";
    }

    @Override
    public boolean sendPaymentLink(User customer, PaymentLinkPayload payload) {
        if (customer == null) return false;
        String msg = String.format(
                "Payment requested for SR-%d (%s): ₹%.0f to %s (%s). Open your Payments screen and tap Pay now.",
                payload.getRequestId(),
                payload.getVehicleLabel(),
                payload.getAmount(),
                payload.getGarageName(),
                payload.getGarageUpiId()
        );
        notificationRepository.save(Notification.builder()
                .user(customer)
                .message(msg)
                .createdAt(LocalDateTime.now())
                .isRead(false)
                .build());
        return true;
    }
}
