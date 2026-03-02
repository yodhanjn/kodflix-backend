-- Run this in your Aiven MySQL database to create the users table.
-- Password must always be stored encoded (hashed). Application uses bcrypt.

CREATE TABLE IF NOT EXISTS users (
  uid INT PRIMARY KEY AUTO_INCREMENT,
  uname VARCHAR(255) NOT NULL UNIQUE,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50) NOT NULL,
  password VARCHAR(255) NOT NULL,
  role ENUM('USER', 'ADMIN') NOT NULL DEFAULT 'USER'
);
