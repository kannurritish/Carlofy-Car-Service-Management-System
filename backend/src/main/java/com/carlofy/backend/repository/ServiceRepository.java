package com.carlofy.backend.repository;

import com.carlofy.backend.model.ServiceRequest;
import com.carlofy.backend.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.repository.query.Param;
import java.time.LocalDate;
import java.util.List;

public interface ServiceRepository extends JpaRepository<ServiceRequest, Long> {
    @Query("SELECT DISTINCT s FROM ServiceRequest s LEFT JOIN FETCH s.car LEFT JOIN FETCH s.user LEFT JOIN FETCH s.mechanic LEFT JOIN FETCH s.review WHERE s.user = :user ORDER BY s.requestDate DESC, s.id DESC")
    List<ServiceRequest> findByUser(@Param("user") User user);

    @Query("SELECT DISTINCT s FROM ServiceRequest s LEFT JOIN FETCH s.car LEFT JOIN FETCH s.user LEFT JOIN FETCH s.mechanic LEFT JOIN FETCH s.review WHERE s.mechanic.id = :mechanicId ORDER BY s.assignedAt DESC, s.id DESC")
    List<ServiceRequest> findByMechanicId(@Param("mechanicId") Long mechanicId);

    @Query("SELECT DISTINCT s FROM ServiceRequest s LEFT JOIN FETCH s.car LEFT JOIN FETCH s.user LEFT JOIN FETCH s.mechanic LEFT JOIN FETCH s.review WHERE s.mechanic.id = :mechanicId AND s.status = :status ORDER BY s.assignedAt DESC, s.id DESC")
    List<ServiceRequest> findByMechanicIdAndStatus(@Param("mechanicId") Long mechanicId, @Param("status") String status);

    @Query("SELECT DISTINCT s FROM ServiceRequest s LEFT JOIN FETCH s.car LEFT JOIN FETCH s.user LEFT JOIN FETCH s.mechanic LEFT JOIN FETCH s.review ORDER BY s.requestDate DESC, s.id DESC")
    List<ServiceRequest> findByOrderByRequestDateDesc();

    long countByBookingDateAndBookingTime(LocalDate bookingDate, String bookingTime);

    @Query("SELECT COUNT(s) FROM ServiceRequest s WHERE s.slot.id = :slotId AND s.slotDate = :slotDate AND (s.status IS NULL OR s.status <> 'CANCELLED')")
    long countActiveBySlotIdAndSlotDate(@Param("slotId") Long slotId, @Param("slotDate") LocalDate slotDate);

    @Query("SELECT DISTINCT s FROM ServiceRequest s LEFT JOIN FETCH s.car c LEFT JOIN FETCH s.user u LEFT JOIN FETCH s.mechanic m LEFT JOIN FETCH s.review WHERE " +
           "(CAST(:status AS string) IS NULL OR s.status = :status) AND " +
           "(CAST(:carModel AS string) IS NULL OR LOWER(c.model) LIKE LOWER(CONCAT('%', CAST(:carModel AS string), '%'))) AND " +
           "(CAST(:startDate AS LocalDate) IS NULL OR s.requestDate >= :startDate) AND " +
           "(CAST(:endDate AS LocalDate) IS NULL OR s.requestDate <= :endDate) " +
           "ORDER BY s.requestDate DESC, s.id DESC")
    List<ServiceRequest> findWithFilters(
        @Param("status") String status,
        @Param("carModel") String carModel,
        @Param("startDate") LocalDate startDate,
        @Param("endDate") LocalDate endDate
    );

    @Modifying
    @Transactional
    @Query("DELETE FROM ServiceRequest s WHERE s.car = :car")
    void deleteByCar(@Param("car") com.carlofy.backend.model.Car car);

    @Query("SELECT s FROM ServiceRequest s WHERE s.car.id = :carId")
    List<ServiceRequest> findByCarId(@Param("carId") Long carId);

    @Query("SELECT s FROM ServiceRequest s WHERE s.pickupAddressId = :addressId OR s.deliveryAddressId = :addressId")
    List<ServiceRequest> findByAddressId(@Param("addressId") Long addressId);
}
