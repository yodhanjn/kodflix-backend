const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../db/connection');

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRY = process.env.JWT_EXPIRY || '24h';
const COOKIE_NAME = process.env.COOKIE_NAME || 'token';

function validateRegister(body) {
  const { username, email, phone, password } = body;
  const errors = [];
  if (!username || typeof username !== 'string' || !username.trim()) errors.push('Username is required');
  if (!email || typeof email !== 'string' || !email.trim()) errors.push('Email is required');
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (email && !emailRegex.test(email)) errors.push('Invalid email format');
  if (!phone || typeof phone !== 'string' || !phone.trim()) errors.push('Phone is required');
  if (!/^\d+$/.test(String(phone).trim())) errors.push('Phone must be numeric');
  if (!password || typeof password !== 'string') errors.push('Password is required');
  if (password && password.length < 8) errors.push('Password must be at least 8 characters');
  return { username: username?.trim(), email: email?.trim(), phone: phone?.trim(), password, errors };
}

async function register(req, res) {
  try {
    const { username, email, phone, password, errors } = validateRegister(req.body);
    if (errors.length) {
      return res.status(400).json({ success: false, message: errors.join('; ') });
    }

    const [existing] = await pool.execute(
      'SELECT uid FROM users WHERE uname = ? OR email = ?',
      [username, email]
    );
    if (existing.length) {
      return res.status(400).json({ success: false, message: 'Username or email already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const role = 'USER';

    await pool.execute(
      'INSERT INTO users (uname, email, phone, password, role) VALUES (?, ?, ?, ?, ?)',
      [username, email, phone, hashedPassword, role]
    );

    res.status(201).json({ success: true, message: 'Register success' });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ success: false, message: 'Registration failed' });
  }
}

async function login(req, res) {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username and password required' });
    }

    const [rows] = await pool.execute(
      'SELECT uid, uname, password, role FROM users WHERE uname = ?',
      [username]
    );
    if (!rows.length) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const user = rows[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    if (!JWT_SECRET) {
      console.error('JWT_SECRET not set');
      return res.status(500).json({ success: false, message: 'Server configuration error' });
    }

    const token = jwt.sign(
      { sub: user.uname, role: user.role },
      JWT_SECRET,
      { algorithm: 'HS256', expiresIn: JWT_EXPIRY }
    );

    const isProduction = process.env.NODE_ENV === 'production' || process.env.VERCEL;
    res.cookie(COOKIE_NAME, token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'strict',
      maxAge: 24 * 60 * 60 * 1000,
    });

    res.status(200).json({ success: true, message: 'Login successful' });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: 'Login failed' });
  }
}

module.exports = { register, login };
