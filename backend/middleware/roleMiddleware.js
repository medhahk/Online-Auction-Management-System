function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'You are not authorized for this operation.' });
    }
    return next();
  };
}

module.exports = { requireRole };
