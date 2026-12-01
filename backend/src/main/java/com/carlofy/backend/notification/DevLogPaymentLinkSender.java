package com.carlofy.backend.notification;

import com.carlofy.backend.model.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class DevLogPaymentLinkSender implements PaymentLinkSender {

    @Value("${app.payment.link-dev-log:true}")
    private boolean devLogEnabled;

    @Override
    public boolean isConfigured() {
        return devLogEnabled;
    }

    @Override
    public String channelName() {
        return "DEV_LOG";
    }

    @Override
    public boolean sendPaymentLink(User customer, PaymentLinkPayload payload) {
        if (!devLogEnabled) return false;
        System.out.println("============================================================");
        System.out.printf("[DEV PAYMENT LINK] SR-%d | Vehicle: %s | Amount: ₹%.2f%n",
                payload.getRequestId(), payload.getVehicleLabel(), payload.getAmount());
        System.out.printf("  Customer     : %s (%s / %s)%n",
                payload.getCustomerName(), payload.getCustomerEmail(), payload.getCustomerPhone());
        System.out.printf("  Garage UPI   : %s (%s)%n",
                payload.getGarageUpiId(), payload.getGarageName());
        System.out.printf("  UPI DeepLink : %s%n", payload.getUpiLink());
        if (payload.getWhatsappLink() != null) {
            System.out.printf("  WhatsApp URL : %s%n", payload.getWhatsappLink());
        }
        System.out.println("============================================================");
        return true;
    }
}
