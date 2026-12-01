-- Carlofy Car Brands & Models Seed Script (MySQL 8.0+)
USE carlofy_db;

INSERT INTO car_brands (name, logo_url) VALUES
('Maruti Suzuki', '/assets/brands/maruti-suzuki.svg'),
('Hyundai', '/assets/brands/hyundai.svg'),
('Tata', '/assets/brands/tata.svg'),
('Toyota', '/assets/brands/toyota.svg'),
('Honda', '/assets/brands/honda.svg'),
('Ford', '/assets/brands/ford.svg'),
('Mahindra', '/assets/brands/mahindra.svg'),
('Audi', '/assets/brands/audi.svg'),
('BMW', '/assets/brands/bmw.svg'),
('Mercedes-Benz', '/assets/brands/mercedes-benz.svg'),
('Volkswagen', '/assets/brands/volkswagen.svg'),
('Skoda', '/assets/brands/skoda.svg'),
('Nissan', '/assets/brands/nissan.svg'),
('Renault', '/assets/brands/renault.svg'),
('Kia', '/assets/brands/kia.svg'),
('MG', '/assets/brands/mg.svg'),
('Jeep', '/assets/brands/jeep.svg'),
('Citroen', '/assets/brands/citroen.svg'),
('Fiat', '/assets/brands/fiat.svg'),
('Chevrolet', '/assets/brands/chevrolet.svg'),
('Jaguar', '/assets/brands/jaguar.svg'),
('Volvo', '/assets/brands/volvo.svg'),
('Isuzu', '/assets/brands/isuzu.svg'),
('Datsun', '/assets/brands/datsun.svg')
ON DUPLICATE KEY UPDATE logo_url = VALUES(logo_url);

-- Maruti Suzuki models
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'Swift' AS name, '/assets/models/hatchback.svg' AS image_url UNION ALL
  SELECT 'WagonR', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Swift Dzire', '/assets/models/sedan.svg' UNION ALL
  SELECT 'Baleno', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Alto', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Ritz', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Celerio', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Ciaz', '/assets/models/sedan.svg' UNION ALL
  SELECT 'Alto K10', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Ertiga', '/assets/models/mpv.svg' UNION ALL
  SELECT 'Alto 800', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Vitara Brezza', '/assets/models/suv.svg' UNION ALL
  SELECT 'Estilo', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'SX4', '/assets/models/sedan.svg' UNION ALL
  SELECT '800', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Zen', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'A-Star', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Ignis', '/assets/models/hatchback.svg'
) m ON b.name = 'Maruti Suzuki'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Hyundai
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'i20' AS name, '/assets/models/hatchback.svg' AS image_url UNION ALL
  SELECT 'Creta', '/assets/models/suv.svg' UNION ALL
  SELECT 'Venue', '/assets/models/suv.svg' UNION ALL
  SELECT 'Grand i10 Nios', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Verna', '/assets/models/sedan.svg' UNION ALL
  SELECT 'Aura', '/assets/models/sedan.svg'
) m ON b.name = 'Hyundai'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Tata
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'Nexon' AS name, '/assets/models/suv.svg' AS image_url UNION ALL
  SELECT 'Punch', '/assets/models/suv.svg' UNION ALL
  SELECT 'Altroz', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Tiago', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Harrier', '/assets/models/suv.svg' UNION ALL
  SELECT 'Safari', '/assets/models/suv.svg'
) m ON b.name = 'Tata'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Toyota
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'Innova Crysta' AS name, '/assets/models/mpv.svg' AS image_url UNION ALL
  SELECT 'Fortuner', '/assets/models/suv.svg' UNION ALL
  SELECT 'Glanza', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Urban Cruiser Hyryder', '/assets/models/suv.svg' UNION ALL
  SELECT 'Camry', '/assets/models/sedan.svg'
) m ON b.name = 'Toyota'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Honda
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'City' AS name, '/assets/models/sedan.svg' AS image_url UNION ALL
  SELECT 'Amaze', '/assets/models/sedan.svg' UNION ALL
  SELECT 'Elevate', '/assets/models/suv.svg' UNION ALL
  SELECT 'Jazz', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Civic', '/assets/models/sedan.svg'
) m ON b.name = 'Honda'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Ford
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'EcoSport' AS name, '/assets/models/suv.svg' AS image_url UNION ALL
  SELECT 'Endeavour', '/assets/models/suv.svg' UNION ALL
  SELECT 'Figo', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Aspire', '/assets/models/sedan.svg' UNION ALL
  SELECT 'Fiesta', '/assets/models/sedan.svg'
) m ON b.name = 'Ford'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Mahindra
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'Scorpio-N' AS name, '/assets/models/suv.svg' AS image_url UNION ALL
  SELECT 'XUV700', '/assets/models/suv.svg' UNION ALL
  SELECT 'Thar', '/assets/models/suv.svg' UNION ALL
  SELECT 'Bolero', '/assets/models/suv.svg' UNION ALL
  SELECT 'XUV300', '/assets/models/suv.svg'
) m ON b.name = 'Mahindra'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Audi
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'A4' AS name, '/assets/models/luxury.svg' AS image_url UNION ALL
  SELECT 'A6', '/assets/models/luxury.svg' UNION ALL
  SELECT 'Q3', '/assets/models/suv.svg' UNION ALL
  SELECT 'Q5', '/assets/models/suv.svg' UNION ALL
  SELECT 'Q7', '/assets/models/suv.svg'
) m ON b.name = 'Audi'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- BMW
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT '3 Series' AS name, '/assets/models/luxury.svg' AS image_url UNION ALL
  SELECT '5 Series', '/assets/models/luxury.svg' UNION ALL
  SELECT 'X1', '/assets/models/suv.svg' UNION ALL
  SELECT 'X3', '/assets/models/suv.svg' UNION ALL
  SELECT 'X5', '/assets/models/suv.svg'
) m ON b.name = 'BMW'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Mercedes-Benz
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'C-Class' AS name, '/assets/models/luxury.svg' AS image_url UNION ALL
  SELECT 'E-Class', '/assets/models/luxury.svg' UNION ALL
  SELECT 'GLA', '/assets/models/suv.svg' UNION ALL
  SELECT 'GLC', '/assets/models/suv.svg' UNION ALL
  SELECT 'GLE', '/assets/models/suv.svg'
) m ON b.name = 'Mercedes-Benz'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Volkswagen
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'Polo' AS name, '/assets/models/hatchback.svg' AS image_url UNION ALL
  SELECT 'Virtus', '/assets/models/sedan.svg' UNION ALL
  SELECT 'Taigun', '/assets/models/suv.svg' UNION ALL
  SELECT 'Vento', '/assets/models/sedan.svg' UNION ALL
  SELECT 'Tiguan', '/assets/models/suv.svg'
) m ON b.name = 'Volkswagen'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Skoda
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'Slavia' AS name, '/assets/models/sedan.svg' AS image_url UNION ALL
  SELECT 'Kushaq', '/assets/models/suv.svg' UNION ALL
  SELECT 'Octavia', '/assets/models/luxury.svg' UNION ALL
  SELECT 'Superb', '/assets/models/luxury.svg' UNION ALL
  SELECT 'Rapid', '/assets/models/sedan.svg'
) m ON b.name = 'Skoda'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Nissan
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'Magnite' AS name, '/assets/models/suv.svg' AS image_url UNION ALL
  SELECT 'Kicks', '/assets/models/suv.svg' UNION ALL
  SELECT 'Micra', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Sunny', '/assets/models/sedan.svg'
) m ON b.name = 'Nissan'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Renault
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'Kwid' AS name, '/assets/models/hatchback.svg' AS image_url UNION ALL
  SELECT 'Triber', '/assets/models/mpv.svg' UNION ALL
  SELECT 'Kiger', '/assets/models/suv.svg' UNION ALL
  SELECT 'Duster', '/assets/models/suv.svg'
) m ON b.name = 'Renault'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Kia
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'Seltos' AS name, '/assets/models/suv.svg' AS image_url UNION ALL
  SELECT 'Sonet', '/assets/models/suv.svg' UNION ALL
  SELECT 'Carens', '/assets/models/mpv.svg' UNION ALL
  SELECT 'EV6', '/assets/models/ev.svg'
) m ON b.name = 'Kia'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- MG
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'Hector' AS name, '/assets/models/suv.svg' AS image_url UNION ALL
  SELECT 'Astor', '/assets/models/suv.svg' UNION ALL
  SELECT 'ZS EV', '/assets/models/ev.svg' UNION ALL
  SELECT 'Gloster', '/assets/models/suv.svg' UNION ALL
  SELECT 'Comet EV', '/assets/models/ev.svg'
) m ON b.name = 'MG'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Jeep
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'Compass' AS name, '/assets/models/suv.svg' AS image_url UNION ALL
  SELECT 'Meridian', '/assets/models/suv.svg' UNION ALL
  SELECT 'Wrangler', '/assets/models/suv.svg'
) m ON b.name = 'Jeep'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Citroen
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'C3' AS name, '/assets/models/hatchback.svg' AS image_url UNION ALL
  SELECT 'eC3', '/assets/models/ev.svg' UNION ALL
  SELECT 'C3 Aircross', '/assets/models/suv.svg' UNION ALL
  SELECT 'C5 Aircross', '/assets/models/suv.svg'
) m ON b.name = 'Citroen'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Fiat
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'Punto' AS name, '/assets/models/hatchback.svg' AS image_url UNION ALL
  SELECT 'Linea', '/assets/models/sedan.svg' UNION ALL
  SELECT 'Avventura', '/assets/models/hatchback.svg'
) m ON b.name = 'Fiat'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Chevrolet
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'Beat' AS name, '/assets/models/hatchback.svg' AS image_url UNION ALL
  SELECT 'Cruze', '/assets/models/sedan.svg' UNION ALL
  SELECT 'Spark', '/assets/models/hatchback.svg' UNION ALL
  SELECT 'Tavera', '/assets/models/mpv.svg'
) m ON b.name = 'Chevrolet'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Jaguar
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'XE' AS name, '/assets/models/luxury.svg' AS image_url UNION ALL
  SELECT 'XF', '/assets/models/luxury.svg' UNION ALL
  SELECT 'F-PACE', '/assets/models/suv.svg' UNION ALL
  SELECT 'I-PACE', '/assets/models/ev.svg'
) m ON b.name = 'Jaguar'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Volvo
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'XC40' AS name, '/assets/models/suv.svg' AS image_url UNION ALL
  SELECT 'XC60', '/assets/models/suv.svg' UNION ALL
  SELECT 'XC90', '/assets/models/suv.svg' UNION ALL
  SELECT 'S90', '/assets/models/luxury.svg'
) m ON b.name = 'Volvo'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Isuzu
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'D-Max V-Cross' AS name, '/assets/models/pickup.svg' AS image_url UNION ALL
  SELECT 'MU-X', '/assets/models/suv.svg' UNION ALL
  SELECT 'Hi-Lander', '/assets/models/pickup.svg'
) m ON b.name = 'Isuzu'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);

-- Datsun
INSERT INTO car_models (brand_id, name, image_url)
SELECT b.id, m.name, m.image_url FROM car_brands b
JOIN (
  SELECT 'GO' AS name, '/assets/models/hatchback.svg' AS image_url UNION ALL
  SELECT 'GO+', '/assets/models/mpv.svg' UNION ALL
  SELECT 'redi-GO', '/assets/models/hatchback.svg'
) m ON b.name = 'Datsun'
ON DUPLICATE KEY UPDATE image_url = VALUES(image_url);
