export type UserRole = 'ADMIN' | 'MECHANIC' | 'CUSTOMER';

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'SUSPENDED';

export type UserStatus = 'ACTIVE' | 'BLOCKED' | 'PENDING' | 'DELETED';

export type EstimateStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  profileImage?: string;
  specialization?: string;
  experienceYears?: number;
  availability?: boolean;
  approvalStatus?: ApprovalStatus;
  status?: UserStatus;
  blockedReason?: string | null;
  mustChangePassword?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
}

export interface AdminUserSummaryCounts {
  totalUsers: number;
  customers: number;
  mechanics: number;
  admins: number;
  activeUsers: number;
  blockedUsers: number;
  pendingUsers: number;
}

export interface AdminUserRow {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  profileImage?: string | null;
  role: UserRole;
  status: UserStatus;
  blockedReason?: string | null;
  approvalStatus?: ApprovalStatus | null;
  specialization?: string | null;
  experienceYears?: number | null;
  availability?: boolean | null;
  mustChangePassword: boolean;
  lastLoginAt?: string | null;
  deletedAt?: string | null;
  createdAt?: string | null;
  createdBy?: number | null;
}

export interface AdminUserListResponse {
  summary: AdminUserSummaryCounts;
  users: AdminUserRow[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface AdminAuditLogItem {
  id: number;
  adminName: string;
  adminEmail?: string | null;
  action: 'CREATE' | 'EDIT' | 'BLOCK' | 'UNBLOCK' | 'RESET_PASSWORD' | 'DELETE' | 'ROLE_CHANGE';
  details?: string | null;
  createdAt: string;
}

export interface AdminUserServiceSummary {
  id: number;
  serviceType: string;
  status: string;
  paymentStatus?: string | null;
  bookingDate?: string | null;
  bookingTime?: string | null;
  vehicleLabel?: string | null;
  customerName?: string | null;
  mechanicName?: string | null;
  amount?: number | null;
}

export interface AdminUserDetail {
  user: AdminUserRow;
  vehicles: Array<{
    id: number;
    brand: string;
    model: string;
    number: string;
    fuelType?: string;
    transmission?: string;
    mileage?: number;
    purchaseDate?: string;
  }>;
  addresses: Array<{
    id: number;
    label: string;
    fullAddress: string;
    city: string;
    state: string;
    pincode: string;
    contactPhone: string;
    isDefault: boolean;
  }>;
  serviceRequests: AdminUserServiceSummary[];
  totalRequests: number;
  completedRequests: number;
  totalSpent: number;
  assignedJobsCount: number;
  completedJobsCount: number;
  mechanicJobs: AdminUserServiceSummary[];
  auditLogs: AdminAuditLogItem[];
}

export interface BlockUserResponse {
  user: AdminUserRow;
  warning?: string | null;
  openAssignedJobs: AdminUserServiceSummary[];
}

export interface Notification {
  id: string;
  message: string;
  createdAt: string;
  isRead: boolean;
}

export interface CarBrand {
  id: number;
  name: string;
  logoUrl: string;
}

export interface CarModel {
  id: number;
  name: string;
  imageUrl: string;
}

export interface Car {
  id: string;
  userId: string;
  model: string;
  brand: string;
  number: string;
  carBrand?: CarBrand;
  carModel?: CarModel;
  customModelName?: string;
  numberPlate?: string;
  colour?: string;
  vin?: string;
  purchaseDate?: string;
  fuelType?: string;
  transmission?: string;
  mileage?: number;
  insuranceExpiry?: string;
  pucExpiry?: string;
  warrantyExpiry?: string;
}

export interface PartReplacement {
  id: string;
  partName: string;
  replacementDate: string;
  cost: number;
  notes?: string;
}

export interface AccidentRecord {
  id: string;
  description: string;
  date: string;
  severity: string;
  repairCost?: number;
}

export type ServiceStatus =
  | 'REQUESTED'
  | 'ASSIGNED'
  | 'PICKUP_SCHEDULED'
  | 'ON_THE_WAY_PICKUP'
  | 'ARRIVED_PICKUP'
  | 'VIDEO_PENDING_VERIFICATION'
  | 'VIDEO_VERIFIED'
  | 'DISPUTED'
  | 'PICKED_UP'
  | 'INSPECTION'
  | 'ESTIMATE_SENT'
  | 'ESTIMATE_APPROVED'
  | 'ESTIMATE_REJECTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'OUT_FOR_DELIVERY'
  | 'ON_THE_WAY_DELIVERY'
  | 'ARRIVED_DELIVERY'
  | 'DELIVERED'
  | 'CLOSED'
  | 'PENDING'
  | 'CANCELLED';

export interface VideoVerificationEntry {
  verifierRole: 'CUSTOMER' | 'ADMIN';
  decision: 'APPROVED' | 'REJECTED';
  reason?: string | null;
  verifierName?: string | null;
  decidedAt: string;
}

export interface HandoverVideoDto {
  id: number;
  requestId: number;
  leg: 'PICKUP' | 'DELIVERY';
  mechanicId: number;
  mechanicName?: string | null;
  customerName?: string | null;
  carLabel?: string | null;
  requestStatus?: ServiceStatus;
  durationSeconds: number;
  fileSize: number;
  recordedAt: string;
  latitude?: number | null;
  longitude?: number | null;
  distanceWarning?: boolean;
  distanceMeters?: number | null;
  attemptNo: number;
  status: 'PENDING_VERIFICATION' | 'APPROVED' | 'REJECTED' | 'CONFLICT' | 'DISPUTED';
  createdAt: string;
  waitingMinutes?: number;
  waitingAlert?: boolean;
  signedUrl?: string | null;
  verifications: VideoVerificationEntry[];
  customerDecision: 'PENDING' | 'APPROVED' | 'REJECTED';
  adminDecision: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface TrackingSnapshotDto {
  requestId: number;
  leg?: 'PICKUP' | 'DELIVERY';
  tripStatus: 'ACTIVE' | 'ARRIVED' | 'CANCELLED' | 'INACTIVE';
  startedAt?: string | null;
  arrivedAt?: string | null;
  mechanicId?: number | null;
  mechanicName?: string | null;
  mechanicPhone?: string | null;
  mechanicLat?: number | null;
  mechanicLng?: number | null;
  accuracy?: number | null;
  speed?: number | null;
  heading?: number | null;
  lastUpdatedAt?: string | null;
  secondsSinceUpdate?: number | null;
  stale: boolean;
  destLat?: number | null;
  destLng?: number | null;
  destAddress?: string | null;
  etaMinutes?: number | null;
  distanceMeters?: number | null;
  carLabel?: string | null;
}

export interface ServiceSlot {
  id: number;
  label: string;
  startTime: string;
  endTime: string;
  capacity: number;
  booked: number;
  remaining: number;
  available: boolean;
  past?: boolean;
  blockedReason?: string | null;
}

export interface SlotBookingConfig {
  minDate: string;
  maxDate: string;
  maxAdvanceDays: number;
  blockSundays: boolean;
  blockedDates: string[];
}

export interface DailySlotLoad {
  date: string;
  slots: ServiceSlot[];
}

export type SymptomType = 'EXHAUST' | 'FLUID_LEAK' | 'TYRE_WEAR' | 'ENGINE_BAY' | 'OTHER';

export interface VisualFault {
  id: number;
  car: Car;
  user: User;
  fileName: string;
  symptomType: SymptomType;
  detectedFault: string;
  confidenceScore: number;
  technicianRecommendations: string;
  fileUrl: string;
  status: string;
  createdAt: string;
}

export interface JobUpdate {
  id: number;
  mechanic?: User;
  note: string;
  mediaUrl?: string;
  statusAtUpdate: ServiceStatus;
  createdAt: string;
}

export interface Review {
  id: number;
  customer?: User;
  mechanic?: User;
  rating: number;
  comment?: string;
  createdAt: string;
}

export interface ServiceCategory {
  id: number;
  name: string;
  iconUrl: string;
  tag?: string;
  displayOrder: number;
  active: boolean;
}

export interface ServicePackage {
  id: number;
  categoryId: number;
  categoryName?: string;
  name: string;
  description?: string;
  filterTag?: string;
  imageUrl: string;
  intervalKm?: number;
  intervalMonths?: number;
  durationHours?: number;
  warrantyText?: string;
  servicesCount?: number;
  originalPrice: number;
  offerPrice: number;
  discountPercent: number;
  isRecommended: boolean;
  active: boolean;
  perVehiclePricingApplied?: boolean;
  inclusions: string[];
}

export interface PackagePricingRule {
  id: number;
  brand?: CarBrand;
  model?: CarModel;
  fuelType?: string;
  price: number;
}

export interface Address {
  id: number;
  label: string;
  contactName: string;
  contactPhone: string;
  house: string;
  street: string;
  area: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  latitude?: number | null;
  longitude?: number | null;
  instructions?: string;
  isDefault: boolean;
  createdAt?: string;
}

export interface ServiceRequestItem {
  id: number;
  packageName?: string;
  servicePackage?: {
    id: number;
    name: string;
    categoryName?: string;
    warrantyText?: string;
    durationHours?: number;
  };
  quantity: number;
  priceAtBooking: number;
}

export interface ServiceRequest {
  id: string;
  userId?: string;
  carId?: string;
  user?: User;
  mechanic?: User;
  car?: Car;
  serviceType: string;
  requestDate: string;
  bookingDate: string;
  bookingTime: string;
  status: ServiceStatus;
  cost?: number;
  laborCost?: number;
  partsCost?: number;
  estimateAmount?: number;
  finalAmount?: number;
  paymentStatus?: 'PENDING' | 'REQUESTED' | 'AWAITING_CONFIRMATION' | 'PAID';
  paymentSummary?: PaymentSummary;
  paymentOverdue?: boolean;
  estimateStatus?: EstimateStatus;
  assignedAt?: string;
  mechanicAcceptedAt?: string;
  pickedUpAt?: string;
  deliveredAt?: string;
  declineReason?: string;
  customerUnavailableReason?: string;
  otpSummary?: OtpStatusSummary;
  faultVerified?: boolean;
  faultVerificationNotes?: string;
  technicianNotes?: string;
  customerNotes?: string;
  dropoffType?: string;
  pickupRequired?: boolean;
  pickupAddressId?: number;
  deliveryAddressId?: number;
  pickupAddress?: string;
  pickupAddressSnapshot?: string;
  pickupContactName?: string;
  pickupContactPhone?: string;
  pickupInstructions?: string;
  pickupLatitude?: number | null;
  pickupLongitude?: number | null;
  deliveryAddressSnapshot?: string;
  deliveryContactName?: string;
  deliveryContactPhone?: string;
  deliveryInstructions?: string;
  deliveryLatitude?: number | null;
  deliveryLongitude?: number | null;
  rescheduleCount?: number;
  rebookedFromRequestId?: number | null;
  healthImpact?: number;
  logistics?: LogisticsRequest;
  items?: ServiceRequestItem[];
  review?: Review;
}

export type LogisticsStatus = 'PENDING' | 'ASSIGNED' | 'EN_ROUTE' | 'ARRIVED' | 'COMPLETED';
export type LogisticsType = 'PICKUP' | 'DELIVERY';

export interface LogisticsRequest {
  id: number;
  serviceRequest: ServiceRequest;
  type: LogisticsType;
  status: LogisticsStatus;
  driverName?: string;
  driverPhone?: string;
  pickupAddress: string;
  otp: string;
  currentLat: number;
  currentLng: number;
  scheduledTime: string;
  completedAt?: string;
}

export interface RepairProof {
  id: number;
  serviceRequest: ServiceRequest;
  type: 'BEFORE' | 'DURING' | 'AFTER';
  videoUrl: string;
  thumbnailUrl: string;
  description: string;
  uploadedAt: string;
}

export interface OtpStatusSummary {
  type: 'PICKUP' | 'DELIVERY' | 'NONE';
  status: 'NONE' | 'PENDING' | 'VERIFIED' | 'LOCKED' | 'EXPIRED';
  attempts?: number;
  maxAttempts?: number;
  attemptsRemaining?: number;
  expiresAt?: string;
  verifiedAt?: string;
}

export interface CustomerOtpDetails {
  requestId: number;
  type: 'PICKUP' | 'DELIVERY' | 'NONE';
  status: 'NONE' | 'PENDING' | 'VERIFIED' | 'LOCKED' | 'EXPIRED';
  otp?: string | null;
  expiresAt?: string;
  attempts?: number;
  maxAttempts?: number;
  attemptsRemaining?: number;
  resendCooldownSeconds: number;
  mechanicName?: string;
  mechanicPhone?: string;
  pickupWindow?: string;
}

export type PaymentMethod = 'PHONEPE' | 'PAYTM' | 'GPAY' | 'BHIM' | 'OTHER_UPI' | 'CASH';
export type PaymentStatus = 'PENDING' | 'REQUESTED' | 'AWAITING_CONFIRMATION' | 'PAID';

export interface SendPaymentLinkResponse {
  requestId: number;
  amount: number;
  garageUpiId: string;
  garageName: string;
  channelsNotified: string[];
  whatsappLink?: string | null;
  sentAt: string;
  message: string;
}

export interface PaymentSummary {
  paymentId?: number;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  upiReference?: string;
  customerMarkedPaid?: boolean;
  customerMarkedPaidAt?: string;
  requestedAt?: string;
  paidClaimedAt?: string;
  awaitingConfirmationOverdue?: boolean;
  confirmedByName?: string;
  confirmedByRole?: string;
  confirmedAt?: string;
  createdAt?: string;
}

export interface BillLineItem {
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface BillResponse {
  requestId: number;
  serviceType: string;
  status: ServiceStatus;
  bookingDate: string;
  bookingTime: string;
  vehicleLabel: string;
  vehiclePlate?: string;
  customerName?: string;
  customerPhone?: string;
  mechanicName?: string;
  mechanicPhone?: string;
  pickupRequired: boolean;
  packages: BillLineItem[];
  packagesSubtotal: number;
  approvedExtraWork: number;
  extraWorkNote?: string;
  finalAmount: number;
  amountLocked: boolean;
  garageUpiId?: string | null;
  garageName?: string | null;
  payment: PaymentSummary;
}

export interface PaymentSettings {
  id: number;
  garageUpiId: string;
  garageName: string;
  updatedAt?: string;
}

export interface AdminPaymentRow {
  id: number;
  requestId: number;
  customerName: string;
  customerPhone?: string;
  vehicleLabel: string;
  serviceType: string;
  mechanicName: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  upiReference?: string;
  customerMarkedPaid?: boolean;
  confirmedByName?: string;
  confirmedByRole?: string;
  requestedAt?: string;
  paidClaimedAt?: string;
  awaitingConfirmationOverdue?: boolean;
  confirmedAt?: string;
  createdAt?: string;
}

export interface RescheduleHistoryItem {
  id: number;
  oldDate: string;
  oldSlotId?: number | null;
  oldSlotLabel?: string | null;
  newDate: string;
  newSlotId: number;
  newSlotLabel?: string | null;
  oldPickupAddressId?: number | null;
  newPickupAddressId?: number | null;
  oldDeliveryAddressId?: number | null;
  newDeliveryAddressId?: number | null;
  reason?: string | null;
  rescheduledBy?: number | null;
  rescheduledByName?: string | null;
  rescheduledAt: string;
}

export interface RescheduleOptions {
  requestId: number;
  currentStatus: ServiceStatus;
  currentSlotDate: string;
  currentSlotId?: number | null;
  currentSlotLabel?: string | null;
  pickupRequired: boolean;
  currentPickupAddressId?: number | null;
  currentPickupAddressSnapshot?: string | null;
  currentDeliveryAddressId?: number | null;
  currentDeliveryAddressSnapshot?: string | null;
  allowed: boolean;
  blockedReason?: string | null;
  rescheduleCount: number;
  maxReschedules: number;
  minHoursBeforeSlot: number;
  mechanicAssigned: boolean;
  assignedMechanicName?: string | null;
  bookingConfig: SlotBookingConfig;
  selectedDate: string;
  slots: ServiceSlot[];
  history: RescheduleHistoryItem[];
}

export interface RescheduleResponse {
  serviceRequest: ServiceRequest;
  mechanicReacceptanceRequired: boolean;
  message: string;
  history: RescheduleHistoryItem[];
}

export interface RebookPackageItem {
  packageId: number;
  packageName: string;
  categoryName?: string | null;
  quantity: number;
  oldPriceAtBooking: number;
  currentPrice: number;
  priceDifference: number;
  available: boolean;
  priceChanged: boolean;
  unavailableReason?: string | null;
  currentPackage?: ServicePackage | null;
}

export interface RebookDraft {
  sourceRequestId: number;
  sourceStatus: ServiceStatus;
  vehicleId: number;
  vehicleLabel: string;
  pickupRequired: boolean;
  dropoffType: string;
  pickupAddressId?: number | null;
  pickupAddressMissing: boolean;
  deliveryAddressId?: number | null;
  deliveryAddressMissing: boolean;
  customerNotes?: string | null;
  items: RebookPackageItem[];
  warnings: string[];
  estimatedTotal: number;
}

export interface ServiceJobDetailResponse {
  serviceRequest: ServiceRequest;
  jobUpdates: JobUpdate[];
  repairProofs: RepairProof[];
  visualFaults: VisualFault[];
  review?: Review | null;
  rescheduleHistory?: RescheduleHistoryItem[];
}

export type SosStatus =
  | 'SOS_REQUESTED'
  | 'ASSIGNED'
  | 'ACCEPTED'
  | 'ON_THE_WAY'
  | 'ARRIVED'
  | 'COMPLETED'
  | 'CLOSED'
  | 'CANCELLED';

export interface SosServiceItem {
  id: number;
  name: string;
  iconUrl: string;
  description?: string | null;
  basePrice: number;
  durationText?: string | null;
  inclusions?: string | null;
  availableFrom: string;
  availableTo: string;
  active: boolean;
  currentlyWithinHours: boolean;
}

export interface SosMediaItem {
  id: number;
  fileUrl: string;
  type: 'IMAGE' | 'VIDEO' | string;
  uploadedByName?: string | null;
  uploadedByRole?: string | null;
  createdAt: string;
}

export interface SosStatusHistoryItem {
  id: number;
  status: string;
  changedByName?: string | null;
  changedByRole?: string | null;
  changedAt: string;
  note?: string | null;
}

export interface SosMechanicOption {
  id: number;
  name: string;
  phone?: string | null;
  specialization?: string | null;
  experienceYears?: number | null;
  availability?: boolean;
  approvalStatus?: string | null;
  selectable?: boolean;
  reasonLabel?: string | null;
  openJobCount?: number;
  lastLatitude?: number | null;
  lastLongitude?: number | null;
  lastSeenAt?: string | null;
  distanceKm?: number | null;
  estimatedEtaMinutes?: number | null;
}

export interface SosRequestItem {
  id: number;
  customerId: number;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  vehicleId: number;
  vehicleBrand: string;
  vehicleModel: string;
  vehicleNumber: string;
  sosServiceId: number;
  sosServiceName: string;
  sosServiceIcon?: string | null;
  basePrice: number;
  durationText?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  addressText: string;
  contactPhone?: string | null;
  callbackPreference: string;
  notes?: string | null;
  extraWorkDescription?: string | null;
  extraWorkCost?: number | null;
  extraWorkApproved?: boolean | null;
  needsTowing: boolean;
  needsGarage: boolean;
  status: SosStatus;
  paymentStatus?: 'PENDING' | 'REQUESTED' | 'AWAITING_CONFIRMATION' | 'PAID' | string;
  paymentSummary?: PaymentSummary | null;
  etaMinutes?: number | null;
  assignedMechanicId?: number | null;
  assignedMechanicName?: string | null;
  assignedMechanicPhone?: string | null;
  mechanicLatitude?: number | null;
  mechanicLongitude?: number | null;
  mechanicLastSeenAt?: string | null;
  assignedAt?: string | null;
  acceptedAt?: string | null;
  arrivedAt?: string | null;
  completedAt?: string | null;
  finalAmount?: number | null;
  convertedRequestId?: number | null;
  createdAt: string;
  canCancel: boolean;
  unassignedOverdue: boolean;
  unacceptedOverdue: boolean;
  minutesWaiting: number;
  media: SosMediaItem[];
  history: SosStatusHistoryItem[];
}

export interface AdminSosDashboardResponse {
  unassignedAlertMinutes: number;
  unacceptedTimeoutMinutes: number;
  requests: SosRequestItem[];
  availableMechanics: SosMechanicOption[];
}

export type SupportTicketPriority = 'NORMAL' | 'URGENT';
export type SupportTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_FOR_CUSTOMER' | 'RESOLVED' | 'CLOSED';

export interface SupportCategory {
  id: number;
  name: string;
  displayOrder: number;
  active: boolean;
}

export interface SupportFaq {
  id: number;
  categoryId: number;
  categoryName: string;
  question: string;
  answer: string;
  displayOrder: number;
  active: boolean;
  helpfulYes: number;
  helpfulNo: number;
}

export interface SupportSettings {
  phone: string;
  email: string;
  address: string;
  workingHours: string;
  callbacksEnabled: boolean;
}

export interface SupportAttachment {
  id: number;
  messageId?: number | null;
  fileUrl: string;
  fileName: string;
  contentType?: string | null;
  fileSize?: number | null;
  createdAt: string;
}

export interface SupportMessage {
  id: number;
  senderId: number;
  senderName: string;
  senderRole: string;
  message: string;
  isInternal: boolean;
  createdAt: string;
  attachments: SupportAttachment[];
}

export interface SupportTicketSummary {
  id: number;
  ticketNo: string;
  customerId: number;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  categoryId: number;
  categoryName: string;
  serviceRequestId?: number | null;
  serviceRequestLabel?: string | null;
  subject: string;
  description: string;
  contactPhone?: string | null;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  assignedAdminId?: number | null;
  assignedAdminName?: string | null;
  rating?: number | null;
  ratingComment?: string | null;
  unreadForCustomer: boolean;
  unreadForAdmin: boolean;
  canReopen: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
}

export interface SupportTicketDetail {
  ticket: SupportTicketSummary;
  messages: SupportMessage[];
  attachments: SupportAttachment[];
}

export interface AdminTicketPageResponse {
  tickets: SupportTicketSummary[];
  openCount: number;
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface SupportCallbackRequest {
  id: number;
  customerId: number;
  customerName: string;
  customerEmail?: string | null;
  phone: string;
  preferredTime: string;
  notes?: string | null;
  status: 'PENDING' | 'DONE';
  createdAt: string;
  completedAt?: string | null;
}

export interface SupportAnalytics {
  totalTickets: number;
  openTickets: number;
  byCategory: Record<string, number>;
  byStatus: Record<string, number>;
  averageResolutionHours?: number | null;
  averageRating?: number | null;
  ratedCount: number;
}
