package com.carlofy.backend.controller;

import com.carlofy.backend.model.ContactMessage;
import com.carlofy.backend.repository.ContactMessageRepository;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/contact")
@RequiredArgsConstructor
@CrossOrigin
public class ContactController {

    private final ContactMessageRepository contactMessageRepository;

    @PostMapping
    public ResponseEntity<?> submitContactForm(@RequestBody ContactRequest request) {
        // Save to database
        ContactMessage message = ContactMessage.builder()
                .name(request.getName())
                .email(request.getEmail())
                .subject(request.getSubject())
                .message(request.getMessage())
                .build();
        
        contactMessageRepository.save(message);

        return ResponseEntity.ok("Contact inquiry received successfully");
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ContactRequest {
        private String name;
        private String email;
        private String subject;
        private String message;
    }
}
