package com.carlofy.backend.notification;

import com.carlofy.backend.model.PickupOtp;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@Builder
public class OtpNotificationPayload {
    private Long requestId;
    private Long customerId;
    private String customerName;
    private String customerEmail;
    private String customerPhone;
    private String vehicleLabel;
    private PickupOtp.OtpType otpType;
    private String plainOtp;
    private LocalDateTime expiresAt;
    private String mechanicName;
    private String mechanicPhone;
    private String pickupWindow;
    private String addressText;
}
