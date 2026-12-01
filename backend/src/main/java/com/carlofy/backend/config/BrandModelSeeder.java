package com.carlofy.backend.config;

import com.carlofy.backend.model.CarBrand;
import com.carlofy.backend.model.CarModel;
import com.carlofy.backend.repository.CarBrandRepository;
import com.carlofy.backend.repository.CarModelRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
@Order(1)
@RequiredArgsConstructor
public class BrandModelSeeder implements CommandLineRunner {

    private final CarBrandRepository brandRepository;
    private final CarModelRepository modelRepository;

    private record ModelSeed(String name, String imageUrl) {}

    @Override
    public void run(String... args) {
        Map<String, String> brandLogos = new LinkedHashMap<>();
        brandLogos.put("Maruti Suzuki", "/assets/brands/maruti-suzuki.svg");
        brandLogos.put("Hyundai", "/assets/brands/hyundai.svg");
        brandLogos.put("Tata", "/assets/brands/tata.svg");
        brandLogos.put("Toyota", "/assets/brands/toyota.svg");
        brandLogos.put("Honda", "/assets/brands/honda.svg");
        brandLogos.put("Ford", "/assets/brands/ford.svg");
        brandLogos.put("Mahindra", "/assets/brands/mahindra.svg");
        brandLogos.put("Audi", "/assets/brands/audi.svg");
        brandLogos.put("BMW", "/assets/brands/bmw.svg");
        brandLogos.put("Mercedes-Benz", "/assets/brands/mercedes-benz.svg");
        brandLogos.put("Volkswagen", "/assets/brands/volkswagen.svg");
        brandLogos.put("Skoda", "/assets/brands/skoda.svg");
        brandLogos.put("Nissan", "/assets/brands/nissan.svg");
        brandLogos.put("Renault", "/assets/brands/renault.svg");
        brandLogos.put("Kia", "/assets/brands/kia.svg");
        brandLogos.put("MG", "/assets/brands/mg.svg");
        brandLogos.put("Jeep", "/assets/brands/jeep.svg");
        brandLogos.put("Citroen", "/assets/brands/citroen.svg");
        brandLogos.put("Fiat", "/assets/brands/fiat.svg");
        brandLogos.put("Chevrolet", "/assets/brands/chevrolet.svg");
        brandLogos.put("Jaguar", "/assets/brands/jaguar.svg");
        brandLogos.put("Volvo", "/assets/brands/volvo.svg");
        brandLogos.put("Isuzu", "/assets/brands/isuzu.svg");
        brandLogos.put("Datsun", "/assets/brands/datsun.svg");

        Map<String, List<ModelSeed>> modelsByBrand = new LinkedHashMap<>();
        String HATCH = "/assets/models/hatchback.svg";
        String SEDAN = "/assets/models/sedan.svg";
        String SUV = "/assets/models/suv.svg";
        String MPV = "/assets/models/mpv.svg";
        String LUX = "/assets/models/luxury.svg";
        String EV = "/assets/models/ev.svg";
        String PICKUP = "/assets/models/pickup.svg";

        modelsByBrand.put("Maruti Suzuki", List.of(
                new ModelSeed("Swift", HATCH),
                new ModelSeed("WagonR", HATCH),
                new ModelSeed("Swift Dzire", SEDAN),
                new ModelSeed("Baleno", HATCH),
                new ModelSeed("Alto", HATCH),
                new ModelSeed("Ritz", HATCH),
                new ModelSeed("Celerio", HATCH),
                new ModelSeed("Ciaz", SEDAN),
                new ModelSeed("Alto K10", HATCH),
                new ModelSeed("Ertiga", MPV),
                new ModelSeed("Alto 800", HATCH),
                new ModelSeed("Vitara Brezza", SUV),
                new ModelSeed("Estilo", HATCH),
                new ModelSeed("SX4", SEDAN),
                new ModelSeed("800", HATCH),
                new ModelSeed("Zen", HATCH),
                new ModelSeed("A-Star", HATCH),
                new ModelSeed("Ignis", HATCH)
        ));
        modelsByBrand.put("Hyundai", List.of(
                new ModelSeed("i20", HATCH),
                new ModelSeed("Creta", SUV),
                new ModelSeed("Venue", SUV),
                new ModelSeed("Grand i10 Nios", HATCH),
                new ModelSeed("Verna", SEDAN),
                new ModelSeed("Aura", SEDAN)
        ));
        modelsByBrand.put("Tata", List.of(
                new ModelSeed("Nexon", SUV),
                new ModelSeed("Punch", SUV),
                new ModelSeed("Altroz", HATCH),
                new ModelSeed("Tiago", HATCH),
                new ModelSeed("Harrier", SUV),
                new ModelSeed("Safari", SUV)
        ));
        modelsByBrand.put("Toyota", List.of(
                new ModelSeed("Innova Crysta", MPV),
                new ModelSeed("Fortuner", SUV),
                new ModelSeed("Glanza", HATCH),
                new ModelSeed("Urban Cruiser Hyryder", SUV),
                new ModelSeed("Camry", SEDAN)
        ));
        modelsByBrand.put("Honda", List.of(
                new ModelSeed("City", SEDAN),
                new ModelSeed("Amaze", SEDAN),
                new ModelSeed("Elevate", SUV),
                new ModelSeed("Jazz", HATCH),
                new ModelSeed("Civic", SEDAN)
        ));
        modelsByBrand.put("Ford", List.of(
                new ModelSeed("EcoSport", SUV),
                new ModelSeed("Endeavour", SUV),
                new ModelSeed("Figo", HATCH),
                new ModelSeed("Aspire", SEDAN),
                new ModelSeed("Fiesta", SEDAN)
        ));
        modelsByBrand.put("Mahindra", List.of(
                new ModelSeed("Scorpio-N", SUV),
                new ModelSeed("XUV700", SUV),
                new ModelSeed("Thar", SUV),
                new ModelSeed("Bolero", SUV),
                new ModelSeed("XUV300", SUV)
        ));
        modelsByBrand.put("Audi", List.of(
                new ModelSeed("A4", LUX),
                new ModelSeed("A6", LUX),
                new ModelSeed("Q3", SUV),
                new ModelSeed("Q5", SUV),
                new ModelSeed("Q7", SUV)
        ));
        modelsByBrand.put("BMW", List.of(
                new ModelSeed("3 Series", LUX),
                new ModelSeed("5 Series", LUX),
                new ModelSeed("X1", SUV),
                new ModelSeed("X3", SUV),
                new ModelSeed("X5", SUV)
        ));
        modelsByBrand.put("Mercedes-Benz", List.of(
                new ModelSeed("C-Class", LUX),
                new ModelSeed("E-Class", LUX),
                new ModelSeed("GLA", SUV),
                new ModelSeed("GLC", SUV),
                new ModelSeed("GLE", SUV)
        ));
        modelsByBrand.put("Volkswagen", List.of(
                new ModelSeed("Polo", HATCH),
                new ModelSeed("Virtus", SEDAN),
                new ModelSeed("Taigun", SUV),
                new ModelSeed("Vento", SEDAN),
                new ModelSeed("Tiguan", SUV)
        ));
        modelsByBrand.put("Skoda", List.of(
                new ModelSeed("Slavia", SEDAN),
                new ModelSeed("Kushaq", SUV),
                new ModelSeed("Octavia", LUX),
                new ModelSeed("Superb", LUX),
                new ModelSeed("Rapid", SEDAN)
        ));
        modelsByBrand.put("Nissan", List.of(
                new ModelSeed("Magnite", SUV),
                new ModelSeed("Kicks", SUV),
                new ModelSeed("Micra", HATCH),
                new ModelSeed("Sunny", SEDAN)
        ));
        modelsByBrand.put("Renault", List.of(
                new ModelSeed("Kwid", HATCH),
                new ModelSeed("Triber", MPV),
                new ModelSeed("Kiger", SUV),
                new ModelSeed("Duster", SUV)
        ));
        modelsByBrand.put("Kia", List.of(
                new ModelSeed("Seltos", SUV),
                new ModelSeed("Sonet", SUV),
                new ModelSeed("Carens", MPV),
                new ModelSeed("EV6", EV)
        ));
        modelsByBrand.put("MG", List.of(
                new ModelSeed("Hector", SUV),
                new ModelSeed("Astor", SUV),
                new ModelSeed("ZS EV", EV),
                new ModelSeed("Gloster", SUV),
                new ModelSeed("Comet EV", EV)
        ));
        modelsByBrand.put("Jeep", List.of(
                new ModelSeed("Compass", SUV),
                new ModelSeed("Meridian", SUV),
                new ModelSeed("Wrangler", SUV)
        ));
        modelsByBrand.put("Citroen", List.of(
                new ModelSeed("C3", HATCH),
                new ModelSeed("eC3", EV),
                new ModelSeed("C3 Aircross", SUV),
                new ModelSeed("C5 Aircross", SUV)
        ));
        modelsByBrand.put("Fiat", List.of(
                new ModelSeed("Punto", HATCH),
                new ModelSeed("Linea", SEDAN),
                new ModelSeed("Avventura", HATCH)
        ));
        modelsByBrand.put("Chevrolet", List.of(
                new ModelSeed("Beat", HATCH),
                new ModelSeed("Cruze", SEDAN),
                new ModelSeed("Spark", HATCH),
                new ModelSeed("Tavera", MPV)
        ));
        modelsByBrand.put("Jaguar", List.of(
                new ModelSeed("XE", LUX),
                new ModelSeed("XF", LUX),
                new ModelSeed("F-PACE", SUV),
                new ModelSeed("I-PACE", EV)
        ));
        modelsByBrand.put("Volvo", List.of(
                new ModelSeed("XC40", SUV),
                new ModelSeed("XC60", SUV),
                new ModelSeed("XC90", SUV),
                new ModelSeed("S90", LUX)
        ));
        modelsByBrand.put("Isuzu", List.of(
                new ModelSeed("D-Max V-Cross", PICKUP),
                new ModelSeed("MU-X", SUV),
                new ModelSeed("Hi-Lander", PICKUP)
        ));
        modelsByBrand.put("Datsun", List.of(
                new ModelSeed("GO", HATCH),
                new ModelSeed("GO+", MPV),
                new ModelSeed("redi-GO", HATCH)
        ));

        for (Map.Entry<String, String> entry : brandLogos.entrySet()) {
            String brandName = entry.getKey();
            String logoUrl = entry.getValue();
            CarBrand brand = brandRepository.findByNameIgnoreCase(brandName)
                    .orElseGet(() -> brandRepository.save(CarBrand.builder()
                            .name(brandName)
                            .logoUrl(logoUrl)
                            .build()));

            if (!logoUrl.equals(brand.getLogoUrl())) {
                brand.setLogoUrl(logoUrl);
                brand = brandRepository.save(brand);
            }

            List<ModelSeed> seeds = modelsByBrand.getOrDefault(brandName, List.of());
            for (ModelSeed seed : seeds) {
                if (modelRepository.findByBrandIdAndNameIgnoreCase(brand.getId(), seed.name()).isEmpty()) {
                    modelRepository.save(CarModel.builder()
                            .brand(brand)
                            .name(seed.name())
                            .imageUrl(seed.imageUrl())
                            .build());
                }
            }
        }
        System.out.println(">>> BRAND & MODEL SEEDER: Verified " + brandLogos.size() + " car brands.");
    }
}
