package com.carlofy.backend.controller;

import com.carlofy.backend.dto.AddressRequest;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.Address;
import com.carlofy.backend.model.ServiceRequest;
import com.carlofy.backend.model.ServiceStatus;
import com.carlofy.backend.model.User;
import com.carlofy.backend.repository.AddressRepository;
import com.carlofy.backend.repository.ServiceRepository;
import com.carlofy.backend.repository.UserRepository;
import com.carlofy.backend.security.CustomUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/addresses")
@PreAuthorize("hasRole('CUSTOMER')")
@RequiredArgsConstructor
public class AddressController {

    private final AddressRepository addressRepository;
    private final UserRepository userRepository;
    private final ServiceRepository serviceRepository;

    @GetMapping
    public List<Address> getMyAddresses(@AuthenticationPrincipal CustomUserDetails currentUser) {
        return addressRepository.findByUserIdAndArchivedFalseOrderByIsDefaultDescCreatedAtDesc(currentUser.getId());
    }

    @PostMapping
    @Transactional
    public Address createAddress(
            @Valid @RequestBody AddressRequest req,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        long existingCount = addressRepository.countByUserIdAndArchivedFalse(user.getId());
        boolean shouldBeDefault = existingCount == 0 || Boolean.TRUE.equals(req.getIsDefault());

        if (shouldBeDefault && existingCount > 0) {
            addressRepository.clearDefaultForUser(user.getId());
        }

        Address address = new Address();
        address.setUser(user);
        applyFields(address, req);
        address.setIsDefault(shouldBeDefault);
        address.setArchived(false);
        return addressRepository.save(address);
    }

    @PutMapping("/{id}")
    @Transactional
    public Address updateAddress(
            @PathVariable Long id,
            @Valid @RequestBody AddressRequest req,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        Address address = findOwnedAddress(id, currentUser.getId());

        if (Boolean.TRUE.equals(req.getIsDefault())) {
            addressRepository.clearDefaultForUser(currentUser.getId());
            address.setIsDefault(true);
        }

        applyFields(address, req);
        return addressRepository.save(address);
    }

    @PatchMapping("/{id}/default")
    @Transactional
    public Address setDefaultAddress(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        Address address = findOwnedAddress(id, currentUser.getId());
        addressRepository.clearDefaultForUser(currentUser.getId());
        address.setIsDefault(true);
        return addressRepository.save(address);
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<Map<String, Object>> deleteAddress(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        Address address = findOwnedAddress(id, currentUser.getId());

        List<ServiceRequest> linkedRequests = serviceRepository.findByAddressId(id);
        List<ServiceRequest> activeRequests = linkedRequests.stream()
                .filter(sr -> !ServiceStatus.COMPLETED.name().equals(sr.getStatus())
                        && !ServiceStatus.CLOSED.name().equals(sr.getStatus()))
                .toList();

        if (!activeRequests.isEmpty()) {
            throw new BadRequestException(
                    "This address is linked to active service request SR-"
                            + activeRequests.get(0).getId()
                            + " and cannot be deleted until the service is completed.");
        }

        boolean wasDefault = Boolean.TRUE.equals(address.getIsDefault());

        if (!linkedRequests.isEmpty()) {
            // Preserve relational reference for historical COMPLETED/CLOSED requests while hiding from saved list
            address.setArchived(true);
            address.setIsDefault(false);
            addressRepository.save(address);
            if (wasDefault) {
                promoteNextDefault(currentUser.getId());
            }
            return ResponseEntity.ok(Map.of(
                    "archived", true,
                    "deleted", false,
                    "message", "Address archived because it is linked to completed service history."
            ));
        }

        addressRepository.delete(address);
        if (wasDefault) {
            promoteNextDefault(currentUser.getId());
        }
        return ResponseEntity.ok(Map.of(
                "archived", false,
                "deleted", true,
                "message", "Address deleted successfully."
        ));
    }

    private Address findOwnedAddress(Long id, Long userId) {
        Address address = addressRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Address not found: " + id));
        if (address.getUser() == null || !address.getUser().getId().equals(userId)) {
            throw new ForbiddenException("You can only manage your own saved addresses.");
        }
        if (Boolean.TRUE.equals(address.getArchived())) {
            throw new ResourceNotFoundException("Address is no longer active.");
        }
        return address;
    }

    private void promoteNextDefault(Long userId) {
        List<Address> remaining = addressRepository.findByUserIdAndArchivedFalseOrderByIsDefaultDescCreatedAtDesc(userId);
        if (!remaining.isEmpty() && remaining.stream().noneMatch(a -> Boolean.TRUE.equals(a.getIsDefault()))) {
            Address next = remaining.get(0);
            next.setIsDefault(true);
            addressRepository.save(next);
        }
    }

    private void applyFields(Address address, AddressRequest req) {
        address.setLabel(req.getLabel().trim());
        address.setContactName(req.getContactName().trim());
        address.setContactPhone(req.getContactPhone().trim());
        address.setHouse(req.getHouse().trim());
        address.setStreet(req.getStreet().trim());
        address.setArea(req.getArea().trim());
        address.setLandmark(req.getLandmark() != null && !req.getLandmark().isBlank() ? req.getLandmark().trim() : null);
        address.setCity(req.getCity().trim());
        address.setState(req.getState().trim());
        address.setPincode(req.getPincode().trim());
        address.setLatitude(req.getLatitude());
        address.setLongitude(req.getLongitude());
        address.setInstructions(req.getInstructions() != null && !req.getInstructions().isBlank() ? req.getInstructions().trim() : null);
    }
}
