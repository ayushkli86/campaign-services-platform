# Campaign Services Management System — Architecture & Complete Workflow

This document describes the **target architecture** for the platform: three separate application areas connected to one central backend and database. It is a design document, not a claim that every detail is already implemented in the current codebase.

**Most important architectural decision:** build one central request engine with dedicated service queues, rather than a separate application for every service. Adding a new service later must not require redesigning the platform.

- **Public website** — introduces services and allows clients to register.
- **Client portal** — clients submit requests, upload files and track work.
- **Admin operations dashboard** — administrators receive requests in dedicated queues, process them and deliver completed work.

All three use the same central request management system. This prevents duplicate records and keeps client and admin statuses synchronized.

---

## 1. Overall system architecture

```mermaid
flowchart TB
    subgraph UI["USER INTERFACES"]
        PUB["Public website<br/>Services, portfolio, registration"]
        CLI["Client portal<br/>Requests, uploads, tracking"]
        ADM["Admin dashboard<br/>Queues, staff, processing"]
    end

    subgraph API["CENTRAL BACKEND — FASTAPI"]
        GW["HTTPS / REST API / WebSocket"]
        AUTH["Authentication & RBAC"]
        CLIENTS["Client management"]
        REQUESTS["Request management"]
        ROUTER["Service routing"]
        QUEUES["Queue management"]
        FILES["File management"]
        STATUS["Status management"]
        NOTIFS["Notifications"]
        MESSAGES["Messaging"]
        AUDIT["Audit logging"]
    end

    subgraph DATA["PROCESSING & DATA LAYER"]
        DB[("PostgreSQL<br/>Users, requests, status, history")]
        STORAGE[("Private file storage<br/>Excel, video, audio, images, PDFs")]
        WORKER["Queue worker<br/>Background processing and notifications"]
        NOTIFY["Notification service<br/>In-app updates and email"]
    end

    subgraph EXT["EXTERNAL INTEGRATIONS"]
        SMS["Approved SMS provider"]
        EMAIL["Email provider"]
        OBJECTS["Object storage"]
        MONITOR["Backup and monitoring"]
    end

    PUB --> GW
    CLI --> GW
    ADM --> GW

    GW --> AUTH & CLIENTS & REQUESTS & QUEUES & FILES & STATUS & NOTIFS & MESSAGES & AUDIT
    REQUESTS --> ROUTER
    ROUTER --> QUEUES

    REQUESTS --> DB
    CLIENTS --> DB
    STATUS --> DB
    AUDIT --> DB
    MESSAGES --> DB
    QUEUES --> WORKER
    FILES --> STORAGE
    NOTIFS --> NOTIFY
    WORKER --> NOTIFY

    DB --> MONITOR
    STORAGE --> OBJECTS
    STORAGE --> MONITOR
    WORKER --> SMS
    NOTIFY --> EMAIL
```

---

## 2. Service queue architecture

The central request router determines which service queue receives each request.

```mermaid
flowchart TD
    SUB["Client submits service request"] --> VAL["Validate request and attachments"]
    VAL --> VQ{"Validation successful?"}
    VQ -->|No| ERR["Show errors to client"]
    VQ -->|Yes| ID["Generate unique request ID"]
    ID --> SAVE["Save request and file metadata"]
    SAVE --> ROUTER["Central Request Router<br/>identify service category"]

    ROUTER -->|SMS| Q1["SMS Queue"]
    ROUTER -->|Video| Q2["Video Editing Queue"]
    ROUTER -->|Poster / Graphic| Q3["Design Queue"]
    ROUTER -->|Photo| Q4["Photo Editing Queue"]
    ROUTER -->|Social Media| Q5["Social Media Queue"]
    ROUTER -->|Other| Q6["Custom Services Queue"]

    Q1 --> QM["Admin Queue Management"]
    Q2 --> QM
    Q3 --> QM
    Q4 --> QM
    Q5 --> QM
    Q6 --> QM

    QM --> REVIEW["Admin reviews request"]
    REVIEW --> UPDATE["Update central request status"]
    UPDATE --> NOTIFY["Notify client"]
```

> **Important:** a request has **one central record and one assigned service category**. Service queues are filtered views of the central request system, not separate databases.

---

## 3. Complete client-side flowchart

Everything a client does, from account creation to downloading completed work.

```mermaid
flowchart TD
    START(["Start"]) --> WEB["Open public website"]
    WEB --> REG["Register account / Login"]
    REG --> AUTHQ{"Authenticated?"}
    AUTHQ -->|No| REG
    AUTHQ -->|Yes| DASH["Open Client Dashboard"]
    DASH --> SELECT["Select a service"]

    SELECT --> F1["SMS request form"]
    SELECT --> F2["Video editing form"]
    SELECT --> F3["Poster and design form"]
    SELECT --> F4["Photo editing form"]
    SELECT --> F5["Social media form"]
    SELECT --> F6["Custom service form"]

    F1 & F2 & F3 & F4 & F5 & F6 --> ENTER["Enter requirements and upload files"]
    ENTER --> PREVIEW["Preview request and attachments"]
    PREVIEW --> SUBMIT["Submit request"]
    SUBMIT --> VQ{"Files and fields valid?"}
    VQ -->|No| FIX["Correct errors"]
    FIX --> ENTER
    VQ -->|Yes| ID["Generate request ID"]
    ID --> QUEUE["Request enters service queue"]
    QUEUE --> CONFIRM["Show submission confirmation"]
    CONFIRM --> TRACK["Track request status"]

    TRACK --> UQ{"Status update?"}
    UQ -->|More information| INFO["Client provides requested information"]
    INFO --> TRACK
    UQ -->|Revision requested| REV["Client reviews and responds"]
    REV --> TRACK
    UQ -->|Working| WAIT["Wait for progress update"]
    WAIT --> TRACK
    UQ -->|Finished| OPEN["Open completed request"]
    OPEN --> DOWNLOAD["Download deliverables"]
    DOWNLOAD --> DONE(["Complete"])
```

---

## 4. Complete admin-side flowchart

The admin system controls the work. No request automatically becomes completed merely because a client uploaded files.

```mermaid
flowchart TD
    START(["New Request"]) --> VALIDATE["Backend validates and stores request"]
    VALIDATE --> ROUTE["Route to dedicated service queue"]
    ROUTE --> NOTIF["Admin Dashboard notification"]
    NOTIF --> OPENQ["Admin opens relevant queue"]
    OPENQ --> SELECT["Select request"]
    SELECT --> REVIEW["Review client details and attachments"]

    REVIEW --> ACCEPTQ{"Request acceptable?"}
    ACCEPTQ -->|No| REJECT["Reject with reason"]
    REJECT --> NOTIFY["Notify client"]
    ACCEPTQ -->|More information| ASK["Request additional information"]
    ASK --> WAITINFO["Client submits information"]
    WAITINFO --> REVIEW
    ACCEPTQ -->|Yes| ACCEPT["Accept request"]

    ACCEPT --> ASSIGN["Assign authorized staff"]
    ASSIGN --> PRIORITY["Set priority and deadline"]
    PRIORITY --> WORKING["Move status to WORKING"]
    WORKING --> WORK["Staff performs requested work"]
    WORK --> DRAFT["Upload draft or work for review"]

    DRAFT --> INTERNAL{"Internal review passed?"}
    INTERNAL -->|No| CORRECT["Return for correction"]
    CORRECT --> WORK
    INTERNAL -->|Yes| CLIENTREV["Client review when applicable"]

    CLIENTREV --> REVQ{"Revision required?"}
    REVQ -->|Yes| RECORD["Record revision request"]
    RECORD --> WORK
    REVQ -->|No| APPROVE["Admin approves final deliverables"]

    APPROVE --> UPLOAD["Upload final files"]
    UPLOAD --> VERIFY["Verify deliverables and permissions"]
    VERIFY --> FINISH["Mark FINISHED"]
    FINISH --> NOTIFYCLIENT["Notify client"]
    NOTIFYCLIENT --> END(["Request completed"])
```

---

## 5. Unified request status architecture

Use one shared status system across every service. The client and admin dashboards read the same status from the central database.

| Status | Who updates it | Meaning |
| --- | --- | --- |
| Submitted | System | Request received |
| Queued | System | Added to service queue |
| Under Review | Admin | Reviewing requirements |
| Information Required | Admin | Waiting for client |
| Working | Admin / staff | Work started |
| Internal Review | Staff / admin | Quality check |
| Client Review | Admin | Draft available for client |
| Revision Requested | Client / admin | Changes needed |
| On Hold | Authorized admin | Temporarily paused |
| Finished | Authorized admin | Final work delivered |
| Rejected | Admin | Request rejected |
| Cancelled | Authorized user | Request cancelled |

---

## 6. Detailed admin dashboard layout

```text
Campaign Services — Admin
┌──────────────────────────────────────────────────────────────┐
│ Overview                                                     │
│   56 Total requests     18 Queued     23 Working   15 Finished│
├──────────────────────────────────────────────────────────────┤
│ Service queues                                               │
│   SMS Queue 12    Video Editing 08    Poster & Design 17     │
│   Photo Editing 06    Social Media 09    Custom Services 04   │
├──────────────────────────────────────────────────────────────┤
│ Selected request: VID-2026-0001                               │
│   Client: Example Client · Service: Video Editing              │
│   Status: Working                                              │
│   - Raw video: uploaded    - Music: uploaded                   │
│   - Photos: uploaded       - Instructions: available          │
│   [Review files] [Assign staff] [Update status]                │
└──────────────────────────────────────────────────────────────┘
```

Numbers shown are illustrative, not actual database records.

---

## 7. Database architecture

A relational database is important because a request, its attachments, assigned staff and status history must stay connected.

```mermaid
erDiagram
    USERS ||--o{ SERVICE_REQUESTS : creates
    SERVICE_CATEGORIES ||--o{ SERVICE_REQUESTS : classifies
    SERVICE_REQUESTS ||--o{ REQUEST_ATTACHMENTS : contains
    SERVICE_REQUESTS ||--o{ REQUEST_ASSIGNMENTS : "assigned via"
    USERS ||--o{ REQUEST_ASSIGNMENTS : receives
    SERVICE_REQUESTS ||--o{ CLIENT_MESSAGES : has
    USERS ||--o{ CLIENT_MESSAGES : sends
    USERS ||--o{ NOTIFICATIONS : receives
    SERVICE_REQUESTS ||--o{ STATUS_HISTORY : tracks
    USERS ||--o{ STATUS_HISTORY : "changed by"
    SERVICE_REQUESTS ||--o{ INTERNAL_NOTES : contains
    USERS ||--o{ INTERNAL_NOTES : writes
    SERVICE_REQUESTS ||--o{ DELIVERABLES : produces
    USERS ||--o{ DELIVERABLES : uploads
    SERVICE_REQUESTS ||--o{ AUDIT_LOGS : records
    USERS ||--o{ AUDIT_LOGS : acts

    USERS {
        uuid id PK
        string name
        string email
        string password_hash
        string role
        boolean active
        datetime created_at
    }
    SERVICE_REQUESTS {
        uuid id PK
        string request_number UK
        uuid client_id FK
        uuid service_id FK
        string status
        string priority
        datetime submitted_at
        datetime updated_at
        datetime deadline
    }
    SERVICE_CATEGORIES {
        uuid id PK
        string name
        string queue_key
        boolean active
    }
    REQUEST_ASSIGNMENTS {
        uuid id PK
        uuid request_id FK
        uuid staff_id FK
        datetime assigned_at
    }
    REQUEST_ATTACHMENTS {
        uuid id PK
        uuid request_id FK
        string original_filename
        string storage_key
        string file_type
        bigint file_size
    }
    CLIENT_MESSAGES {
        uuid id PK
        uuid request_id FK
        uuid sender_id FK
        text message
        datetime sent_at
    }
    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        string type
        string content
        boolean is_read
    }
    STATUS_HISTORY {
        uuid id PK
        uuid request_id FK
        uuid changed_by FK
        string old_status
        string new_status
        datetime changed_at
    }
    INTERNAL_NOTES {
        uuid id PK
        uuid request_id FK
        uuid admin_id FK
        text note
        datetime created_at
    }
    DELIVERABLES {
        uuid id PK
        uuid request_id FK
        uuid uploaded_by FK
        string storage_key
        string filename
        datetime uploaded_at
    }
    AUDIT_LOGS {
        uuid id PK
        uuid request_id FK
        uuid actor_id FK
        string action
        datetime created_at
    }
```

---

## 8. Recommended project folder structure

For the React + FastAPI implementation:

```text
campaign-services/
├── frontend/
│   ├── src/
│   │   ├── public/
│   │   ├── client/
│   │   │   ├── dashboard/
│   │   │   ├── services/
│   │   │   ├── requests/
│   │   │   ├── uploads/
│   │   │   ├── messages/
│   │   │   └── deliverables/
│   │   ├── admin/
│   │   │   ├── dashboard/
│   │   │   ├── queues/
│   │   │   ├── sms/
│   │   │   ├── video/
│   │   │   ├── design/
│   │   │   ├── photo/
│   │   │   ├── social/
│   │   │   ├── clients/
│   │   │   ├── staff/
│   │   │   └── settings/
│   │   ├── components/
│   │   ├── hooks/
│   │   └── services/
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── clients/
│   │   ├── services/
│   │   ├── requests/
│   │   ├── queues/
│   │   ├── attachments/
│   │   ├── assignments/
│   │   ├── status/
│   │   ├── deliverables/
│   │   ├── messages/
│   │   ├── notifications/
│   │   ├── audit/
│   │   └── main.py
│   ├── migrations/
│   └── requirements.txt
│
├── storage/
├── tests/
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 9. Technology and infrastructure

| Layer | Recommended technology |
| --- | --- |
| Frontend | React + TypeScript + Vite |
| UI | Tailwind + shadcn/ui |
| API | FastAPI |
| Database | PostgreSQL |
| ORM | SQLAlchemy |
| Migrations | Alembic |
| File storage | Private S3-compatible storage |
| Background tasks | Redis + Celery |
| Live updates | WebSockets |
| Authentication | Secure sessions / JWT + RBAC |
| Deployment | Docker + Nginx + HTTPS |

---

## 10. Complete implementation order

Build the system in this sequence to avoid developing disconnected features.

1. **Foundation** — database, authentication, roles, permissions and application layouts.
2. **Client portal** — registration, dashboard, service selection and request forms.
3. **File management** — multiple uploads, validation, previews and private storage.
4. **Central request engine** — unique request IDs, service classification and automatic queue routing.
5. **Admin dashboard** — dedicated queues, search, filters and request details.
6. **Work processing** — staff assignment, progress controls, internal review and revisions.
7. **Client tracking** — live status updates, notifications and communication.
8. **Final delivery** — upload final files, verify permissions and mark requests finished.
9. **Testing and deployment** — test every service from client submission through final download.
