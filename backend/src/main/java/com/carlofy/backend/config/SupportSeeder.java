package com.carlofy.backend.config;

import com.carlofy.backend.model.Faq;
import com.carlofy.backend.model.SupportCategory;
import com.carlofy.backend.model.SupportSettings;
import com.carlofy.backend.repository.FaqRepository;
import com.carlofy.backend.repository.SupportCategoryRepository;
import com.carlofy.backend.repository.SupportSettingsRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@RequiredArgsConstructor
public class SupportSeeder implements CommandLineRunner {

    private final SupportCategoryRepository categoryRepository;
    private final FaqRepository faqRepository;
    private final SupportSettingsRepository settingsRepository;

    @Override
    public void run(String... args) {
        if (!settingsRepository.existsById(1L)) {
            settingsRepository.save(SupportSettings.builder()
                    .id(1L)
                    .phone("+91 90198 54584")
                    .email("support@carlofy.com")
                    .address("Carlofy Flagship Hub, 100 Feet Road, Indiranagar, Bengaluru 560038")
                    .workingHours("Mon - Sun: 08:00 AM - 10:00 PM IST (SOS 24/7)")
                    .callbacksEnabled(true)
                    .build());
        }

        if (categoryRepository.count() == 0) {
            List<String> names = List.of(
                    "Booking & Slots",
                    "Pickup & Delivery",
                    "Payments",
                    "Vehicles",
                    "Estimates & Extra Work",
                    "Account & Profile",
                    "SOS & Roadside",
                    "Other"
            );
            for (int i = 0; i < names.size(); i++) {
                categoryRepository.save(SupportCategory.builder()
                        .name(names.get(i))
                        .displayOrder(i + 1)
                        .active(true)
                        .build());
            }
        }

        if (faqRepository.count() == 0) {
            seedFaq("Booking & Slots", 1, "How do I book a car service?",
                    "Open \"Request for Service\" in the left sidebar, choose your vehicle, select one or more service packages, pick your preferred date and available time slot, choose Self Drop-off or Pickup & Delivery, and confirm your booking.");
            seedFaq("Booking & Slots", 2, "How do I reschedule or rebook a service?",
                    "Go to \"Service Status\", open your booking, and click \"Reschedule\" (available up to 2 hours before the slot start time, max 2 reschedules per booking). For completed or cancelled bookings, click \"Rebook\" to pre-fill a new booking with the same vehicle and services.");
            seedFaq("Pickup & Delivery", 1, "What is the Pickup & Delivery OTP used for?",
                    "The 6-digit OTP protects vehicle handover. Share the Pickup OTP with the assigned driver/mechanic when they collect your car, and share the Delivery OTP only after inspecting your car upon return.");
            seedFaq("Pickup & Delivery", 2, "How do I manage my pickup & delivery addresses?",
                    "Open \"Profile\" in the sidebar and scroll to Saved Addresses. You can add home/office addresses with GPS pins, set a default address, or edit/delete existing ones.");
            seedFaq("Payments", 1, "How do payments and UPI work on Carlofy?",
                    "Once your service is ready or completed, an invoice is generated under \"Service Status\" -> \"Pay Bill\". You can pay via UPI (GPay, PhonePe, Paytm, or QR/UPI ID), enter your UTR/reference if paying manually, and our team confirms the receipt.");
            seedFaq("Payments", 2, "Where can I download my service invoice or receipt?",
                    "Open \"Service Status\", select the completed booking, and view the itemized Bill & Payment Card showing base package cost, approved extra work, and payment confirmation status.");
            seedFaq("Vehicles", 1, "How do I add or update my vehicles?",
                    "Go to \"My Vehicles\" in the sidebar and click \"Add Vehicle\". Select your brand, model, fuel type, transmission, registration number, and current mileage. You can edit mileage or remove vehicles anytime.");
            seedFaq("Vehicles", 2, "Can I track service history and insurance expiry for each car?",
                    "Yes! Each vehicle card in \"My Vehicles\" tracks its Digital Garage twin, service history, and upcoming maintenance or document reminders.");
            seedFaq("Estimates & Extra Work", 1, "What happens if the mechanic finds extra work is needed?",
                    "If additional repairs or parts are required beyond the booked package, the mechanic sends an itemized estimate with photos/notes. Work only proceeds after you click Approve in \"Service Status\". If you decline, only the original scope is performed.");
            seedFaq("Account & Profile", 1, "How do I update my phone number or password?",
                    "Visit \"Profile\" to update your name and phone number, or go to \"Settings\" -> \"Security\" to change your password.");
            seedFaq("SOS & Roadside", 1, "When should I use SOS vs raising a support ticket?",
                    "Use \"SOS Emergency\" in the sidebar for immediate roadside breakdowns (tyre puncture, dead battery, fuel delivery, towing, lockout). Use Help & Support tickets for billing, booking, or post-service questions. In a life-threatening emergency, always call 112.");
            seedFaq("Other", 1, "How fast does the Carlofy support team respond?",
                    "Normal tickets are typically answered within 4 business hours, and Urgent tickets within 1 hour during working hours (08:00 AM - 10:00 PM IST).");
        }
    }

    private void seedFaq(String catName, int order, String q, String a) {
        categoryRepository.findByNameIgnoreCase(catName).ifPresent(cat ->
                faqRepository.save(Faq.builder()
                        .category(cat)
                        .question(q)
                        .answer(a)
                        .displayOrder(order)
                        .active(true)
                        .helpfulYes(0)
                        .helpfulNo(0)
                        .build()));
    }
}
