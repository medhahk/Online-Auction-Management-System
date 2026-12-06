# BidSphere — Online Auction Management System

## 1. Title Page
**BidSphere: Full-Stack Online Auction Management System**

## 2. Certificate Template
This is to certify that the enclosed project record has been prepared for academic evaluation.

## 3. Acknowledgement
The developer acknowledges the guidance received and the open-source technologies used in this project.

## 4. Abstract
See [abstract.md](abstract.md).

## 5. Introduction
BidSphere provides a secure marketplace for product auctions with separate buyer, seller, and administrator workflows.

## 6. Problem Statement
Traditional manual auction processes are difficult to audit, synchronize, and scale. BidSphere centralizes listings, bidding, closure, payments, notifications, and reports in a relational database.

## 7. Objectives
- Implement role-based auction workflows.
- Demonstrate normalization and advanced MySQL concepts.
- Prevent concurrent bidding race conditions.
- Produce reliable winner and payment records.

## 8. Scope
The project includes the complete local auction workflow and simulated payments. It does not process real money.

## 9. Existing System
Existing manual or spreadsheet processes lack transaction safety, concurrent bid control, centralized audit records, and real-time status calculation.

## 10. Proposed System
BidSphere uses Express REST APIs, a mysql2 connection pool, JWT authentication, bcrypt password hashing, and MySQL InnoDB transactions.

## 11. Functional Requirements
Buyer registration and bidding, seller product and auction management, administrator approvals, reports, watchlists, notifications, and payment simulation.

## 12. Non-Functional Requirements
Parameterization, role authorization, audit logging, password hashing, responsive UI, secure CORS, request limits, and graceful shutdown.

## 13. Software and Hardware Requirements
Node.js 18+, MySQL 8+, modern browser, VS Code, and a local Windows development environment.

## 14. System Architecture
See [architecture.md](architecture.md). The browser communicates only with Express; Express communicates with MySQL.

## 15. UML Diagrams
Use-case and class diagram sources are in [uml_diagrams](uml_diagrams). Sequence and activity sources are in the documentation folder.

## 16. ER and Relational Design
See [database_design.md](database_design.md) and [uml_diagrams/chen-er.mmd](uml_diagrams/chen-er.mmd).

## 17. Normalization
See [normalization.md](normalization.md). The design applies 1NF, 2NF, and 3NF to atomic, subject-specific tables.

## 18. Database Implementation
See [database_implementation.md](database_implementation.md).

## 19. SQL Implementation
The database scripts contain DDL, DML, joins, subqueries, views, procedures, functions, triggers, reports, and indexes.

## 20. Frontend and Backend
The frontend uses HTML, CSS, JavaScript, and Fetch API. The backend uses Express modules for routes, controllers, middleware, and services.

## 21. Testing
See [testing.md](testing.md). Database testing requires a running MySQL instance.

## 22. Limitations
A local MySQL service and credentials are required. Payment methods are intentionally simulated.

## 23. Future Scope
Online payment gateway integration, real-time WebSockets, email delivery, cloud deployment, image storage, and mobile applications.

## 24. Conclusion
BidSphere demonstrates practical DBMS integrity, transaction concurrency control, role-based application security, and a complete auction lifecycle.

## 25. References
- MySQL 8.0 Reference Manual
- Express.js Documentation
- Node.js Documentation
- JSON Web Token Documentation
