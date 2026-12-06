# Carlofy — Car Service Management System

Carlofy is a full-stack automotive service, doorstep pickup & delivery, SOS roadside assistance, and workshop operations platform built with **React (Vite + TypeScript)**, **Java Spring Boot**, and **Supabase (PostgreSQL + Private/Public Storage)**.

---

## Features by Role

### Customer (`CUSTOMER`)
- **Digital Garage & Vehicles**: Register vehicles by brand/model, track insurance/PUC/warranty dates, and view service history.
- **Smart Slot Booking**: Book periodic, AC, battery, brake, or custom service packages with real-time workshop slot capacity, rescheduling, and one-click rebooking.
- **Doorstep Pickup & Delivery**:
  - Save pickup/delivery addresses with GPS coordinates.
  - **Live Mechanic Tracking**: Track the assigned mechanic on an interactive Leaflet + OpenStreetMap map with ETA and last-updated status during active pickup and delivery trips.
  - **Condition Video Verification**: Review in-app recorded pickup/delivery walkaround videos and approve or reject (with reason) before unlocking the 6-digit handover OTP.
  - **OTP-Secured Handover**: View 6-digit Pickup & Delivery OTPs once verified.
- **AI Visual Diagnostics & Repair Vault**: Upload fault videos/images for AI-assisted diagnostics and inspect repair evidence alongside pickup/delivery condition videos.
- **Payments & Support**: Approve estimates, pay via UPI (with mandatory UTR verification) or Cash, request 24/7 SOS roadside assistance, and raise support tickets with attachments.

### Mechanic (`MECHANIC`)
- **Job & Trip Controls**: Accept or decline assigned jobs, start pickup/delivery trips with live GPS sharing (`watchPosition` + screen wake lock), and mark arrival.
- **In-App Condition Video Recording**: Record 30s–2m guided walkaround videos (`MediaRecorder`, camera-only) with an 8-point checklist overlay, GPS tagging, and upload progress/retry.
- **OTP Verification & Workshop Flow**: Verify 6-digit Pickup/Delivery OTPs after dual video approval, perform inspections, submit itemized estimates, upload repair proof, and complete jobs.
- **SOS Dispatch**: Accept and respond to emergency roadside breakdown requests.

### Admin (`ADMIN`)
- **Operations Dashboard & Analytics**: Monitor bookings, revenue, slot utilization, and export CSV reports.
- **Video Verification Queue & Disputes**: Review pending condition videos (with >10 min waiting alerts and GPS distance warnings), resolve conflicting/disputed videos side-by-side, and trigger OTPs or re-recordings.
- **Live Fleet Tracking Map**: Monitor all mechanics on active pickup/delivery trips in real time with stale-GPS (>60s) alerts.
- **User, Mechanic & Catalog Management**: Approve mechanics, manage users/roles, configure pricing/packages/slots, confirm UPI payments, dispatch SOS requests, and manage support tickets & FAQs.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS, Framer Motion, Leaflet + OpenStreetMap, Axios, Recharts
- **Backend**: Java 17, Spring Boot 3, Spring Security (JWT), Spring Data JPA (Hibernate 6), Flyway
- **Database**: PostgreSQL (Supabase Transaction Pooler) with Row Level Security (RLS)
- **File Storage**: Supabase Storage (`carlofy-private` with short-lived signed URLs, `carlofy-public` for brand/model assets)
- **AI**: Google Gemini API

---

## Folder Structure

```text
car/
├── backend/                          # Spring Boot REST API
│   ├── src/main/java/com/carlofy/backend/
│   │   ├── config/                   # Seeders, crypto & app configuration
│   │   ├── controller/               # REST controllers (Auth, Customer, Mechanic, Admin, SOS, Support, Tracking/Video)
│   │   ├── dto/                      # Request/response DTOs
│   │   ├── exception/                # Global exception handler & custom exceptions
│   │   ├── model/                    # JPA entities
│   │   ├── repository/               # Spring Data JPA repositories
│   │   ├── security/                 # JWT provider, filter & SecurityConfig
│   │   └── service/                  # Business logic, OTP, Supabase Storage, Tracking & Video verification
│   ├── src/main/resources/
│   │   ├── application.properties    # Environment-driven Spring Boot config
│   │   └── db/migration/             # Versioned Flyway SQL migrations (V1..V6)
│   └── pom.xml
├── src/                              # React + Vite frontend
│   ├── components/                   # Reusable UI (Maps, Video Recorder/Reviewer, OTP, Wizards, Admin managers)
│   ├── data/                         # Static catalog highlights
│   ├── lib/                          # Axios API client & utilities
│   ├── pages/                        # Public pages, CustomerPortal, MechanicDashboard, AdminDashboard
│   └── types.ts
├── .env.example                      # Environment variable template (placeholders only)
├── .gitignore
├── package.json
└── README.md
```

---

## Prerequisites

- **Node.js** 18+ and **npm**
- **Java JDK** 17+
- **Maven** 3.9+
- A **Supabase** project (PostgreSQL database + Storage buckets `carlofy-private` and `carlofy-public`)

---

## Environment Setup

1. Copy `.env.example` to `.env` in the project root:
   ```bash
   cp .env.example .env
   ```
2. Fill in your credentials in `.env` (never commit `.env` to Git):
   - `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` — Supabase PostgreSQL pooler connection (`sslmode=require&prepareThreshold=0`)
   - `APP_JWT_SECRET` — Strong random string (32+ characters)
   - `SUPABASE_URL` — Base Supabase project URL (`https://<project-ref>.supabase.co`, without `/rest/v1/`)
   - `SUPABASE_SERVICE_KEY` — Supabase `service_role` key (backend only; never expose in React)
   - `GEMINI_API_KEY` — Google Gemini API key (optional, for visual diagnostics)
   - `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_SENDER` — Gmail API over HTTPS (OAuth2) for sending OTP emails to any customer in production (falls back to local SMTP if unset). **Google Cloud Setup**:
     1. In Google Cloud Console, create a project and enable the **Gmail API**.
     2. Configure **OAuth consent screen** (External), add `ritish1808@gmail.com` as a Test User, and publish (or keep in Testing for your own sender account).
     3. Create **OAuth 2.0 Client ID** (Web application) with `https://developers.google.com/oauthplayground` as an Authorized Redirect URI.
     4. Open [OAuth 2.0 Playground](https://developers.google.com/oauthplayground), click the gear icon → check **Use your own OAuth credentials**, enter your Client ID & Client Secret, authorize scope `https://mail.google.com/` (or `https://www.googleapis.com/auth/gmail.send`), and exchange for a **Refresh Token**.
   - `SPRING_MAIL_USERNAME` / `SPRING_MAIL_PASSWORD` — SMTP fallback credentials for local development
   - `APP_ADMIN_SEED_EMAIL` / `APP_ADMIN_SEED_PASSWORD` — Optional initial admin account credentials
   - `CLIENT_URL` — Deployed frontend origin for backend CORS (e.g. `https://carlofys.netlify.app`)
   - `VITE_API_URL` — Deployed backend API URL for the frontend build (e.g. `https://carlofy-car-service-management-system-1.onrender.com/api`)

---

## Database Setup (Supabase & Flyway)

1. Create two Storage buckets in your Supabase dashboard:
   - `carlofy-private` (Private — for handover videos, repair proofs, SOS media, support attachments, and profile pictures)
   - `carlofy-public` (Public — for car brand logos and model images)
2. Start the Spring Boot backend; **Flyway** automatically runs migrations `V1` through `V6` on startup:
   - `V1__init_schema.sql` — Core schema
   - `V2__seed_data.sql` — Brands, models, categories, packages, slots, SOS services, FAQs
   - `V3__enable_rls.sql` — Enables Row Level Security on all public tables
   - `V4__fix_reviews_columns.sql` & `V5__fix_service_request_items_column.sql` — Schema alignments
   - `V6__handover_video_and_live_tracking.sql` — `handover_videos`, `video_verifications`, `trip_legs`, `mechanic_locations` with RLS enabled

---

## Running Locally

### 1. Start the Backend (Port 8080)
```bash
cd backend
mvn clean test
mvn spring-boot:run
```

### 2. Start the Frontend (Port 3000)
```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.
> **Note:** In-app camera recording (`MediaRecorder`) and live GPS (`navigator.geolocation`) work on `http://localhost` during development and require **HTTPS** in production.

---

## Default Admin Login Steps

1. Set `APP_ADMIN_SEED_EMAIL` and `APP_ADMIN_SEED_PASSWORD` in your `.env` file before starting the backend (or update the seeded admin user in Supabase).
2. Start the backend (`mvn spring-boot:run`) so `AdminSeeder` initializes the `ADMIN` account if it does not already exist.
3. Navigate to `/login` on the frontend and sign in with your configured admin email and password.

---
