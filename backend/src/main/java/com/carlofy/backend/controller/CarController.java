package com.carlofy.backend.controller;

import com.carlofy.backend.dto.VehicleRequest;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.Car;
import com.carlofy.backend.model.CarBrand;
import com.carlofy.backend.model.CarModel;
import com.carlofy.backend.model.User;
import com.carlofy.backend.repository.CarBrandRepository;
import com.carlofy.backend.repository.CarModelRepository;
import com.carlofy.backend.repository.CarRepository;
import com.carlofy.backend.repository.ServiceRepository;
import com.carlofy.backend.repository.UserRepository;
import com.carlofy.backend.security.CustomUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

@RestController
@RequestMapping({"/api/vehicles", "/api/cars"})
@RequiredArgsConstructor
public class CarController {

    private static final Pattern INDIAN_PLATE_PATTERN =
            Pattern.compile("^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$");
    private static final Set<String> VALID_FUEL_TYPES =
            Set.of("PETROL", "DIESEL", "CNG", "ELECTRIC", "HYBRID");
    private static final Set<String> VALID_TRANSMISSIONS =
            Set.of("MANUAL", "AUTOMATIC");

    private final CarRepository carRepository;
    private final CarBrandRepository brandRepository;
    private final CarModelRepository modelRepository;
    private final UserRepository userRepository;
    private final ServiceRepository serviceRepository;

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public List<Car> getMyCars(@AuthenticationPrincipal CustomUserDetails currentUser) {
        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return carRepository.findByUser(user);
    }

    @GetMapping("/all")
    @PreAuthorize("hasRole('ADMIN')")
    public List<Car> getAllCars() {
        return carRepository.findAll();
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('CUSTOMER', 'ADMIN')")
    public Car addVehicle(@Valid @RequestBody VehicleRequest request,
                          @AuthenticationPrincipal CustomUserDetails currentUser) {
        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        Car car = new Car();
        car.setUser(user);
        applyAndValidateVehicle(car, request, null);
        return carRepository.save(car);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'ADMIN')")
    public ResponseEntity<Car> updateVehicle(@PathVariable Long id,
                                             @Valid @RequestBody VehicleRequest request,
                                             @AuthenticationPrincipal CustomUserDetails currentUser) {
        Car car = carRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Vehicle not found: " + id));

        boolean isAdmin = "ADMIN".equals(currentUser.getRole());
        if (!isAdmin && !car.getUser().getId().equals(currentUser.getId())) {
            throw new ForbiddenException("You can only edit your own vehicles.");
        }

        applyAndValidateVehicle(car, request, id);
        return ResponseEntity.ok(carRepository.save(car));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'ADMIN')")
    @Transactional
    public ResponseEntity<?> deleteVehicle(@PathVariable Long id,
                                           @AuthenticationPrincipal CustomUserDetails currentUser) {
        Car car = carRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Vehicle not found: " + id));

        boolean isAdmin = "ADMIN".equals(currentUser.getRole());
        if (!isAdmin && !car.getUser().getId().equals(currentUser.getId())) {
            throw new ForbiddenException("You can only delete your own vehicles.");
        }

        serviceRepository.deleteByCar(car);
        carRepository.delete(car);
        return ResponseEntity.ok().build();
    }

    private void applyAndValidateVehicle(Car car, VehicleRequest req, Long existingId) {
        // 1. Resolve Brand
        CarBrand resolvedBrand = null;
        if (req.getBrandId() != null) {
            resolvedBrand = brandRepository.findById(req.getBrandId())
                    .orElseThrow(() -> new BadRequestException("Selected brand does not exist."));
        } else if (StringUtils.hasText(req.getBrand())) {
            resolvedBrand = brandRepository.findByNameIgnoreCase(req.getBrand().trim()).orElse(null);
        } else {
            throw new BadRequestException("Vehicle brand is required.");
        }

        String brandName = resolvedBrand != null ? resolvedBrand.getName() : req.getBrand().trim();
        car.setCarBrand(resolvedBrand);
        car.setBrand(brandName);

        // 2. Resolve Model or Custom Model
        CarModel resolvedModel = null;
        String customModel = StringUtils.hasText(req.getCustomModelName()) ? req.getCustomModelName().trim() : null;

        if (req.getModelId() != null) {
            resolvedModel = modelRepository.findById(req.getModelId())
                    .orElseThrow(() -> new BadRequestException("Selected model does not exist."));
            if (resolvedBrand != null && !resolvedModel.getBrand().getId().equals(resolvedBrand.getId())) {
                throw new BadRequestException("Selected model does not belong to the selected brand.");
            }
            car.setCarModel(resolvedModel);
            car.setCustomModelName(null);
            car.setModel(resolvedModel.getName());
        } else if (customModel != null) {
            car.setCarModel(null);
            car.setCustomModelName(customModel);
            car.setModel(customModel);
        } else if (StringUtils.hasText(req.getModel())) {
            car.setCarModel(null);
            car.setCustomModelName(req.getModel().trim());
            car.setModel(req.getModel().trim());
        } else {
            throw new BadRequestException("Please select a model or enter a custom model name.");
        }

        // 3. Validate & normalize Indian Number Plate + uniqueness
        String rawPlate = StringUtils.hasText(req.getNumberPlate()) ? req.getNumberPlate() : req.getNumber();
        if (!StringUtils.hasText(rawPlate)) {
            throw new BadRequestException("Number plate is required.");
        }
        String normalizedPlate = rawPlate.replaceAll("[\\s-]+", "").toUpperCase();
        if (!INDIAN_PLATE_PATTERN.matcher(normalizedPlate).matches()) {
            throw new BadRequestException("Invalid Indian number plate format (expected e.g. KA01AB1234).");
        }
        boolean duplicate = existingId == null
                ? carRepository.existsByNumberPlateIgnoreCase(normalizedPlate)
                : carRepository.existsByNumberPlateIgnoreCaseAndIdNot(normalizedPlate, existingId);
        if (duplicate) {
            throw new BadRequestException("A vehicle with number plate " + normalizedPlate + " is already registered.");
        }
        car.setNumberPlate(normalizedPlate);
        car.setNumber(normalizedPlate);

        // 4. Validate Purchase Date (not in future)
        LocalDate purchaseDate = parseDate(req.getPurchaseDate(), "Purchase date");
        if (purchaseDate.isAfter(LocalDate.now())) {
            throw new BadRequestException("Purchase date cannot be in the future.");
        }
        car.setPurchaseDate(purchaseDate.toString());

        // 5. Validate Expiry Dates
        LocalDate insuranceExpiry = parseDate(req.getInsuranceExpiry(), "Insurance expiry date");
        car.setInsuranceExpiry(insuranceExpiry.toString());

        LocalDate pucExpiry = parseDate(req.getPucExpiry(), "PUC expiry date");
        car.setPucExpiry(pucExpiry.toString());

        if (StringUtils.hasText(req.getWarrantyExpiry())) {
            LocalDate warrantyExpiry = parseDate(req.getWarrantyExpiry(), "Warranty expiry date");
            car.setWarrantyExpiry(warrantyExpiry.toString());
        } else {
            car.setWarrantyExpiry(null);
        }

        // 6. Fuel type, Transmission, Colour
        String fuel = req.getFuelType().trim().toUpperCase();
        if (!VALID_FUEL_TYPES.contains(fuel)) {
            throw new BadRequestException("Invalid fuel type. Allowed: PETROL, DIESEL, CNG, ELECTRIC, HYBRID.");
        }
        car.setFuelType(fuel);

        String transmission = req.getTransmission().trim().toUpperCase();
        if (!VALID_TRANSMISSIONS.contains(transmission)) {
            throw new BadRequestException("Invalid transmission. Allowed: MANUAL, AUTOMATIC.");
        }
        car.setTransmission(transmission);

        car.setColour(req.getColour().trim());
        if (req.getVin() != null) car.setVin(req.getVin().trim());
        if (req.getMileage() != null) car.setMileage(req.getMileage());
    }

    private LocalDate parseDate(String value, String fieldName) {
        try {
            return LocalDate.parse(value.trim());
        } catch (DateTimeParseException | NullPointerException ex) {
            throw new BadRequestException(fieldName + " must be a valid date (YYYY-MM-DD).");
        }
    }
}
