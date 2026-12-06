# Abstract

BidSphere is a full-stack online auction management system developed for an Advanced DBMS mini project. It implements buyer, seller, and administrator roles using HTML5, CSS3, Vanilla JavaScript, Node.js, Express.js, and MySQL 8. The system supports secure authentication, seller product submission, administrator approval, auction creation, transactional bidding, automatic auction closure, winner selection, watchlists, notifications, simulated payments, dashboards, and reports.

The database uses 12 normalized tables, InnoDB foreign keys, composite constraints, indexes, views, functions, stored procedures, and triggers. Transaction-safe bidding locks the auction row and rechecks all business rules before inserting a bid. This prevents low bids, seller self-bidding, invalid account activity, and lost updates during concurrent submissions. Auction closing uses a tie-breaker based on bid amount, bid timestamp, and bid identifier.

The application keeps the browser independent of MySQL; every database operation is exposed through authenticated REST APIs. The implementation is suitable for local academic demonstration and provides development-only seed accounts, SQL test scripts, and setup documentation.
