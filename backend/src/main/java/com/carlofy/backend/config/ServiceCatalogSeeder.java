package com.carlofy.backend.config;

import com.carlofy.backend.model.CarBrand;
import com.carlofy.backend.model.PackageInclusion;
import com.carlofy.backend.model.PackagePricing;
import com.carlofy.backend.model.ServiceCategory;
import com.carlofy.backend.model.ServicePackage;
import com.carlofy.backend.repository.CarBrandRepository;
import com.carlofy.backend.repository.PackagePricingRepository;
import com.carlofy.backend.repository.ServiceCategoryRepository;
import com.carlofy.backend.repository.ServicePackageRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Component
@Order(2)
@RequiredArgsConstructor
public class ServiceCatalogSeeder implements CommandLineRunner {

    private final ServiceCategoryRepository categoryRepository;
    private final ServicePackageRepository packageRepository;
    private final PackagePricingRepository pricingRepository;
    private final CarBrandRepository brandRepository;

    @Override
    @Transactional
    public void run(String... args) {
        if (packageRepository.count() >= 20) {
            return;
        }

        ServiceCategory carServices = saveCategory("Car Services", "/assets/categories/car-services.svg", "Heavy Discount", 1);
        ServiceCategory denting = saveCategory("Denting & Painting", "/assets/categories/denting-painting.svg", "1 Year Warranty", 2);
        ServiceCategory ac = saveCategory("AC Service & Repair", "/assets/categories/ac-service.svg", "Summer Special", 3);
        ServiceCategory spa = saveCategory("Car Spa & Cleaning", "/assets/categories/car-spa.svg", "At Your Home", 4);
        ServiceCategory detailing = saveCategory("Detailing Services", "/assets/categories/detailing.svg", "Ceramic Shine", 5);
        ServiceCategory batteries = saveCategory("Batteries", "/assets/categories/batteries.svg", "Free Installation", 6);
        ServiceCategory tyres = saveCategory("Tyres & Wheel Care", "/assets/categories/tyres-wheel.svg", "Laser Aligned", 7);
        ServiceCategory inspections = saveCategory("Car Inspections", "/assets/categories/inspections.svg", "100-Point Check", 8);
        ServiceCategory clutch = saveCategory("Clutch & Body Parts", "/assets/categories/clutch-parts.svg", "OEM Parts", 9);
        ServiceCategory glass = saveCategory("Windshield & Lights", "/assets/categories/windshield-lights.svg", "Crystal Clear", 10);
        ServiceCategory suspension = saveCategory("Suspension & Fitments", "/assets/categories/suspension.svg", "Ride Comfort", 11);
        ServiceCategory insurance = saveCategory("Insurance Claims", "/assets/categories/insurance-claims.svg", "Cashless Support", 12);

        // 1. Car Services
        ServicePackage basicSvc = savePackage(carServices, "Basic Service",
                "Essential periodic maintenance for smooth daily driving.", "Scheduled Packages",
                "/assets/packages/periodic.svg", 5000, 6, 4.0, "1 Month / 1,000 km Warranty", 9,
                3499, 2599, false,
                List.of("Engine Oil Replacement", "Oil Filter Replacement", "Air Filter Cleaning", "Coolant Top-up",
                        "Brake Fluid Top-up", "Battery Water & Terminal Check", "Heater / Spark Plug Check",
                        "Exterior Wash", "Interior Vacuuming"));

        ServicePackage standardSvc = savePackage(carServices, "Standard Service",
                "Complete multi-point tune-up with synthetic oil & filter refresh.", "Scheduled Packages",
                "/assets/packages/periodic.svg", 10000, 6, 6.0, "3 Months / 3,000 km Warranty", 15,
                4999, 3699, true,
                List.of("Synthetic Engine Oil Replacement", "Oil Filter & Air Filter Replacement",
                        "Fuel Filter & AC Cabin Filter Check", "Front & Rear Brake Pad Servicing",
                        "Brake Caliper Greasing", "Coolant & Gear Oil Top-up", "OBD-II Fault Scanning",
                        "Wheel Alignment Check", "Exterior Foam Wash & Interior Sanitization"));

        ServicePackage compSvc = savePackage(carServices, "Comprehensive Service",
                "Full bumper-to-bumper overhaul with fluids, brakes & scanning.", "Scheduled Packages",
                "/assets/packages/periodic.svg", 20000, 12, 8.0, "6 Months / 5,000 km Warranty", 25,
                7999, 5799, false,
                List.of("Full Synthetic Engine Oil Replacement", "Oil, Air, AC & Fuel Filter Replacement",
                        "Coolant Flush & Refill", "Brake Fluid & Transmission Oil Check",
                        "All 4 Wheel Brake Servicing", "Suspension & Steering Inspection",
                        "Throttle Body Cleaning", "Full Computerized OBD Diagnostics", "Complete Car Spa"));

        savePackage(carServices, "Brake Pad & Rotor Check",
                "Inspection, brake caliper cleaning and pad servicing.", "Brake Maintenance",
                "/assets/packages/periodic.svg", 10000, 6, 2.0, "1 Month Warranty", 4,
                999, 499, false,
                List.of("Front & Rear Brake Pad Thickness Audit", "Rotor Surface Inspection",
                        "Caliper Pin Greasing", "Brake Fluid Level & Moisture Check"));

        savePackage(carServices, "Quick Fluid Top-Up",
                "Coolant, brake oil & windshield washer top-up under 499.", "Under 499",
                "/assets/packages/periodic.svg", 3000, 3, 1.0, "15 Days Warranty", 5,
                699, 449, false,
                List.of("Engine Coolant Top-up", "Brake Fluid Top-up", "Windshield Washer Concentrate",
                        "Power Steering Fluid Check", "Tyre Pressure Calibration"));

        // 2. Denting & Painting
        savePackage(denting, "Minor Dent Repair",
                "Precision dent pulling and spot putty finish.", "Spot Repair",
                "/assets/packages/paint.svg", null, null, 4.0, "1 Year Paint Warranty", 4,
                2499, 1799, false,
                List.of("Dent Pulling & Panel Leveling", "Primer & Filler Coat", "Spot Colour Matching", "Clear Coat Buffing"));

        savePackage(denting, "Full Panel Painting",
                "2K OEM-grade multi-coat booth painting for one panel.", "Panel Paint",
                "/assets/packages/paint.svg", null, null, 8.0, "2 Years Color Match Warranty", 6,
                3999, 2899, true,
                List.of("Panel Sanding & Rust Removal", "Anti-Corrosive Primer", "2K Base Coat in Dust-Free Booth",
                        "High-Gloss Clear Coat", "Rubbing & Machine Polish", "Panel Gap Alignment"));

        savePackage(denting, "Full Body Repaint",
                "Complete exterior strip, primer, paint & clear-coat restoration.", "Full Body",
                "/assets/packages/paint.svg", null, null, 48.0, "2 Years Warranty", 12,
                34999, 26999, false,
                List.of("Full Exterior Strip & Dent Removal", "Epoxy Primer Coat", "3-Layer OEM Paint Booth Finish",
                        "UV-Resistant Clear Coat", "Alloy & Trim Masking", "Final Mirror Buffing"));

        // 3. AC Service & Repair
        savePackage(ac, "AC Check-up",
                "Vent temperature, compressor pressure & leak check.", "Diagnostics",
                "/assets/packages/ac.svg", 10000, 6, 1.5, "1 Month Warranty", 5,
                799, 449, false,
                List.of("Vent Cooling Temperature Test", "Compressor Pressure Check", "Nitrogen Leak Detection",
                        "Blower Fan Noise Check", "Cabin Filter Inspection"));

        savePackage(ac, "AC Gas Top-up",
                "R134a refrigerant recharge with compressor oil.", "Cooling Boost",
                "/assets/packages/ac.svg", 15000, 12, 2.0, "3 Months Warranty", 6,
                2199, 1499, false,
                List.of("Old Gas Recovery & Vacuuming", "R134a Refrigerant Refill (up to 450g)",
                        "Compressor Oil Top-up", "Condenser Fin Cleaning", "Leak Dye Test"));

        savePackage(ac, "Full AC Service",
                "Cooling coil cleaning, condenser flush & full gas refill.", "Complete Care",
                "/assets/packages/ac.svg", 20000, 12, 4.5, "6 Months Warranty", 10,
                3499, 2499, true,
                List.of("Evaporator Cooling Coil Cleaning", "Condenser High-Pressure Flush", "AC Cabin Filter Replacement",
                        "Full R134a Gas Recharge", "Compressor Oil Replacement", "Antibacterial Vent Sanitization"));

        // 4. Car Spa & Cleaning
        savePackage(spa, "Exterior Foam Wash",
                "Snow foam wash, underbody rinse & tyre dressing.", "Under 499",
                "/assets/packages/spa.svg", null, null, 1.0, "Spotless Guarantee", 4,
                699, 449, false,
                List.of("pH-Neutral Snow Foam Wash", "High-Pressure Underbody Rinse", "Alloy & Wheel Cleaning", "Tyre Shine Dressing"));

        savePackage(spa, "Interior Deep Cleaning",
                "Upholstery vacuum, steam sanitize & dashboard polish.", "Interior",
                "/assets/packages/spa.svg", null, null, 2.5, "Hygiene Certified", 7,
                1499, 999, false,
                List.of("Seat Shampoo & Stain Removal", "Roof Liner Dry Cleaning", "Steam Sanitization",
                        "Dashboard & Trim Conditioning", "Carpet & Mat Extraction"));

        savePackage(spa, "Full Car Spa",
                "Complete interior + exterior foam wash, wax & sanitization.", "Full Spa",
                "/assets/packages/spa.svg", null, null, 3.5, "7 Days Shine Guarantee", 11,
                2199, 1499, true,
                List.of("Snow Foam Exterior Wash", "Liquid Wax Protection", "Deep Interior Vacuum & Seat Extraction",
                        "Dashboard UV Dressing", "Glass & Mirror Anti-Smudge Polish"));

        // 5. Detailing Services
        savePackage(detailing, "Rubbing & Wax Polishing",
                "Swirl mark removal and machine carnauba wax gloss.", "Polish",
                "/assets/packages/detail.svg", null, 6, 4.0, "3 Months Gloss", 6,
                2999, 2199, false,
                List.of("Clay Bar Paint Decontamination", "3-Step Machine Compounding", "Swirl & Light Scratch Removal", "Carnauba Wax Sealant"));

        savePackage(detailing, "9H Ceramic Coating",
                "Hydrophobic ceramic shield against UV, acid rain & scratches.", "Ceramic",
                "/assets/packages/detail.svg", null, 24, 16.0, "2 Years Ceramic Warranty", 10,
                18999, 13999, true,
                List.of("Paint Correction & Swirl Removal", "2 Layers of 9H Nano Ceramic", "Alloy & Glass Hydrophobic Coat", "IR Curing"));

        // 6. Batteries
        savePackage(batteries, "Battery Health & Alternator Check",
                "Load testing, terminal cleaning & charging output check.", "Under 499",
                "/assets/packages/battery.svg", 10000, 6, 1.0, "1 Month Check Warranty", 4,
                499, 299, false,
                List.of("Digital CCA Load Test", "Alternator Charging Voltage Check", "Terminal Corrosion Cleaning", "Anti-Sulfation Grease"));

        savePackage(batteries, "Amaron / Exide Battery Replacement",
                "Brand new OEM-spec battery with free old-battery swap.", "Replacement",
                "/assets/packages/battery.svg", null, 36, 1.5, "36 Months Warranty", 5,
                5999, 4799, true,
                List.of("Genuine OEM-Spec Battery", "Free Doorstep Fitment", "Memory Saver Backup", "Old Battery Buyback Included"));

        // 7. Tyres & Wheel Care
        savePackage(tyres, "Wheel Alignment",
                "3D laser camber, caster and toe alignment.", "Alignment",
                "/assets/packages/tyre.svg", 5000, 6, 1.0, "1 Month Warranty", 4,
                899, 599, false,
                List.of("3D Laser Front & Rear Alignment", "Camber & Toe Correction", "Steering Centering", "Printed Alignment Report"));

        savePackage(tyres, "Wheel Balancing & Rotation",
                "Digital weight balancing and 4-wheel cross rotation.", "Balancing",
                "/assets/packages/tyre.svg", 10000, 6, 1.5, "1 Month Warranty", 5,
                1199, 799, false,
                List.of("Computerized Dynamic Balancing", "Clip-on / Stick-on Weights", "4-Wheel Tyre Rotation", "Nitrogen Check"));

        savePackage(tyres, "Complete Wheel Care Combo",
                "Alignment + Balancing + Tyre Rotation + Nitrogen fill.", "Combo",
                "/assets/packages/tyre.svg", 10000, 6, 2.0, "2 Months Warranty", 8,
                1999, 1299, true,
                List.of("3D Laser Wheel Alignment", "4-Wheel Digital Balancing", "Cross Tyre Rotation", "Nitrogen Refill for All 5 Tyres"));

        // 8. Car Inspections
        savePackage(inspections, "Basic Inspection",
                "Essential fluids, brakes, tyres and battery health report.", "Quick Check",
                "/assets/packages/inspect.svg", null, null, 1.0, "Digital Report Included", 25,
                699, 449, false,
                List.of("25-Point Safety Audit", "Fluids & Leak Inspection", "Tyre Tread & Brake Check", "Battery Health Score"));

        savePackage(inspections, "Pre-Purchase Used Car Inspection",
                "Comprehensive evaluation before buying a pre-owned vehicle.", "Pre-Purchase",
                "/assets/packages/inspect.svg", null, null, 2.5, "Full Valuation Report", 65,
                1999, 1399, true,
                List.of("OBD-II Tampering & Error Scan", "Paint Thickness Meter Check", "Engine & Gearbox Road Test", "Flood / Accident History Audit"));

        savePackage(inspections, "100-Point Master Inspection",
                "OBD-II scan, road test, compression & chassis audit.", "100-Point",
                "/assets/packages/inspect.svg", null, null, 3.0, "Certified Diagnostic Sheet", 100,
                2499, 1799, false,
                List.of("Full 100-Point Mechanical Audit", "Electrical & Sensor Diagnostics", "Suspension & Steering Play Test", "Detailed Photo Report"));

        // 9. Clutch & Body Parts
        savePackage(clutch, "Clutch Overhaul & Plate Replacement",
                "Clutch plate, pressure plate & release bearing replacement.", "Clutch",
                "/assets/packages/parts.svg", 60000, 48, 6.0, "6 Months / 10,000 km Warranty", 6,
                8999, 6999, true,
                List.of("OEM Clutch & Pressure Plate", "Release Bearing Replacement", "Flywheel Inspection", "Clutch Cable / Hydraulic Bleed"));

        savePackage(clutch, "Door Handle & Mirror Fitment",
                "OEM mirror assembly, latch or handle replacement.", "Body Parts",
                "/assets/packages/parts.svg", null, null, 2.0, "6 Months Part Warranty", 4,
                2499, 1799, false,
                List.of("OEM Part Fitment", "Power Mirror Motor Testing", "Trim Panel Refit", "Alignment Check"));

        // 10. Windshield & Lights
        savePackage(glass, "Headlight Restoration & Alignment",
                "UV oxidation polish and beam focus calibration.", "Lights",
                "/assets/packages/glass.svg", null, null, 1.5, "6 Months Clarity Warranty", 4,
                1299, 899, true,
                List.of("Multi-Grit Lens Sanding", "UV Clear Sealant", "Beam Focus Alignment", "Bulb Health Check"));

        savePackage(glass, "Front Windshield Replacement",
                "AIS laminated glass replacement with waterproof sealant.", "Windshield",
                "/assets/packages/glass.svg", null, null, 4.0, "1 Year Leakproof Warranty", 5,
                7999, 6499, false,
                List.of("AIS Certified Laminated Glass", "PU Urethane Bond Sealant", "Wiper & Sensor Calibration", "Leak Test"));

        // 11. Suspension & Fitments
        savePackage(suspension, "Front Shock Absorber Pair Service",
                "Strut replacement, mount inspection & test drive.", "Shocks",
                "/assets/packages/suspension.svg", 50000, 36, 4.0, "6 Months Warranty", 5,
                6499, 4999, true,
                List.of("OEM Front Strut Pair Replacement", "Strut Mount & Bush Inspection", "Wheel Alignment Check", "Road Test"));

        savePackage(suspension, "Lower Arm & Link Rod Replacement",
                "Eliminate suspension clunking and steering play.", "Linkages",
                "/assets/packages/suspension.svg", 40000, 24, 3.0, "6 Months Warranty", 4,
                3999, 2999, false,
                List.of("Lower Control Arm Replacement", "Stabilizer Link Rod Fitment", "Ball Joint Torque Check", "Noise Road Test"));

        // 12. Insurance Claims
        savePackage(insurance, "Accidental Estimate & Surveyor Coordination",
                "Official repair estimate & insurer surveyor assistance.", "Survey Support",
                "/assets/packages/insurance.svg", null, null, 2.0, "100% Claim Documentation", 5,
                999, 499, true,
                List.of("Damage Photo Documentation", "Detailed Repair Estimate", "Surveyor Inspection Coordination", "Claim Filing Help"));

        savePackage(insurance, "Zero-Dep Claim Body Repair",
                "End-to-end cashless accidental denting, painting & parts.", "Cashless",
                "/assets/packages/insurance.svg", null, null, 24.0, "1 Year Workmanship Warranty", 8,
                4999, 3499, false,
                List.of("Cashless Insurer Approval", "OEM Body & Glass Replacement", "Paint Booth Finish", "Final Quality Audit"));

        // Sample per-vehicle pricing overrides (Diesel & Luxury Brands)
        if (pricingRepository.count() == 0) {
            saveBrandFuelPricing(basicSvc, null, "DIESEL", 3199.0);
            saveBrandFuelPricing(standardSvc, null, "DIESEL", 4299.0);
            saveBrandFuelPricing(compSvc, null, "DIESEL", 6499.0);

            for (String luxBrand : List.of("BMW", "Audi", "Mercedes-Benz", "Jaguar", "Volvo")) {
                brandRepository.findByNameIgnoreCase(luxBrand).ifPresent(b -> {
                    saveBrandFuelPricing(basicSvc, b, null, 6999.0);
                    saveBrandFuelPricing(standardSvc, b, null, 9999.0);
                    saveBrandFuelPricing(compSvc, b, null, 14999.0);
                });
            }
        }

        System.out.println(">>> SERVICE CATALOG SEEDER: Seeded 12 service categories & packages.");
    }

    private ServiceCategory saveCategory(String name, String iconUrl, String tag, int order) {
        return categoryRepository.findByNameIgnoreCase(name)
                .orElseGet(() -> categoryRepository.save(ServiceCategory.builder()
                        .name(name)
                        .iconUrl(iconUrl)
                        .tag(tag)
                        .displayOrder(order)
                        .active(true)
                        .build()));
    }

    private ServicePackage savePackage(
            ServiceCategory cat, String name, String desc, String filterTag, String imageUrl,
            Integer intervalKm, Integer intervalMonths, Double durationHours, String warranty,
            Integer servicesCount, double originalPrice, double offerPrice, boolean recommended,
            List<String> inclusionNames) {

        return packageRepository.findByCategoryIdAndNameIgnoreCase(cat.getId(), name)
                .orElseGet(() -> {
                    ServicePackage pkg = ServicePackage.builder()
                            .category(cat)
                            .name(name)
                            .description(desc)
                            .filterTag(filterTag)
                            .imageUrl(imageUrl)
                            .intervalKm(intervalKm)
                            .intervalMonths(intervalMonths)
                            .durationHours(durationHours)
                            .warrantyText(warranty)
                            .servicesCount(servicesCount)
                            .originalPrice(originalPrice)
                            .offerPrice(offerPrice)
                            .isRecommended(recommended)
                            .active(true)
                            .build();

                    for (String item : inclusionNames) {
                        pkg.getInclusions().add(PackageInclusion.builder()
                                .servicePackage(pkg)
                                .itemName(item)
                                .build());
                    }

                    return packageRepository.save(pkg);
                });
    }

    private void saveBrandFuelPricing(ServicePackage pkg, CarBrand brand, String fuelType, double price) {
        pricingRepository.save(PackagePricing.builder()
                .servicePackage(pkg)
                .brand(brand)
                .fuelType(fuelType)
                .price(price)
                .build());
    }
}
