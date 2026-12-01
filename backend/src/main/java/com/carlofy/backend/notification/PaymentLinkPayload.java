package com.carlofy.backend.notification;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class PaymentLinkPayload {
    private Long requestId;
    private String vehicleLabel;
    private Double amount;
    private String garageUpiId;
    private String garageName;
    private String upiLink;
    private String whatsappLink;
    private String customerName;
    private String customerPhone;
    private String customerEmail;
    private String sentByName;
    private String sentByRole;
}
