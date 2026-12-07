const initialsOf = (name, email) => {
  const src = (name || email || '?').trim();
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (name && parts[1] ? parts[1][0] : '')).toUpperCase();
};

/** Profile photo (Google accounts) or coloured initials. */
export default function Avatar({ name, email, photoURL, size = 32 }) {
  const style = { width: size, height: size, fontSize: size * 0.4 };
  if (photoURL) {
    return <img src={photoURL} alt="" className="avatar" style={style} referrerPolicy="no-referrer" />;
  }
  return <span className="avatar avatar-initials" style={style} aria-hidden="true">{initialsOf(name, email)}</span>;
}
