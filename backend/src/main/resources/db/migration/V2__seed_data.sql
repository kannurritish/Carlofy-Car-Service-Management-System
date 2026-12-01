-- ==============================================================================
-- V2__seed_data.sql — Idempotent PostgreSQL Seed Data
-- Seeds: slots, pricing_configs, car_brands, car_models, service_categories,
--        service_packages, package_inclusions, sos_services, support_settings,
--        support_categories, faqs, payment_settings, and initial admin user.
-- ==============================================================================

-- 1. 5 Fixed Daily Service Slots (capacity 30 each)
INSERT INTO service_slots (label, start_time, end_time, capacity) VALUES
    ('09:00 AM - 11:00 AM', '09:00:00', '11:00:00', 30),
    ('11:00 AM - 01:00 PM', '11:00:00', '13:00:00', 30),
    ('02:00 PM - 04:00 PM', '14:00:00', '16:00:00', 30),
    ('04:00 PM - 06:00 PM', '16:00:00', '18:00:00', 30),
    ('06:00 PM - 08:00 PM', '18:00:00', '20:00:00', 30)
ON CONFLICT (label) DO NOTHING;

-- 2. Pricing Configs
INSERT INTO pricing_configs (service_type, base_price, labor_hours, part_cost_estimate, seasonal_multiplier, active_season) VALUES
    ('Oil Change', NULL, 1.5, 1200, 1.0, 'NORMAL'),
    ('Brake Service', NULL, 2.0, 1500, 1.0, 'NORMAL'),
    ('Battery Service', NULL, 1.0, 3500, 1.0, 'NORMAL'),
    ('Wheel Alignment', NULL, 1.0, 600, 1.0, 'NORMAL'),
    ('AC Service', NULL, 2.5, 2000, 1.0, 'NORMAL'),
    ('Car Wash', NULL, 0.5, 300, 1.0, 'NORMAL'),
    ('Engine Diagnostics', NULL, 3.0, 1000, 1.0, 'NORMAL'),
    ('Suspension Check', NULL, 2.0, 800, 1.0, 'NORMAL'),
    ('Clutch Repair', NULL, 5.0, 4500, 1.0, 'NORMAL'),
    ('Tire Replacement', NULL, 1.0, 5000, 1.0, 'NORMAL'),
    ('Pickup & Delivery', NULL, 1.0, 200, 1.0, 'NORMAL'),
    ('Emergency Assistance', NULL, 2.0, 500, 1.0, 'NORMAL'),
    ('Periodic Maintenance', NULL, 4.0, 3000, 1.0, 'NORMAL'),
    ('Interior Detailing', NULL, 3.0, 1500, 1.0, 'NORMAL'),
    ('Insurance Assistance', NULL, 1.0, 0, 1.0, 'NORMAL')
ON CONFLICT (service_type) DO NOTHING;

-- 3. Car Brands & Models
INSERT INTO car_brands (name, logo_url) VALUES
    ('Maruti Suzuki', '/assets/brands/maruti-suzuki.svg'),
    ('Hyundai', '/assets/brands/hyundai.svg'),
    ('Tata', '/assets/brands/tata.svg'),
    ('Mahindra', '/assets/brands/mahindra.svg'),
    ('Honda', '/assets/brands/honda.svg'),
    ('Toyota', '/assets/brands/toyota.svg'),
    ('Kia', '/assets/brands/kia.svg')
ON CONFLICT (name) DO NOTHING;

INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url
FROM car_brands b
JOIN (VALUES
    ('Maruti Suzuki', 'Swift', '/assets/models/swift.svg'),
    ('Maruti Suzuki', 'Baleno', '/assets/models/baleno.svg'),
    ('Maruti Suzuki', 'Brezza', '/assets/models/brezza.svg'),
    ('Hyundai', 'i20', '/assets/models/i20.svg'),
    ('Hyundai', 'Creta', '/assets/models/creta.svg'),
    ('Hyundai', 'Venue', '/assets/models/venue.svg'),
    ('Tata', 'Nexon', '/assets/models/nexon.svg'),
    ('Tata', 'Punch', '/assets/models/punch.svg'),
    ('Tata', 'Tiago', '/assets/models/tiago.svg'),
    ('Mahindra', 'XUV700', '/assets/models/xuv700.svg'),
    ('Mahindra', 'Scorpio-N', '/assets/models/scorpio-n.svg'),
    ('Honda', 'City', '/assets/models/city.svg'),
    ('Toyota', 'Innova Crysta', '/assets/models/innova.svg'),
    ('Kia', 'Seltos', '/assets/models/seltos.svg')
) AS m(brand_name, name, image_url) ON b.name = m.brand_name
ON CONFLICT (brand_id, name) DO NOTHING;

-- 4. Service Categories & Packages
INSERT INTO service_categories (name, icon_url, tag, display_order, active) VALUES
    ('Periodic Services', '/assets/categories/periodic.svg', 'POPULAR', 1, TRUE),
    ('AC Service & Repair', '/assets/categories/ac.svg', 'SUMMER', 2, TRUE),
    ('Batteries', '/assets/categories/battery.svg', NULL, 3, TRUE),
    ('Tyres & Wheel Care', '/assets/categories/tyres.svg', NULL, 4, TRUE),
    ('Denting & Painting', '/assets/categories/painting.svg', NULL, 5, TRUE),
    ('Detailing Services', '/assets/categories/detailing.svg', 'NEW', 6, TRUE),
    ('Car Spa & Cleaning', '/assets/categories/spa.svg', NULL, 7, TRUE),
    ('Clutch & Body Parts', '/assets/categories/clutch.svg', NULL, 8, TRUE)
ON CONFLICT (name) DO NOTHING;

INSERT INTO service_packages (category_id, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended, active)
SELECT c.id, p.name, p.description, p.filter_tag, p.image_url, p.interval_km, p.interval_months, p.duration_hours, p.warranty_text, p.services_count, p.original_price, p.offer_price, p.is_recommended, TRUE
FROM service_categories c
JOIN (VALUES
    ('Periodic Services', 'Basic Service', 'Essential engine oil & filter change with 40-point inspection.', 'Popular', '/assets/packages/basic.svg', 10000, 6, 4.0, '1000 kms / 1 Month Warranty', 9, 3699, 2799, FALSE),
    ('Periodic Services', 'Standard Service', 'Comprehensive periodic service with fluid top-ups & brake cleaning.', 'Recommended', '/assets/packages/standard.svg', 10000, 12, 6.0, '1000 kms / 1 Month Warranty', 15, 5299, 3999, TRUE),
    ('AC Service & Repair', 'Full AC Service', 'AC gas refill, condenser cleaning, and compressor check.', 'Recommended', '/assets/packages/ac-full.svg', 10000, 12, 4.0, '3 Months Warranty', 8, 3499, 2499, TRUE),
    ('Car Spa & Cleaning', 'Deep All-Round Spa', 'Complete interior vacuuming, foam wash, and dashboard polish.', 'Popular', '/assets/packages/spa.svg', NULL, NULL, 3.0, 'Service Guarantee', 6, 1799, 1299, FALSE)
) AS p(cat_name, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended)
ON c.name = p.cat_name
ON CONFLICT (category_id, name) DO NOTHING;

INSERT INTO package_inclusions (package_id, item_name)
SELECT sp.id, inc.item_name
FROM service_packages sp
JOIN (VALUES
    ('Basic Service', 'Engine Oil Replacement (Synthetic Blend)'),
    ('Basic Service', 'Oil Filter Replacement'),
    ('Basic Service', 'Air Filter Cleaning'),
    ('Standard Service', 'Fully Synthetic Engine Oil Replacement'),
    ('Standard Service', 'Oil & Air Filter Replacement'),
    ('Standard Service', 'Front & Rear Brake Pad Cleaning'),
    ('Full AC Service', 'AC Gas Top-up (R134a)'),
    ('Full AC Service', 'Condenser & Cooling Coil Cleaning'),
    ('Deep All-Round Spa', '3M Foam Exterior Wash'),
    ('Deep All-Round Spa', 'Interior Vacuum & Upholstery Sanitization')
) AS inc(pkg_name, item_name) ON sp.name = inc.pkg_name
WHERE NOT EXISTS (
    SELECT 1 FROM package_inclusions pi WHERE pi.package_id = sp.id AND pi.item_name = inc.item_name
);

-- 5. SOS Services
INSERT INTO sos_services (name, icon_url, description, base_price, duration_text, inclusions, available_from, available_to, active) VALUES
    ('Tyre Puncture', 'tyre', 'On-spot spare wheel swap or tubeless puncture repair at your breakdown location.', 499, '20 - 35 mins',
     'COVERED: Inspection of tyre puncture, tubeless plug repair or spare wheel fitment, wheel lug torque check.|EXTRA: New valve stem, alloy repair, or replacement tyre cost if sidewall damaged.', '00:00', '23:59', TRUE),
    ('Fuel Assistance', 'fuel', 'Emergency fuel delivery directly to your stranded car so you can reach the nearest station.', 399, '25 - 45 mins',
     'COVERED: Technician dispatch & safe fuel canister delivery at your location.|EXTRA: Actual fuel pump cost (Petrol/Diesel) billed as per station receipt.', '00:00', '23:59', TRUE),
    ('Battery Jumpstart', 'battery', 'High-output portable jumpstart and charging system voltage health check.', 599, '20 - 30 mins',
     'COVERED: Safe terminal jumpstart, alternator & battery health voltage test, terminal cleaning.|EXTRA: New battery replacement if cells are completely dead.', '00:00', '23:59', TRUE),
    ('Car Fluid Leakage', 'fluid', 'Urgent coolant, brake fluid, or engine oil leak inspection and emergency containment.', 699, '30 - 50 mins',
     'COVERED: Roadside underbody inspection, hose clamp tightening, emergency top-up diagnosis.|EXTRA: Replacement hoses, radiator parts, coolant/oil refills, or towing if unsafe to drive.', '06:00', '23:00', TRUE),
    ('Engine Problem', 'engine', 'OBD scanner roadside engine diagnostics for warning lights, overheating, or rough idle.', 799, '30 - 60 mins',
     'COVERED: OBD-II fault code scan, belt/ignition check, sensor & overheating stabilization.|EXTRA: Spare sensors, belts, ignition coils, or workshop towing if major repair is needed.', '06:00', '23:00', TRUE),
    ('Towing', 'towing', 'Flatbed or wheel-lift emergency vehicle recovery to your nearest Carlofy partner workshop.', 1499, '35 - 60 mins',
     'COVERED: Recovery dispatch & loading assistance up to first 10 km.|EXTRA: Distance beyond 10 km, toll charges, or underground basement recovery equipment.', '00:00', '23:59', TRUE),
    ('Breakdown/Won''t Start', 'breakdown', 'Comprehensive no-crank / no-start roadside electrical, starter, and fuel-pump check.', 699, '30 - 45 mins',
     'COVERED: Battery, starter relay, fuse box, immobilizer & basic fuel-delivery triage.|EXTRA: Starter motor, fuel pump replacement, or towing if workshop lift is needed.', '00:00', '23:59', TRUE),
    ('Lockout', 'lockout', 'Damage-free emergency car door unlocking when keys are locked inside the cabin or trunk.', 799, '25 - 40 mins',
     'COVERED: Non-destructive slim-wedge & air-cushion door entry with ownership verification.|EXTRA: Key transponder reprogramming or broken lock cylinder replacement.', '00:00', '23:59', TRUE)
ON CONFLICT (name) DO NOTHING;

-- 6. Support Settings, Categories, and FAQs
INSERT INTO support_settings (id, phone, email, address, working_hours, callbacks_enabled)
VALUES (1, '+91 90198 54584', 'support@carlofy.com', 'Carlofy Flagship Hub, 100 Feet Road, Indiranagar, Bengaluru 560038', 'Mon - Sun: 08:00 AM - 10:00 PM IST (SOS 24/7)', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO support_categories (name, display_order, active) VALUES
    ('Booking & Slots', 1, TRUE),
    ('Pickup & Delivery', 2, TRUE),
    ('Payments', 3, TRUE),
    ('Vehicles', 4, TRUE),
    ('Estimates & Extra Work', 5, TRUE),
    ('Account & Profile', 6, TRUE),
    ('SOS & Roadside', 7, TRUE),
    ('Other', 8, TRUE)
ON CONFLICT (name) DO NOTHING;

INSERT INTO faqs (category_id, question, answer, display_order, active, helpful_yes, helpful_no)
SELECT c.id, q.question, q.answer, q.display_order, TRUE, 0, 0
FROM support_categories c
JOIN (VALUES
    ('Booking & Slots', 'How do I book a car service?', 'Open "Request for Service" in the left sidebar, choose your vehicle, select one or more service packages, pick your preferred date and available time slot, choose Self Drop-off or Pickup & Delivery, and confirm your booking.', 1),
    ('Booking & Slots', 'How do I reschedule or rebook a service?', 'Go to "Service Status", open your booking, and click "Reschedule" (available up to 2 hours before the slot start time, max 2 reschedules per booking). For completed or cancelled bookings, click "Rebook" to pre-fill a new booking with the same vehicle and services.', 2),
    ('Pickup & Delivery', 'What is the Pickup & Delivery OTP used for?', 'The 6-digit OTP protects vehicle handover. Share the Pickup OTP with the assigned driver/mechanic when they collect your car, and share the Delivery OTP only after inspecting your car upon return.', 1),
    ('Pickup & Delivery', 'How do I manage my pickup & delivery addresses?', 'Open "Profile" in the sidebar and scroll to Saved Addresses. You can add home/office addresses with GPS pins, set a default address, or edit/delete existing ones.', 2),
    ('Payments', 'How do payments and UPI work on Carlofy?', 'Once your service is ready or completed, an invoice is generated under "Service Status" -> "Pay Bill". You can pay via UPI (GPay, PhonePe, Paytm, or QR/UPI ID), enter your 12-digit UTR, and our team confirms receipt.', 1),
    ('Payments', 'Where can I download my service invoice or receipt?', 'Open "Service Status", select the completed booking, and view the itemized Bill & Payment Card showing base package cost, approved extra work, and payment confirmation status.', 2),
    ('Vehicles', 'How do I add or update my vehicles?', 'Go to "My Vehicles" in the sidebar and click "Add Vehicle". Select your brand, model, fuel type, transmission, registration number, and current mileage. You can edit mileage or remove vehicles anytime.', 1),
    ('Vehicles', 'Can I track service history and insurance expiry for each car?', 'Yes! Each vehicle card in "My Vehicles" tracks its Digital Garage twin, service history, and upcoming maintenance or document reminders.', 2),
    ('Estimates & Extra Work', 'What happens if the mechanic finds extra work is needed?', 'If additional repairs or parts are required beyond the booked package, the mechanic sends an itemized estimate with photos/notes. Work only proceeds after you click Approve in "Service Status".', 1),
    ('Account & Profile', 'How do I update my phone number or password?', 'Visit "Profile" to update your name and phone number, or go to "Settings" -> "Security" to change your password.', 1),
    ('SOS & Roadside', 'When should I use SOS vs raising a support ticket?', 'Use "SOS Emergency" in the sidebar for immediate roadside breakdowns (tyre puncture, dead battery, fuel delivery, towing, lockout). Use Help & Support tickets for billing or booking questions. In a life-threatening emergency, call 112.', 1),
    ('Other', 'How fast does the Carlofy support team respond?', 'Normal tickets are typically answered within 4 business hours, and Urgent tickets within 1 hour during working hours.', 1)
) AS q(cat, question, answer, display_order) ON c.name = q.cat
WHERE NOT EXISTS (
    SELECT 1 FROM faqs f WHERE f.category_id = c.id AND f.question = q.question
);

-- 7. Payment Settings
INSERT INTO payment_settings (id, garage_upi_id, garage_name)
VALUES (1, 'carlofy@okicici', 'Carlofy Garage')
ON CONFLICT (id) DO NOTHING;

-- 8. First Admin User (password updated at runtime by AdminSeeder if configured)
INSERT INTO users (email, password, name, phone, role, approval_status, status, availability, is_available, must_change_password)
SELECT 'ritish1808@gmail.com', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Carlofy Admin', '+919019854584', 'ADMIN', 'APPROVED', 'ACTIVE', TRUE, TRUE, FALSE
WHERE NOT EXISTS (SELECT 1 FROM users WHERE LOWER(email) = 'ritish1808@gmail.com');
