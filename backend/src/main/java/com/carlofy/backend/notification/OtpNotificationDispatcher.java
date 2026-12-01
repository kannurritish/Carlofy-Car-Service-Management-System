package com.carlofy.backend.notification;

import com.carlofy.backend.model.Notification;
import com.carlofy.backend.model.User;
import com.carlofy.backend.repository.NotificationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class OtpNotificationDispatcher {

    private final SmsOtpProvider smsOtpProvider;
    private final EmailOtpSender emailOtpSender;
    private final NotificationRepository notificationRepository;

    @Value("${app.otp.dev-console-log:true}")
    private boolean devConsoleLog;

    /**
     * Dispatches OTP via SMS if configured, otherwise JavaMail email,
     * creates an in-app notification, and optionally logs to console in dev mode.
     *
     * @return primary channel used ("SMS", "EMAIL", or "IN_APP")
     */
    public String dispatchOtp(User customer, OtpNotificationPayload payload) {
        if (devConsoleLog) {
            System.out.println("============================================================");
            System.out.printf("[DEV OTP CONSOLE] SR-%d | %s OTP = %s%n",
                    payload.getRequestId(), payload.getOtpType(), payload.getPlainOtp());
            System.out.printf("  Customer : %s (%s / %s)%n",
                    payload.getCustomerName(), payload.getCustomerEmail(), payload.getCustomerPhone());
            System.out.printf("  Mechanic : %s (%s)%n",
                    payload.getMechanicName(), payload.getMechanicPhone());
            System.out.printf("  Window   : %s | Expires: %s%n",
                    payload.getPickupWindow(), payload.getExpiresAt());
            System.out.println("============================================================");
        }

        // Save in-app notification for the owning customer
        if (customer != null) {
            String action = payload.getOtpType().name().equals("PICKUP") ? "Pickup" : "Delivery";
            String inAppMsg = String.format(
                    "%s OTP for SR-%d (%s): %s. Mechanic: %s (%s) • Window: %s.",
                    action,
                    payload.getRequestId(),
                    payload.getVehicleLabel(),
                    payload.getPlainOtp(),
                    payload.getMechanicName() != null ? payload.getMechanicName() : "Assigned Technician",
                    payload.getMechanicPhone() != null && !payload.getMechanicPhone().isBlank() ? payload.getMechanicPhone() : "N/A",
                    payload.getPickupWindow() != null ? payload.getPickupWindow() : "Scheduled"
            );
            // Keep within notification.message length if column is VARCHAR(255)
            if (inAppMsg.length() > 250) {
                inAppMsg = inAppMsg.substring(0, 247) + "...";
            }
            notificationRepository.save(Notification.builder()
                    .user(customer)
                    .message(inAppMsg)
                    .createdAt(LocalDateTime.now())
                    .isRead(false)
                    .build());
        }

        if (smsOtpProvider.isConfigured() && smsOtpProvider.sendOtp(payload)) {
            return smsOtpProvider.channelName();
        }
        if (emailOtpSender.isConfigured() && emailOtpSender.sendOtp(payload)) {
            return emailOtpSender.channelName();
        }
        return "IN_APP";
    }
}
