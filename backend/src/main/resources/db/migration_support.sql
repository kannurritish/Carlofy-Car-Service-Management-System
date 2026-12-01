-- Carlofy Help & Support Module SQL Migration & Seed Script
-- Run against MySQL database: carlofy_db

-- 1. Support Categories
CREATE TABLE IF NOT EXISTS support_categories (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE,
    display_order INT NOT NULL DEFAULT 0,
    active TINYINT(1) NOT NULL DEFAULT 1
);

-- 2. FAQs
CREATE TABLE IF NOT EXISTS faqs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    category_id BIGINT NOT NULL,
    question VARCHAR(500) NOT NULL,
    answer TEXT NOT NULL,
    display_order INT NOT NULL DEFAULT 0,
    active TINYINT(1) NOT NULL DEFAULT 1,
    helpful_yes INT NOT NULL DEFAULT 0,
    helpful_no INT NOT NULL DEFAULT 0,
    CONSTRAINT fk_faq_category FOREIGN KEY (category_id) REFERENCES support_categories(id) ON DELETE CASCADE
);

CREATE INDEX idx_faqs_category_order ON faqs (category_id, display_order);

-- 3. Support Tickets
CREATE TABLE IF NOT EXISTS support_tickets (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    ticket_no VARCHAR(32) NOT NULL UNIQUE,
    customer_id BIGINT NOT NULL,
    category_id BIGINT NOT NULL,
    service_request_id BIGINT NULL,
    subject VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    contact_phone VARCHAR(30) NULL,
    priority ENUM('NORMAL', 'URGENT') NOT NULL DEFAULT 'NORMAL',
    status ENUM('OPEN', 'IN_PROGRESS', 'WAITING_FOR_CUSTOMER', 'RESOLVED', 'CLOSED') NOT NULL DEFAULT 'OPEN',
    assigned_admin_id BIGINT NULL,
    rating INT NULL,
    rating_comment VARCHAR(500) NULL,
    unread_for_customer TINYINT(1) NOT NULL DEFAULT 0,
    unread_for_admin TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME NULL,
    CONSTRAINT fk_ticket_customer FOREIGN KEY (customer_id) REFERENCES users(id),
    CONSTRAINT fk_ticket_category FOREIGN KEY (category_id) REFERENCES support_categories(id),
    CONSTRAINT fk_ticket_sr FOREIGN KEY (service_request_id) REFERENCES service_requests(id),
    CONSTRAINT fk_ticket_admin FOREIGN KEY (assigned_admin_id) REFERENCES users(id)
);

CREATE INDEX idx_tickets_customer_updated ON support_tickets (customer_id, updated_at);
CREATE INDEX idx_tickets_status_priority ON support_tickets (status, priority, updated_at);

-- 4. Ticket Messages
CREATE TABLE IF NOT EXISTS ticket_messages (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    ticket_id BIGINT NOT NULL,
    sender_id BIGINT NOT NULL,
    sender_role VARCHAR(32) NOT NULL,
    message TEXT NOT NULL,
    is_internal TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tmsg_ticket FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE,
    CONSTRAINT fk_tmsg_sender FOREIGN KEY (sender_id) REFERENCES users(id)
);

CREATE INDEX idx_tmsg_ticket_created ON ticket_messages (ticket_id, created_at);

-- 5. Ticket Attachments
CREATE TABLE IF NOT EXISTS ticket_attachments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    ticket_id BIGINT NOT NULL,
    message_id BIGINT NULL,
    file_url VARCHAR(500) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    content_type VARCHAR(120) NULL,
    file_size BIGINT NULL,
    uploaded_by BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tatt_ticket FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE,
    CONSTRAINT fk_tatt_message FOREIGN KEY (message_id) REFERENCES ticket_messages(id) ON DELETE CASCADE,
    CONSTRAINT fk_tatt_user FOREIGN KEY (uploaded_by) REFERENCES users(id)
);

-- 6. Callback Requests
CREATE TABLE IF NOT EXISTS callback_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    customer_id BIGINT NOT NULL,
    phone VARCHAR(30) NOT NULL,
    preferred_time VARCHAR(120) NOT NULL,
    notes VARCHAR(500) NULL,
    status ENUM('PENDING', 'DONE') NOT NULL DEFAULT 'PENDING',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME NULL,
    CONSTRAINT fk_cb_customer FOREIGN KEY (customer_id) REFERENCES users(id)
);

-- 7. Support Settings (singleton row id = 1)
CREATE TABLE IF NOT EXISTS support_settings (
    id BIGINT PRIMARY KEY,
    phone VARCHAR(40) NOT NULL,
    email VARCHAR(160) NOT NULL,
    address VARCHAR(500) NOT NULL,
    working_hours VARCHAR(200) NOT NULL,
    callbacks_enabled TINYINT(1) NOT NULL DEFAULT 1
);

-- Seed Default Support Settings
INSERT INTO support_settings (id, phone, email, address, working_hours, callbacks_enabled)
VALUES (
    1,
    '+91 90198 54584',
    'support@carlofy.com',
    'Carlofy Flagship Hub, 100 Feet Road, Indiranagar, Bengaluru 560038',
    'Mon - Sun: 08:00 AM - 10:00 PM IST (SOS 24/7)',
    1
)
ON DUPLICATE KEY UPDATE
    phone = VALUES(phone);

-- Seed Support Categories
INSERT INTO support_categories (name, display_order, active)
VALUES
    ('Booking & Slots', 1, 1),
    ('Pickup & Delivery', 2, 1),
    ('Payments', 3, 1),
    ('Vehicles', 4, 1),
    ('Estimates & Extra Work', 5, 1),
    ('Account & Profile', 6, 1),
    ('SOS & Roadside', 7, 1),
    ('Other', 8, 1)
ON DUPLICATE KEY UPDATE
    display_order = VALUES(display_order);

-- Seed FAQs per Category (idempotent check via NOT EXISTS)
INSERT INTO faqs (category_id, question, answer, display_order, active, helpful_yes, helpful_no)
SELECT c.id, q.question, q.answer, q.display_order, 1, 0, 0
FROM support_categories c
JOIN (
    SELECT 'Booking & Slots' AS cat, 'How do I book a car service?' AS question,
           'Open "Request for Service" in the left sidebar, choose your vehicle, select one or more service packages, pick your preferred date and available time slot, choose Self Drop-off or Pickup & Delivery, and confirm your booking.' AS answer, 1 AS display_order
    UNION ALL SELECT 'Booking & Slots', 'How do I reschedule or rebook a service?',
           'Go to "Service Status", open your booking, and click "Reschedule" (available up to 2 hours before the slot start time, max 2 reschedules per booking). For completed or cancelled bookings, click "Rebook" to pre-fill a new booking with the same vehicle and services.' , 2
    UNION ALL SELECT 'Pickup & Delivery', 'What is the Pickup & Delivery OTP used for?',
           'The 6-digit OTP protects vehicle handover. Share the Pickup OTP with the assigned driver/mechanic when they collect your car, and share the Delivery OTP only after inspecting your car upon return.', 1
    UNION ALL SELECT 'Pickup & Delivery', 'How do I manage my pickup & delivery addresses?',
           'Open "Profile" in the sidebar and scroll to Saved Addresses. You can add home/office addresses with GPS pins, set a default address, or edit/delete existing ones.', 2
    UNION ALL SELECT 'Payments', 'How do payments and UPI work on Carlofy?',
           'Once your service is ready or completed, an invoice is generated under "Service Status" -> "Pay Bill". You can pay via UPI (GPay, PhonePe, Paytm, or QR/UPI ID), enter your UTR/reference if paying manually, and our team confirms the receipt.', 1
    UNION ALL SELECT 'Payments', 'Where can I download my service invoice or receipt?',
           'Open "Service Status", select the completed booking, and view the itemized Bill & Payment Card showing base package cost, approved extra work, and payment confirmation status.', 2
    UNION ALL SELECT 'Vehicles', 'How do I add or update my vehicles?',
           'Go to "My Vehicles" in the sidebar and click "Add Vehicle". Select your brand, model, fuel type, transmission, registration number, and current mileage. You can edit mileage or remove vehicles anytime.', 1
    UNION ALL SELECT 'Vehicles', 'Can I track service history and insurance expiry for each car?',
           'Yes! Each vehicle card in "My Vehicles" tracks its Digital Garage twin, service history, and upcoming maintenance or document reminders.', 2
    UNION ALL SELECT 'Estimates & Extra Work', 'What happens if the mechanic finds extra work is needed?',
           'If additional repairs or parts are required beyond the booked package, the mechanic sends an itemized estimate with photos/notes. Work only proceeds after you click Approve in "Service Status". If you decline, only the original scope is performed.', 1
    UNION ALL SELECT 'Account & Profile', 'How do I update my phone number or password?',
           'Visit "Profile" to update your name and phone number, or go to "Settings" -> "Security" to change your password.', 1
    UNION ALL SELECT 'SOS & Roadside', 'When should I use SOS vs raising a support ticket?',
           'Use "SOS Emergency" in the sidebar for immediate roadside breakdowns (tyre puncture, dead battery, fuel delivery, towing, lockout). Use Help & Support tickets for billing, booking, or post-service questions. In a life-threatening emergency, always call 112.', 1
    UNION ALL SELECT 'Other', 'How fast does the Carlofy support team respond?',
           'Normal tickets are typically answered within 4 business hours, and Urgent tickets within 1 hour during working hours (08:00 AM - 10:00 PM IST).', 1
) q ON c.name = q.cat
WHERE NOT EXISTS (
    SELECT 1 FROM faqs f WHERE f.category_id = c.id AND f.question = q.question
);
