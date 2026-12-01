-- Carlofy Service Categories, Packages, Inclusions & Per-Vehicle Pricing Seed (MySQL 8.0+)
USE carlofy_db;

INSERT INTO service_categories (name, icon_url, tag, display_order, active) VALUES
('Car Services', '/assets/categories/car-services.svg', 'Heavy Discount', 1, 1),
('Denting & Painting', '/assets/categories/denting-painting.svg', '1 Year Warranty', 2, 1),
('AC Service & Repair', '/assets/categories/ac-service.svg', 'Summer Special', 3, 1),
('Car Spa & Cleaning', '/assets/categories/car-spa.svg', 'At Your Home', 4, 1),
('Detailing Services', '/assets/categories/detailing.svg', 'Ceramic Shine', 5, 1),
('Batteries', '/assets/categories/batteries.svg', 'Free Installation', 6, 1),
('Tyres & Wheel Care', '/assets/categories/tyres-wheel.svg', 'Laser Aligned', 7, 1),
('Car Inspections', '/assets/categories/inspections.svg', '100-Point Check', 8, 1),
('Clutch & Body Parts', '/assets/categories/clutch-parts.svg', 'OEM Parts', 9, 1),
('Windshield & Lights', '/assets/categories/windshield-lights.svg', 'Crystal Clear', 10, 1),
('Suspension & Fitments', '/assets/categories/suspension.svg', 'Ride Comfort', 11, 1),
('Insurance Claims', '/assets/categories/insurance-claims.svg', 'Cashless Support', 12, 1)
ON DUPLICATE KEY UPDATE icon_url = VALUES(icon_url), tag = VALUES(tag), display_order = VALUES(display_order);

-- Packages for Car Services
INSERT INTO service_packages (category_id, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended, active)
SELECT id, 'Basic Service', 'Essential periodic maintenance for smooth daily driving.', 'Scheduled Packages', '/assets/packages/periodic.svg', 5000, 6, 4.0, '1 Month / 1,000 km Warranty', 9, 3499, 2599, 0, 1 FROM service_categories WHERE name = 'Car Services'
UNION ALL
SELECT id, 'Standard Service', 'Complete multi-point tune-up with synthetic oil & filter refresh.', 'Scheduled Packages', '/assets/packages/periodic.svg', 10000, 6, 6.0, '3 Months / 3,000 km Warranty', 15, 4999, 3699, 1, 1 FROM service_categories WHERE name = 'Car Services'
UNION ALL
SELECT id, 'Comprehensive Service', 'Full bumper-to-bumper overhaul with fluids, brakes & scanning.', 'Scheduled Packages', '/assets/packages/periodic.svg', 20000, 12, 8.0, '6 Months / 5,000 km Warranty', 25, 7999, 5799, 0, 1 FROM service_categories WHERE name = 'Car Services'
UNION ALL
SELECT id, 'Brake Pad & Rotor Check', 'Inspection, brake caliper cleaning and pad servicing.', 'Brake Maintenance', '/assets/packages/periodic.svg', 10000, 6, 2.0, '1 Month Warranty', 4, 999, 499, 0, 1 FROM service_categories WHERE name = 'Car Services'
UNION ALL
SELECT id, 'Quick Fluid Top-Up', 'Coolant, brake oil & windshield washer top-up under 499.', 'Under 499', '/assets/packages/periodic.svg', 3000, 3, 1.0, '15 Days Warranty', 5, 699, 449, 0, 1 FROM service_categories WHERE name = 'Car Services'
ON DUPLICATE KEY UPDATE offer_price = VALUES(offer_price);

-- Denting & Painting
INSERT INTO service_packages (category_id, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended, active)
SELECT id, 'Minor Dent Repair', 'Precision dent pulling and spot putty finish.', 'Spot Repair', '/assets/packages/paint.svg', NULL, NULL, 4.0, '1 Year Paint Warranty', 4, 2499, 1799, 0, 1 FROM service_categories WHERE name = 'Denting & Painting'
UNION ALL
SELECT id, 'Full Panel Painting', '2K OEM-grade multi-coat booth painting for one panel.', 'Panel Paint', '/assets/packages/paint.svg', NULL, NULL, 8.0, '2 Years Color Match Warranty', 6, 3999, 2899, 1, 1 FROM service_categories WHERE name = 'Denting & Painting'
UNION ALL
SELECT id, 'Full Body Repaint', 'Complete exterior strip, primer, paint & clear-coat restoration.', 'Full Body', '/assets/packages/paint.svg', NULL, NULL, 48.0, '2 Years Warranty', 12, 34999, 26999, 0, 1 FROM service_categories WHERE name = 'Denting & Painting'
ON DUPLICATE KEY UPDATE offer_price = VALUES(offer_price);

-- AC Service & Repair
INSERT INTO service_packages (category_id, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended, active)
SELECT id, 'AC Check-up', 'Vent temperature, compressor pressure & leak check.', 'Diagnostics', '/assets/packages/ac.svg', 10000, 6, 1.5, '1 Month Warranty', 5, 799, 449, 0, 1 FROM service_categories WHERE name = 'AC Service & Repair'
UNION ALL
SELECT id, 'AC Gas Top-up', 'R134a refrigerant recharge with compressor oil.', 'Cooling Boost', '/assets/packages/ac.svg', 15000, 12, 2.0, '3 Months Warranty', 6, 2199, 1499, 0, 1 FROM service_categories WHERE name = 'AC Service & Repair'
UNION ALL
SELECT id, 'Full AC Service', 'Cooling coil cleaning, condenser flush & full gas refill.', 'Complete Care', '/assets/packages/ac.svg', 20000, 12, 4.5, '6 Months Warranty', 10, 3499, 2499, 1, 1 FROM service_categories WHERE name = 'AC Service & Repair'
ON DUPLICATE KEY UPDATE offer_price = VALUES(offer_price);

-- Car Spa & Cleaning
INSERT INTO service_packages (category_id, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended, active)
SELECT id, 'Exterior Foam Wash', 'Snow foam wash, underbody rinse & tyre dressing.', 'Under 499', '/assets/packages/spa.svg', NULL, NULL, 1.0, 'Spotless Guarantee', 4, 699, 449, 0, 1 FROM service_categories WHERE name = 'Car Spa & Cleaning'
UNION ALL
SELECT id, 'Interior Deep Cleaning', 'Upholstery vacuum, steam sanitize & dashboard polish.', 'Interior', '/assets/packages/spa.svg', NULL, NULL, 2.5, 'Hygiene Certified', 7, 1499, 999, 0, 1 FROM service_categories WHERE name = 'Car Spa & Cleaning'
UNION ALL
SELECT id, 'Full Car Spa', 'Complete interior + exterior foam wash, wax & sanitization.', 'Full Spa', '/assets/packages/spa.svg', NULL, NULL, 3.5, '7 Days Shine Guarantee', 11, 2199, 1499, 1, 1 FROM service_categories WHERE name = 'Car Spa & Cleaning'
ON DUPLICATE KEY UPDATE offer_price = VALUES(offer_price);

-- Detailing Services
INSERT INTO service_packages (category_id, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended, active)
SELECT id, 'Rubbing & Wax Polishing', 'Swirl mark removal and machine carnauba wax gloss.', 'Polish', '/assets/packages/detail.svg', NULL, 6, 4.0, '3 Months Gloss', 6, 2999, 2199, 0, 1 FROM service_categories WHERE name = 'Detailing Services'
UNION ALL
SELECT id, '9H Ceramic Coating', 'Hydrophobic ceramic shield against UV, acid rain & scratches.', 'Ceramic', '/assets/packages/detail.svg', NULL, 24, 16.0, '2 Years Ceramic Warranty', 10, 18999, 13999, 1, 1 FROM service_categories WHERE name = 'Detailing Services'
UNION ALL
SELECT id, 'Anti-Rust Underbody Coat', 'Rubberized chassis protection for monsoon durability.', 'Protection', '/assets/packages/detail.svg', NULL, 12, 3.0, '2 Years Rust Warranty', 4, 3499, 2499, 0, 1 FROM service_categories WHERE name = 'Detailing Services'
ON DUPLICATE KEY UPDATE offer_price = VALUES(offer_price);

-- Batteries
INSERT INTO service_packages (category_id, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended, active)
SELECT id, 'Battery Health & Alternator Check', 'Load testing, terminal cleaning & charging output check.', 'Under 499', '/assets/packages/battery.svg', 10000, 6, 1.0, '1 Month Check Warranty', 4, 499, 299, 0, 1 FROM service_categories WHERE name = 'Batteries'
UNION ALL
SELECT id, 'Amaron / Exide Replacement', 'Brand new OEM-spec battery with free old-battery swap.', 'Replacement', '/assets/packages/battery.svg', NULL, 36, 1.5, '36 Months Manufacturer Warranty', 5, 5999, 4799, 1, 1 FROM service_categories WHERE name = 'Batteries'
ON DUPLICATE KEY UPDATE offer_price = VALUES(offer_price);

-- Tyres & Wheel Care
INSERT INTO service_packages (category_id, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended, active)
SELECT id, 'Wheel Alignment', '3D laser camber, caster and toe alignment.', 'Alignment', '/assets/packages/tyre.svg', 5000, 6, 1.0, '1 Month Alignment Warranty', 4, 899, 599, 0, 1 FROM service_categories WHERE name = 'Tyres & Wheel Care'
UNION ALL
SELECT id, 'Wheel Balancing & Rotation', 'Digital weight balancing and 4-wheel cross rotation.', 'Balancing', '/assets/packages/tyre.svg', 10000, 6, 1.5, '1 Month Warranty', 5, 1199, 799, 0, 1 FROM service_categories WHERE name = 'Tyres & Wheel Care'
UNION ALL
SELECT id, 'Complete Wheel Care Combo', 'Alignment + Balancing + Tyre Rotation + Nitrogen fill.', 'Combo', '/assets/packages/tyre.svg', 10000, 6, 2.0, '2 Months Warranty', 8, 1999, 1299, 1, 1 FROM service_categories WHERE name = 'Tyres & Wheel Care'
ON DUPLICATE KEY UPDATE offer_price = VALUES(offer_price);

-- Car Inspections
INSERT INTO service_packages (category_id, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended, active)
SELECT id, 'Basic Inspection', 'Essential fluids, brakes, tyres and battery health report.', 'Quick Check', '/assets/packages/inspect.svg', NULL, NULL, 1.0, 'Digital Report Included', 25, 699, 449, 0, 1 FROM service_categories WHERE name = 'Car Inspections'
UNION ALL
SELECT id, 'Pre-Purchase Used Car Inspection', 'Comprehensive evaluation before buying a pre-owned vehicle.', 'Pre-Purchase', '/assets/packages/inspect.svg', NULL, NULL, 2.5, 'Full Valuation Report', 65, 1999, 1399, 1, 1 FROM service_categories WHERE name = 'Car Inspections'
UNION ALL
SELECT id, '100-Point Master Inspection', 'OBD-II scan, road test, compression & chassis audit.', '100-Point', '/assets/packages/inspect.svg', NULL, NULL, 3.0, 'Certified Diagnostic Sheet', 100, 2499, 1799, 0, 1 FROM service_categories WHERE name = 'Car Inspections'
ON DUPLICATE KEY UPDATE offer_price = VALUES(offer_price);

-- Clutch & Body Parts
INSERT INTO service_packages (category_id, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended, active)
SELECT id, 'Clutch Overhaul & Plate Replacement', 'Clutch plate, pressure plate & release bearing replacement.', 'Clutch', '/assets/packages/parts.svg', 60000, 48, 6.0, '6 Months / 10,000 km Warranty', 6, 8999, 6999, 1, 1 FROM service_categories WHERE name = 'Clutch & Body Parts'
UNION ALL
SELECT id, 'Door Handle & Mirror Fitment', 'OEM mirror assembly, latch or handle replacement.', 'Body Parts', '/assets/packages/parts.svg', NULL, NULL, 2.0, '6 Months Part Warranty', 4, 2499, 1799, 0, 1 FROM service_categories WHERE name = 'Clutch & Body Parts'
ON DUPLICATE KEY UPDATE offer_price = VALUES(offer_price);

-- Windshield & Lights
INSERT INTO service_packages (category_id, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended, active)
SELECT id, 'Headlight Restoration & Alignment', 'UV oxidation polish and beam focus calibration.', 'Lights', '/assets/packages/glass.svg', NULL, NULL, 1.5, '6 Months Clarity Warranty', 4, 1299, 899, 1, 1 FROM service_categories WHERE name = 'Windshield & Lights'
UNION ALL
SELECT id, 'Front Windshield Replacement', 'AIS laminated glass replacement with waterproof sealant.', 'Windshield', '/assets/packages/glass.svg', NULL, NULL, 4.0, '1 Year Leakproof Warranty', 5, 7999, 6499, 0, 1 FROM service_categories WHERE name = 'Windshield & Lights'
ON DUPLICATE KEY UPDATE offer_price = VALUES(offer_price);

-- Suspension & Fitments
INSERT INTO service_packages (category_id, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended, active)
SELECT id, 'Front Shock Absorber Pair Service', 'Strut replacement, mount inspection & test drive.', 'Shocks', '/assets/packages/suspension.svg', 50000, 36, 4.0, '6 Months Warranty', 5, 6499, 4999, 1, 1 FROM service_categories WHERE name = 'Suspension & Fitments'
UNION ALL
SELECT id, 'Lower Arm & Link Rod Replacement', 'Eliminate suspension clunking and steering play.', 'Linkages', '/assets/packages/suspension.svg', 40000, 24, 3.0, '6 Months Warranty', 4, 3999, 2999, 0, 1 FROM service_categories WHERE name = 'Suspension & Fitments'
ON DUPLICATE KEY UPDATE offer_price = VALUES(offer_price);

-- Insurance Claims
INSERT INTO service_packages (category_id, name, description, filter_tag, image_url, interval_km, interval_months, duration_hours, warranty_text, services_count, original_price, offer_price, is_recommended, active)
SELECT id, 'Accidental Estimate & Surveyor Coordination', 'Official repair estimate & insurer surveyor assistance.', 'Survey Support', '/assets/packages/insurance.svg', NULL, NULL, 2.0, '100% Claim Documentation', 5, 999, 499, 1, 1 FROM service_categories WHERE name = 'Insurance Claims'
UNION ALL
SELECT id, 'Zero-Dep Claim Body Repair', 'End-to-end cashless accidental denting, painting & parts.', 'Cashless', '/assets/packages/insurance.svg', NULL, NULL, 24.0, '1 Year Workmanship Warranty', 8, 4999, 3499, 0, 1 FROM service_categories WHERE name = 'Insurance Claims'
ON DUPLICATE KEY UPDATE offer_price = VALUES(offer_price);
