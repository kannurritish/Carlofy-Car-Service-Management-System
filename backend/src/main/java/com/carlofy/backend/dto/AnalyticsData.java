package com.carlofy.backend.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AnalyticsData {
    private List<MonthlyData> monthlyStats;
    private List<ServiceTypeStats> serviceTypeStats;
    private long totalServices;
    private long pendingServices;
    private long completedServices;
    private long activeMechanics;
    private long pendingMechanics;
    private double averageRating;
    private double totalCollected;
    private long overdueUnpaidDeliveredCount;
    private int unpaidDeliveredAlertHours;
    private Map<String, Long> statusBreakdown;
    private long totalReschedules;

    @Data
    @AllArgsConstructor
    public static class MonthlyData {
        private String month;
        private long count;
    }

    @Data
    @AllArgsConstructor
    public static class ServiceTypeStats {
        private String type;
        private long count;
    }
}
