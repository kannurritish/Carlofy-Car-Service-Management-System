package com.carlofy.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "cars")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Car {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String brand;
    private String model;
    private String number;

    @ManyToOne
    @JoinColumn(name = "brand_id")
    private CarBrand carBrand;

    @ManyToOne
    @JoinColumn(name = "model_id")
    private CarModel carModel;

    @Column(name = "custom_model_name", length = 120)
    private String customModelName;

    @Column(name = "number_plate", unique = true, length = 32)
    private String numberPlate;

    @Column(length = 64)
    private String colour;

    private String vin;
    private String purchaseDate;
    private String fuelType;
    private String transmission;
    private Integer mileage;
    private String insuranceExpiry;
    private String pucExpiry;
    private String warrantyExpiry;

    @ManyToOne
    @JoinColumn(name = "user_id")
    private User user;

    @JsonIgnore
    @OneToMany(mappedBy = "car", cascade = CascadeType.ALL, orphanRemoval = true)
    private java.util.List<ServiceRequest> serviceRequests;

    @JsonIgnore
    @OneToMany(mappedBy = "car", cascade = CascadeType.ALL, orphanRemoval = true)
    private java.util.List<AccidentRecord> accidentRecords;

    @JsonIgnore
    @OneToMany(mappedBy = "car", cascade = CascadeType.ALL, orphanRemoval = true)
    private java.util.List<PartReplacement> partReplacements;

    @JsonIgnore
    @OneToMany(mappedBy = "car", cascade = CascadeType.ALL, orphanRemoval = true)
    private java.util.List<VisualFault> visualFaults;
}
