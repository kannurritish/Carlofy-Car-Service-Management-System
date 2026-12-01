package com.carlofy.backend.repository;

import com.carlofy.backend.model.TicketMessage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TicketMessageRepository extends JpaRepository<TicketMessage, Long> {
    List<TicketMessage> findByTicketIdOrderByCreatedAtAsc(Long ticketId);
    List<TicketMessage> findByTicketIdAndIsInternalFalseOrderByCreatedAtAsc(Long ticketId);
}
