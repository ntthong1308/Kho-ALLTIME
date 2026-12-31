# KHO ALL TIME — F&B Inventory, Bar-Stock & POS Reconciliation System

> **Production-grade inventory management, branch loan ledger, and automated POS variance reconciliation system** built for **ALL TIME Coffee** (`Java 21` · `Spring Boot 4` · `React 19` · `TypeScript` · `MySQL 8` · `Nginx`).

---

## Key Engineering Highlights

- **Concurrency & Data Integrity:** Enforces database-level **`PESSIMISTIC_WRITE` (`SELECT ... FOR UPDATE`)** with deterministic `productId`-sorted locking across stock transactions and variance updates to prevent *race conditions / lost updates* and *deadlocks* during simultaneous multi-shift submissions.
- **Performance & Bandwidth Optimization:** Combines **Spring Cache** (`@EnableCaching` + `@CacheEvict`) for lookup/recipe data, HTTP **Gzip compression** for JSON payloads, `React.lazy` route code-splitting, and **client-side image resizing/compression** (reducing mobile receipt photos from ~5MB to ~300KB before parallel upload).
- **Zero-Dependency Custom POS `.xlsx` Parser:** Built-in Java OOXML parser (`ZipInputStream` + XXE-hardened DOM XML parser) that auto-detects single-day vs date-range POS reports from sheet headers, matches menu recipes by code/name, infers unit (`ly` / `cái`), and warns before overwriting existing daily sales logs.
- **Security & Full Auditability:** Stateless **JWT + BCrypt + RBAC (`@PreAuthorize`)**, brute-force login lockout & IP-based registration rate limiting, authenticated media proxy (`SecureImage`) instead of public static file exposure, and immutable **Audit Logs** (`StockAuditLog`) recording before/after snapshots.
- **Production DevOps & Microservice Alerting:** Deployed on **Ubuntu VPS (Nginx + Systemd + MySQL)** with automated daily low-stock / out-of-stock notifications via a dedicated **Discord Bot** running on a separate VPS.

---

## System Architecture

```text
┌───────────────────────────┐         HTTPS / HTTP          ┌──────────────────────────────┐
│   React 19 + Vite + TS    │ ────────────────────────────▶ │   Nginx Reverse Proxy        │
│   (Client Image Compress, │                               │   /          -> Static Dist  │
│    Lazy Route Splitting)  │ ◀──────────────────────────── │   /api/**    -> :8080        │
└───────────────────────────┘                               │   /uploads/** -> Auth Proxy  │
                                                            └──────────────┬───────────────┘
                                                                           │
┌───────────────────────────┐         Internal API          ┌──────────────▼───────────────┐
│   Discord Alert Bot VPS   │ ────────────────────────────▶ │   Spring Boot 4 (Java 21)    │
│   (Daily Stock Alerts)    │                               │   JWT · JPA · Cache · Gzip   │
└───────────────────────────┘                               └──────────────┬───────────────┘
                                                                           │
                                                            ┌──────────────▼───────────────┐
                                                            │   MySQL 8.0 (kho_quan_ca_phe)│
                                                            │   Pessimistic Row Locking    │
                                                            └──────────────────────────────┘
```

---

## Core Modules & Role-Based Access

| Module | Route | Role | Description |
| :--- | :--- | :--- | :--- |
| **Kho Tổng** | `/` | `STAFF`, `ADMIN` | Real-time warehouse KPIs (`In Stock`, `Low Stock`, `Out of Stock`), search/filter, and per-item **Stock Card** history. |
| **Tạo Phiếu** | `/transactions` | `STAFF`, `ADMIN` | Create `STOCK_OUT`, `STOCK_IN`, `WASTE_OUT`, and `STOCKTAKE` (`ADMIN` only) with mandatory compressed receipt images & 10-row pagination. |
| **Mượn – Trả** | `/loans` | `STAFF`, `ADMIN` | Multi-item branch loan & return ledger (`Út Tịch` ↔ `Ba Văn`) synced transactionally with main inventory, plus full detail modal & `ADMIN` edit/delete. |
| **Kho Pha Chế** | `/bar-stock` | `ADMIN` | Monthly carry-over bar-stock engine (`Opening + Stock-Out − POS Usage − Waste`) with unit conversion (`Chai/Gói` ↔ `ml/Gram`) and manual stock adjustment. |
| **Đối Chiếu Hao Hụt** | `/variance` | `ADMIN` | Compare theoretical recipe consumption vs actual bar stock-out & declared waste by **Day**, **Date Range**, or **Month**, with **Excel Import** & overwrite warnings. |
| **Món & Công Thức** | `/recipes` | `ADMIN` | Manage menu items and ingredient BOM recipes (`ml`/`Gram` per serving) with quick recipe duplication. |
| **Danh Mục Hàng** | `/products` | `ADMIN` | Manage ingredients, warehouse/bar conversion rates, minimum stock thresholds, and allowable variance (`%`). |
| **Báo Cáo & Thẻ Kho** | `/reports` | `ADMIN` | Filterable transaction logs, stock cards, and paginated **Audit Log** history. |
| **Phân Quyền** | `/admin` | `ADMIN` | Manage staff/admin accounts (create, edit, quick **Active/Inactive toggle**, safe delete), shifts, and branches. |

---

## Tech Stack

- **Backend:** Java 21, Spring Boot 4.2.0, Spring Security, JJWT, Spring Data JPA, Spring Cache, MySQL 8.0, Maven
- **Frontend:** React 19, TypeScript 5.8, Vite 6, Tailwind CSS 4, React Router 7, Lucide Icons
- **Infrastructure:** Ubuntu 24.04 VPS, Nginx, Systemd, Discord Webhook/Bot Relay

---

## Local Development Setup

### 1. Prerequisites
- Java 21 (JDK 21) & Maven
- Node.js 20+ & npm
- MySQL 8.0

### 2. Backend (`BE/kho-quan-ca-phe-be`)
Configure environment variables (or `src/main/resources/application.properties` for local dev):
```bash
SPRING_DATASOURCE_URL=jdbc:mysql://localhost:3306/kho_quan_ca_phe?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=Asia/Ho_Chi_Minh&characterEncoding=UTF-8
SPRING_DATASOURCE_USERNAME=root
SPRING_DATASOURCE_PASSWORD=your_password
APP_JWT_SECRET=your_64_byte_minimum_jwt_secret
```
Run tests and start the server:
```bash
cd BE/kho-quan-ca-phe-be
./mvnw test
./mvnw spring-boot:run
```

### 3. Frontend (`FE`)
```bash
cd FE
npm install
npm run dev
```
For production build:
```bash
npm run build
```

---

## License

Developed for internal F&B operations & portfolio demonstration at **ALL TIME Coffee**.
